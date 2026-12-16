import asyncio
import json

import httpx
import pytest

from app.gemini_client import GeminiClient, GeminiError, api_error, retry_delay
from app.prompts import END_MARKER, OPENING_INSTRUCTION, REPLY_INSTRUCTION, build_request
from tests.helpers import config


def test_retry_after_formats():
    assert retry_delay({"retry-after": "3.5"}) == 3.5
    assert retry_delay({"retry-after": "Wed, 21 Oct 2015 07:28:00 GMT"}) == 0
    assert retry_delay({}) is None
    assert retry_delay({"retry-after": "NaN"}) is None
    assert retry_delay({"retry-after": "Infinity"}) is None


@pytest.mark.parametrize(
    "quota_id, expected",
    [
        ("GenerateRequestsPerDayPerProjectPerModel-FreeTier", "daily_limit"),
        ("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "rate_limit"),
        ("GenerateContentTokensPerMinute", "rate_limit"),
    ],
)
def test_daily_limit_is_distinct_from_temporary_rate_limit(quota_id, expected):
    details = [
        {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "30s"},
        {
            "@type": "type.googleapis.com/google.rpc.QuotaFailure",
            "violations": [{"quotaId": quota_id}],
        },
    ]
    error = api_error(429, {"error": {"details": details}}, {})
    assert error.code == expected


def test_gemini_request_keeps_profiles_and_public_history_separate():
    data = config()
    history = [
        {"agent_index": 0, "content": "[Anna, strona A]\nPierwszy argument."},
        {"agent_index": 1, "content": "Odpowiedź rozmówcy."},
    ]
    request = build_request(data, 0, history)
    assert "PRYWATNE_A" in request["systemInstruction"]["parts"][0]["text"]
    assert "PRYWATNE_B" not in json.dumps(request)
    assert [item["role"] for item in request["contents"]] == ["user", "model", "user"]
    opening = build_request(data, 0, [])["contents"][0]
    assert opening == request["contents"][0]
    assert opening == {
        "role": "user",
        "parts": [{"text": f"Zadanie bieżącej tury: {OPENING_INSTRUCTION}"}],
    }
    assert len(request["contents"][-1]["parts"]) == 2
    assert request["contents"][1]["parts"][0]["text"] == "Pierwszy argument."
    assert request["contents"][2]["parts"][0]["text"] == "Odpowiedź rozmówcy."
    assert request["generationConfig"]["maxOutputTokens"] == 1536
    assert request["generationConfig"]["thinkingConfig"] == {
        "thinkingLevel": "minimal",
        "includeThoughts": False,
    }
    assert not {"temperature", "topP", "seed"} & request["generationConfig"].keys()


def test_display_names_do_not_change_either_agents_request():
    data = config()
    history = [
        {"agent_index": 0, "content": "Pierwszy argument."},
        {"agent_index": 1, "content": "Odpowiedź rozmówcy."},
    ]
    before = [build_request(data, i, history) for i in range(2)]
    data.agents[0].name = "Miś Paddington"
    data.agents[1].name = "Drugi rozmówca"
    assert [build_request(data, i, history) for i in range(2)] == before


@pytest.mark.parametrize("index", [0, 1])
def test_end_vote_never_changes_the_other_agents_prompt(index):
    data = config()
    previous = {"agent_index": 1 - index, "content": "Zgadzamy się tylko w jednej sprawie."}
    request = build_request(data, index, [previous])
    assert build_request(data, index, [{**previous, "end_requested": True}]) == request
    assert END_MARKER not in json.dumps(request["contents"])
    assert request["contents"][-1]["parts"][-1]["text"] == (
        f"Zadanie bieżącej tury: {REPLY_INSTRUCTION}"
    )


async def test_stream_request_usage_filters_thoughts_and_keeps_credentials_private():
    payload = build_request(config(), 0, [])
    response = None

    async def handle(request):
        nonlocal response
        assert request.url.path.endswith(f"/{payload['model']}:streamGenerateContent")
        assert dict(request.url.params) == {"alt": "sse"}
        assert request.headers["x-goog-api-key"] == "test-secret"
        assert json.loads(request.content) == {
            key: value for key, value in payload.items() if key != "model"
        }
        events = [
            {"candidates": [{"content": {"parts": [{"thought": True, "text": "Analiza"}]}}]},
            {
                "candidates": [
                    {"content": {"parts": [{"text": "Odpowiedź"}]}, "finishReason": "STOP"}
                ]
            },
            {
                "responseId": "response-1",
                "modelVersion": payload["model"],
                "usageMetadata": {
                    "promptTokenCount": 10,
                    "candidatesTokenCount": 20,
                    "thoughtsTokenCount": 5,
                    "totalTokenCount": 35,
                },
            },
        ]
        # Includes a comment, split data lines and a final event without a blank delimiter.
        lines = [": heartbeat\n\n"]
        for event in events:
            pretty = json.dumps(event, ensure_ascii=False, indent=2)
            lines.append("\n".join("data: " + line for line in pretty.splitlines()))
        response = httpx.Response(
            200, text="\n\n".join(lines), headers={"content-type": "text/event-stream"}
        )
        return response

    provider = GeminiClient("")
    provider.http = httpx.AsyncClient(
        base_url="https://generativelanguage.googleapis.com/v1beta/",
        headers={"x-goog-api-key": "test-secret"},
        transport=httpx.MockTransport(handle),
    )
    chunks = [chunk async for chunk in provider.stream(payload)]
    assert "Analiza" not in json.dumps(chunks)
    assert chunks[0]["content"] == ""
    assert chunks[1]["content"] == "Odpowiedź"
    assert chunks[1]["finish_reason"] == "stop"
    assert chunks[2]["usage"]["completion_tokens"] == 25
    assert chunks[2]["usage"]["reasoning_tokens"] == 5
    assert chunks[2]["usage"]["total_tokens"] == 35
    assert chunks[2]["metadata"]["responseId"] == "response-1"
    assert "test-secret" not in json.dumps(chunks)
    assert response.is_closed
    await provider.close()
    assert provider.http.is_closed


@pytest.mark.parametrize(
    "status, code",
    [
        (400, "invalid_request"),
        (401, "authentication"),
        (403, "permission"),
        (404, "model_unavailable"),
        (413, "request_too_large"),
        (429, "rate_limit"),
        (500, "provider_error"),
        (502, "service_unavailable"),
        (503, "service_unavailable"),
        (504, "service_unavailable"),
    ],
)
async def test_http_errors_are_sanitized_and_retry_info_is_respected(status, code):
    async def handle(request):
        return httpx.Response(
            status,
            headers={"retry-after": "10"},
            json={
                "error": {
                    "message": "test-secret",
                    "details": [
                        {
                            "@type": "type.googleapis.com/google.rpc.RetryInfo",
                            "retryDelay": "90.5s",
                        }
                    ],
                }
            },
        )

    provider = GeminiClient("")
    provider.http = httpx.AsyncClient(
        base_url="https://example.test/", transport=httpx.MockTransport(handle)
    )
    with pytest.raises(GeminiError) as info:
        async for _ in provider.stream(build_request(config(), 0, [])):
            pass
    assert info.value.code == code
    assert "test-secret" not in json.dumps(info.value.as_dict())
    if status in {429, 502, 503, 504}:
        assert info.value.retry_after == 90.5
    await provider.close()


@pytest.mark.parametrize(
    "event, code",
    [
        ({"promptFeedback": {"blockReason": "SAFETY"}}, "blocked"),
        ({"candidates": [{"finishReason": "SAFETY"}]}, "blocked"),
        ({"error": {"code": 429, "message": "test-secret"}}, "rate_limit"),
        ({"error": {"code": 503, "message": "test-secret"}}, "service_unavailable"),
    ],
)
async def test_stream_errors_are_not_successful_replies(event, code):
    provider = GeminiClient("")
    provider.http = httpx.AsyncClient(
        base_url="https://example.test/",
        transport=httpx.MockTransport(
            lambda request: httpx.Response(200, text=f"data: {json.dumps(event)}\n\n")
        ),
    )
    with pytest.raises(GeminiError) as info:
        async for _ in provider.stream(build_request(config(), 0, [])):
            pass
    assert info.value.code == code
    assert "test-secret" not in str(info.value)
    await provider.close()


async def test_output_limit_does_not_publish_partial_turn(tmp_path):
    from app.simulation import Engine
    from app.storage import Storage
    from tests.helpers import finish

    provider = GeminiClient("")
    provider.configured = True
    event = {
        "candidates": [
            {"content": {"parts": [{"text": "Nieukończona"}]}, "finishReason": "MAX_TOKENS"}
        ],
        "usageMetadata": {"thoughtsTokenCount": 492, "candidatesTokenCount": 272},
    }
    provider.http = httpx.AsyncClient(
        base_url="https://example.test/",
        transport=httpx.MockTransport(
            lambda request: httpx.Response(200, text=f"data: {json.dumps(event)}\n\n")
        ),
    )
    storage = Storage(str(tmp_path / "limit.sqlite3"))
    engine = Engine(storage, provider)
    try:
        debate = await engine.create(config(rounds=1))
        await finish(engine)
        result = engine.get(debate["id"])
        assert result["status"] == "error"
        assert "limit 1536 tokenów" in result["reason"]
        assert "492 tokenów rozumowania i 272 tokenów tekstu" in result["reason"]
        assert result["messages"] == []
        assert result["attempts"][0]["content"] == "Nieukończona"
        assert result["attempts"][0]["finish_reason"] == "length"
        assert result["attempts"][0]["metadata"]["provider_finish_reason"] == "MAX_TOKENS"
    finally:
        await engine.close()
        storage.close()


async def test_stopping_gemini_closes_stream_and_keeps_partial_attempt(tmp_path):
    from app.simulation import Engine
    from app.storage import Storage

    class BlockingStream(httpx.AsyncByteStream):
        def __init__(self):
            self.started = asyncio.Event()
            self.closed = False

        async def __aiter__(self):
            self.started.set()
            yield b'data: {"candidates":[{"content":{"parts":[{"text":"Fragment"}]}}]}\n\n'
            await asyncio.Event().wait()

        async def aclose(self):
            self.closed = True

    stream = BlockingStream()
    provider = GeminiClient("")
    provider.configured = True
    provider.http = httpx.AsyncClient(
        base_url="https://example.test/",
        transport=httpx.MockTransport(lambda request: httpx.Response(200, stream=stream)),
    )
    storage = Storage(str(tmp_path / "stop.sqlite3"))
    engine = Engine(storage, provider)
    try:
        debate = await engine.create(config(rounds=1))
        await asyncio.wait_for(stream.started.wait(), timeout=3)
        await engine.control(debate["id"], "stop")
        result = engine.get(debate["id"])
        assert stream.closed
        assert result["status"] == "stopped"
        assert result["messages"] == []
        assert result["attempts"][0]["status"] == "interrupted"
        assert result["attempts"][0]["content"] == "Fragment"
    finally:
        await engine.close()
        storage.close()
