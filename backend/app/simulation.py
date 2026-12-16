import asyncio
import copy
import logging
import secrets
import time
from collections import defaultdict
from contextlib import aclosing, suppress
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from .gemini_client import GeminiError
from .models import Annotation, DebateConfig
from .prompts import PROMPT_VERSION, build_request, end_pending, parse_reply, without_signature
from .storage import Storage

logger = logging.getLogger(__name__)
TERMINAL = {"completed", "stopped"}
SERVICE_RETRY_DELAYS = (5, 15, 45)


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def rate_limit_delay(retry: int, retry_after: float | None) -> float:
    # Slow down after repeated refusals, but never retry before the provider allows it.
    backoff = min(60 * 2 ** min(retry - 1, 3), 300)
    return max(backoff, (retry_after or 0) + 2)


class Conflict(Exception):
    pass


class Engine:
    def __init__(self, storage: Storage, client):
        self.storage = storage
        self.client = client
        self.lock = asyncio.Lock()
        self.task: asyncio.Task | None = None
        self.current: dict | None = None
        self.pause_requested = False
        self.single_step = False
        self.wake = asyncio.Event()
        self.listeners: dict[str, set[asyncio.Queue]] = defaultdict(set)

    @property
    def active_id(self) -> str | None:
        return self.current["id"] if self.task and not self.task.done() else None

    def get(self, debate_id: str) -> dict:
        if self.current and self.current["id"] == debate_id:
            return self.current
        return self.storage.get(debate_id)

    def view(self, debate_id: str) -> dict:
        debate = self.get(debate_id)
        # Keep raw responses and requests in the export, not in the live transcript.
        result = {key: value for key, value in debate.items() if key != "attempts"}
        result["attempts"] = [
            {
                key: value
                for key, value in attempt.items()
                if key not in {"request", "reasoning", "raw_content"}
            }
            for attempt in debate["attempts"]
        ]
        # Hide signatures in older transcripts without rewriting the research data.
        result["messages"] = []
        for message in debate["messages"]:
            index = message["agent_index"]
            name = debate["config"]["agents"][index]["name"]
            content = without_signature(message["content"], name, index)
            result["messages"].append({**message, "content": content})
        return result

    def save(self, debate: dict) -> None:
        debate["updated_at"] = now()
        debate["revision"] += 1
        self.storage.save(debate)
        for queue in self.listeners.get(debate["id"], set()):
            if queue.empty():
                queue.put_nowait(True)

    def subscribe(self, debate_id: str) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue(maxsize=1)
        self.listeners[debate_id].add(queue)
        return queue

    def unsubscribe(self, debate_id: str, queue: asyncio.Queue) -> None:
        self.listeners[debate_id].discard(queue)
        if not self.listeners[debate_id]:
            del self.listeners[debate_id]

    def check_idle(self) -> None:
        if self.active_id:
            raise Conflict("Inna generacja już trwa. Wstrzymaj lub zatrzymaj aktywną debatę.")

    def check_key(self) -> None:
        if not self.client.configured:
            raise Conflict(
                "Brak klucza GEMINI_API_KEY. Uzupełnij .env i odtwórz kontener aplikacji."
            )

    async def create(self, config: DebateConfig) -> dict:
        async with self.lock:
            self.check_idle()
            self.check_key()
            timestamp = now()
            first = (
                secrets.randbelow(2)
                if config.first_speaker == "random"
                else "AB".index(config.first_speaker)
            )
            debate = {
                "schema_version": 2,
                "prompt_version": PROMPT_VERSION,
                "id": str(uuid4()),
                "created_at": timestamp,
                "updated_at": timestamp,
                "revision": 0,
                "provider": "gemini",
                "model": config.model,
                "config": config.model_dump(mode="json"),
                "first_agent": first,
                "status": "paused",
                "reason": None,
                "retry_at": None,
                "messages": [],
                "attempts": [],
                "annotations": Annotation().model_dump(),
            }
            self.save(debate)
            self.launch(debate, step=False)
            return self.view(debate["id"])

    def launch(self, debate: dict, step: bool) -> None:
        self.current = debate
        self.pause_requested = False
        self.single_step = step
        self.wake = asyncio.Event()
        debate.update(status="running", reason=None, retry_at=None)
        self.save(debate)
        self.task = asyncio.create_task(self.run(debate), name=f"debate:{debate['id']}")

    async def control(self, debate_id: str, action: str) -> dict:
        async with self.lock:
            debate = self.get(debate_id)
            if action in {"resume", "step"}:
                self.check_idle()
                if debate["status"] in TERMINAL:
                    raise Conflict(
                        "Ta debata jest zakończona. Można użyć jej ustawień w nowej debacie."
                    )
                if debate["provider"] != "gemini":
                    raise Conflict(
                        "Ta debata pochodzi z nieobsługiwanego już API. Można ją odczytać, wyeksportować lub użyć jej ustawień w nowej debacie Gemini."
                    )
                self.check_key()
                self.launch(debate, step=action == "step")
            elif action == "pause":
                if self.active_id != debate_id:
                    raise Conflict("Ta debata nie jest uruchomiona.")
                self.pause_requested = True
                debate["status"] = "pausing"
                self.save(debate)
                self.wake.set()
            elif action == "stop":
                if debate["status"] in TERMINAL:
                    return self.view(debate_id)
                if self.active_id == debate_id and self.task:
                    self.task.cancel()
                    with suppress(asyncio.CancelledError):
                        await self.task
                debate.update(status="stopped", reason="Zatrzymano ręcznie.", retry_at=None)
                self.save(debate)
            return self.view(debate_id)

    async def delete(self, debate_id: str) -> None:
        async with self.lock:
            if self.active_id == debate_id:
                raise Conflict("Przed usunięciem wstrzymaj lub zatrzymaj debatę.")
            self.storage.delete(debate_id)
            if self.current and self.current["id"] == debate_id:
                self.current = None
            for queue in self.listeners.get(debate_id, set()):
                if queue.empty():
                    queue.put_nowait(True)

    def annotate(self, debate_id: str, annotation: Annotation) -> dict:
        debate = self.get(debate_id)
        debate["annotations"] = annotation.model_dump()
        self.save(debate)
        return debate["annotations"]

    async def generate(self, debate: dict, config: DebateConfig, index: int) -> dict:
        turn = len(debate["messages"]) + 1
        attempt = {
            "id": str(uuid4()),
            "prompt_version": PROMPT_VERSION,
            "agent_index": index,
            "turn": turn,
            "round": (turn + 1) // 2,
            "number": 1 + sum(item["turn"] == turn for item in debate["attempts"]),
            "status": "streaming",
            "started_at": now(),
            "finished_at": None,
            "duration_ms": None,
            "content": "",
            "usage": None,
            "metadata": {},
            "finish_reason": None,
            "error": None,
            "request": build_request(config, index, debate["messages"], model=debate["model"]),
        }
        debate["attempts"].append(attempt)
        self.save(debate)
        started = time.monotonic()
        last_save = started
        name = config.agents[index].name
        raw_content = ""
        try:
            async with aclosing(self.client.stream(copy.deepcopy(attempt["request"]))) as stream:
                async for chunk in stream:
                    if chunk.get("content"):
                        raw_content += chunk["content"]
                        attempt["content"], _ = parse_reply(
                            raw_content, name, index, streaming=True
                        )
                    attempt["metadata"].update(chunk.get("metadata", {}))
                    if chunk.get("usage") is not None:
                        attempt["usage"] = chunk["usage"]
                    if chunk.get("finish_reason"):
                        attempt["finish_reason"] = chunk["finish_reason"]
                    if time.monotonic() - last_save >= 0.2:
                        self.save(debate)
                        last_save = time.monotonic()
            if attempt["finish_reason"] != "stop":
                message = "Strumień zakończył się bez pełnej odpowiedzi. Można wznowić debatę."
                if attempt["finish_reason"] == "length":
                    limit = attempt["request"]["generationConfig"]["maxOutputTokens"]
                    message = f"Osiągnięto limit {limit} tokenów na wypowiedź i rozumowanie."
                    usage = attempt["usage"]
                    if usage and "reasoning_tokens" in usage:
                        thinking = usage["reasoning_tokens"]
                        text = usage["completion_tokens"] - thinking
                        message += f" Gemini zgłosiło {thinking} tokenów rozumowania i {text} tokenów tekstu."
                    message += " Aby zwiększyć limit, skopiuj ustawienia do nowej debaty."
                raise GeminiError("incomplete", message)
            attempt["content"], attempt["end_requested"] = parse_reply(raw_content, name, index)
            attempt["end_confirmed"] = attempt["end_requested"] and end_pending(
                debate["messages"], index
            )
            if not attempt["content"] and not attempt["end_confirmed"]:
                raise GeminiError(
                    "empty_response",
                    "Model nie zwrócił publicznej wypowiedzi. Próba została zapisana; można wznowić debatę.",
                )
            attempt["status"] = "completed"
        except asyncio.CancelledError:
            attempt.update(
                status="interrupted",
                error={"code": "interrupted", "message": "Przerwano odbieranie odpowiedzi."},
            )
            raise
        except GeminiError as error:
            attempt.update(status="failed", error=error.as_dict())
            raise
        except Exception:
            attempt.update(
                status="failed",
                error={"code": "internal", "message": "Nie udało się odebrać odpowiedzi."},
            )
            raise
        finally:
            if raw_content != attempt["content"]:
                attempt["raw_content"] = raw_content
            attempt["finished_at"] = now()
            attempt["duration_ms"] = round((time.monotonic() - started) * 1000)
            # A successful attempt and public turn are committed together in run().
            if attempt["status"] != "completed":
                self.save(debate)
        return attempt

    async def run(self, debate: dict) -> None:
        config = DebateConfig.model_validate(
            debate["config"], context={"legacy_traits": debate["schema_version"] == 1}
        )
        retries = 0
        service_retries = 0
        try:
            while len(debate["messages"]) < config.rounds * 2:
                index = (debate["first_agent"] + len(debate["messages"])) % 2
                try:
                    attempt = await self.generate(debate, config, index)
                except GeminiError as error:
                    delay = None
                    if error.code == "rate_limit":
                        retries += 1
                        delay = rate_limit_delay(retries, error.retry_after)
                        reason = f"Limit API — oczekiwanie na automatyczne ponowienie nr {retries}."
                    elif error.code == "service_unavailable":
                        if service_retries == len(SERVICE_RETRY_DELAYS):
                            debate.update(
                                status="paused",
                                reason=f"{error.message} Zapisano debatę po trzech ponowieniach. Możesz ją wznowić.",
                                retry_at=None,
                            )
                            self.save(debate)
                            return
                        delay = max(SERVICE_RETRY_DELAYS[service_retries], error.retry_after or 0)
                        service_retries += 1
                        reason = f"{error.message} Oczekiwanie na ponowienie {service_retries}/{len(SERVICE_RETRY_DELAYS)}."
                    if delay is not None:
                        debate.update(
                            status="waiting",
                            reason=reason,
                            retry_at=(
                                datetime.now(timezone.utc) + timedelta(seconds=delay)
                            ).isoformat(),
                        )
                        self.save(debate)
                        if not self.pause_requested:
                            with suppress(TimeoutError):
                                await asyncio.wait_for(self.wake.wait(), timeout=delay)
                        if self.pause_requested:
                            debate.update(
                                status="paused",
                                reason="Wstrzymano przed ponowieniem.",
                                retry_at=None,
                            )
                            self.save(debate)
                            return
                        debate.update(status="running", reason=None, retry_at=None)
                        self.save(debate)
                        continue
                    if error.code == "daily_limit":
                        debate.update(status="paused", reason=error.message, retry_at=None)
                        self.save(debate)
                        return
                    debate.update(status="error", reason=error.message, retry_at=None)
                    self.save(debate)
                    return
                retries = 0
                service_retries = 0
                # A bare confirmation closes the debate without an empty bubble.
                if attempt["content"]:
                    debate["messages"].append(
                        {
                            "id": str(uuid4()),
                            "attempt_id": attempt["id"],
                            "agent_index": index,
                            "turn": attempt["turn"],
                            "round": attempt["round"],
                            "content": attempt["content"],
                            "end_requested": attempt["end_requested"],
                            "created_at": now(),
                        }
                    )
                # No await between committing a turn and deciding whether to pause.
                if attempt["end_confirmed"]:
                    debate.update(status="completed", reason="Obie strony zakończyły rozmowę.")
                elif len(debate["messages"]) == config.rounds * 2:
                    debate.update(status="completed", reason="Osiągnięto limit rund.")
                elif self.pause_requested or self.single_step:
                    debate.update(status="paused", reason=None)
                self.save(debate)
                if debate["status"] in {"paused", "completed"}:
                    return
                await asyncio.sleep(0)  # let pending controls run before another request
                if self.pause_requested:
                    debate.update(status="paused", reason=None)
                    self.save(debate)
                    return
        except asyncio.CancelledError:
            debate.update(status="interrupted", reason="Przerwano generowanie.", retry_at=None)
            self.save(debate)
            raise
        except Exception as error:
            # Log only the type; provider exceptions may contain sensitive request data.
            logger.error("Debate engine failed: %s", type(error).__name__)
            debate.update(
                status="error",
                reason="Wewnętrzny błąd generowania. Zapisane tury pozostają dostępne.",
                retry_at=None,
            )
            self.save(debate)

    async def close(self) -> None:
        if self.task and not self.task.done():
            self.task.cancel()
            with suppress(asyncio.CancelledError):
                await self.task
            if self.current and self.current["status"] in {"running", "pausing", "waiting"}:
                self.current.update(
                    status="interrupted", reason="Zatrzymano backend.", retry_at=None
                )
                self.save(self.current)
        await self.client.close()
