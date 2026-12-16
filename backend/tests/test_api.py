from fastapi.testclient import TestClient

from app.main import create_app
from app.models import GEMINI_MODELS, MODEL_ID
from app.prompts import OPENING_INSTRUCTION, REPLY_INSTRUCTION, TRAITS, build_request, system_prompt
from tests.helpers import FakeGemini, config


def test_default_gemini_startup_and_settings_without_api_key(tmp_path, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with TestClient(create_app(str(tmp_path / "startup.sqlite3"))) as client:
        assert client.get("/healthz").json() == {"status": "ok"}
        assert client.get("/api/health").json()["api_key_configured"] is False
        settings = client.get("/api/settings").json()
        assert settings["model"] == MODEL_ID
        assert settings["models"] == GEMINI_MODELS


def test_config_validation_preview_and_exports(tmp_path):
    provider = FakeGemini(block=True)
    app = create_app(str(tmp_path / "api.sqlite3"), client=provider)
    with TestClient(app) as client:
        assert client.get("/api/health").json()["api_key_configured"]
        data = config(rounds=1).model_dump(mode="json")
        preview = client.post("/api/prompts/preview", json=data).json()
        assert "PRYWATNE_A" in preview["agents"][0]
        assert "PRYWATNE_B" not in preview["agents"][0]
        assert client.post("/api/debates", json={**data, "rounds": 0}).status_code == 422
        assert client.post("/api/debates", json={**data, "model": "unknown"}).status_code == 422
        assert not provider.requests
        assert (
            client.post("/api/debates", json={**data, "agents": data["agents"][:1]}).status_code
            == 422
        )
        response = client.post("/api/debates", json=data)
        assert response.status_code == 201
        debate_id = response.json()["id"]
        assert client.post("/api/debates", json=data).status_code == 409
        assert client.get("/api/debates/not-found").status_code == 404
        assert (
            client.patch(
                f"/api/debates/{debate_id}/annotations",
                json={"notes": "Notatka", "outcome": "consensus"},
            ).status_code
            == 200
        )
        client.post(f"/api/debates/{debate_id}/control", json={"action": "stop"})
        exported = client.get(f"/api/debates/{debate_id}/export")
        assert "attachment" in exported.headers["content-disposition"]
        result = exported.json()
        assert result["config"] == data
        assert result["annotations"]["notes"] == "Notatka"
        assert result["schema_version"] == 2
        assert result["status"] == "stopped"
        assert client.get("/api/debates?q=nowa").json()[0]["id"] == debate_id
        assert client.get("/api/debates?q=brak").json() == []
        assert "api_key" not in exported.text.lower()
        assert client.get(f"/api/debates/{debate_id}/attempts/missing").status_code == 404
    with TestClient(create_app(str(tmp_path / "api.sqlite3"), client=FakeGemini())) as client:
        assert client.get(f"/api/debates/{debate_id}").json()["config"] == data
        assert (
            client.get(f"/api/debates/{debate_id}").json()["annotations"]["outcome"] == "consensus"
        )


def test_delete_debate_removes_snapshot_and_cached_state(tmp_path):
    database = str(tmp_path / "delete.sqlite3")
    with TestClient(create_app(database, client=FakeGemini(block=True))) as client:
        debate_id = client.post("/api/debates", json=config().model_dump(mode="json")).json()["id"]
        path = f"/api/debates/{debate_id}"
        assert client.delete(path).status_code == 409
        assert client.get(path).status_code == 200
        client.post(f"{path}/control", json={"action": "stop"})
        assert client.delete(path).status_code == 204
        assert client.get("/api/debates").json() == []
        assert client.get(path).status_code == 404
        assert client.get(f"{path}/export").status_code == 404
        assert client.post(f"{path}/control", json={"action": "resume"}).status_code == 404
        assert client.patch(f"{path}/annotations", json={"notes": "test"}).status_code == 404
        assert client.delete(path).status_code == 404
    with TestClient(create_app(database, client=FakeGemini())) as client:
        assert client.get("/api/debates").json() == []
        assert client.get(path).status_code == 404


def test_deleting_archive_does_not_interrupt_another_debate(tmp_path):
    with TestClient(
        create_app(str(tmp_path / "delete.sqlite3"), client=FakeGemini(block=True))
    ) as client:
        data = config().model_dump(mode="json")
        old_id = client.post("/api/debates", json=data).json()["id"]
        client.post(f"/api/debates/{old_id}/control", json={"action": "stop"})
        active_id = client.post("/api/debates", json=data).json()["id"]
        assert client.delete(f"/api/debates/{old_id}").status_code == 204
        assert client.get("/api/health").json()["active_debate_id"] == active_id
        assert [item["id"] for item in client.get("/api/debates").json()] == [active_id]


def test_missing_key_and_static_frontend(tmp_path, monkeypatch):
    provider = FakeGemini()
    provider.configured = False
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<h1>Test</h1>")
    (dist / "assets").mkdir()
    (dist / "assets" / "app.js").write_text("// frontend asset")
    monkeypatch.setenv("FRONTEND_DIST", str(dist))
    with TestClient(create_app(str(tmp_path / "db"), provider)) as client:
        assert client.get("/").text == "<h1>Test</h1>"
        assert client.get("/assets/app.js").text == "// frontend asset"
        assert client.get("/api/health").json()["api_key_configured"] is False
        assert client.post("/api/debates", json=config().model_dump(mode="json")).status_code == 409
        assert client.get("/api/debates").json() == []
        assert client.get("/api/unknown").status_code == 404


def test_traits_and_generation_settings_are_independent():
    data = config()
    agent = data.agents[0]
    assert agent.traits_enabled is False
    baseline = system_prompt(data, 0)
    assert "## Jak reagujesz" not in baseline
    for key, definition in TRAITS.items():
        assert len(definition["instructions"]) == 5
        assert all(definition["instructions"])
        for value in range(1, 6):
            setattr(agent.traits, key, value)
            agent.traits_enabled = False
            assert system_prompt(data, 0) == baseline
            agent.traits_enabled = True
            prompt = system_prompt(data, 0)
            behavior = prompt.split("## Jak reagujesz\n", 1)[1].split("\n\n", 1)[0]
            assert behavior == f"- {definition['instructions'][value - 1]}"
        setattr(agent.traits, key, None)
        assert system_prompt(data, 0) == baseline
    generation = build_request(data, 0, [])["generationConfig"]
    assert generation["thinkingConfig"] == {
        "thinkingLevel": "minimal",
        "includeThoughts": False,
    }
    assert not {"temperature", "topP", "seed"} & generation.keys()


def test_archived_debate_can_be_read_exported_and_copied_without_modifying_it(tmp_path):
    app = create_app(str(tmp_path / "archive.sqlite3"), client=FakeGemini(block=True))
    with TestClient(app) as client:
        debate_id = client.post("/api/debates", json=config().model_dump(mode="json")).json()["id"]
        path = f"/api/debates/{debate_id}"
        client.post(f"{path}/control", json={"action": "stop"})
        archived = app.state.engine.get(debate_id)
        archived.update(provider="groq", model="old-model", status="error")
        archived["config"].update(provider="groq", model="old-model")
        archived["schema_version"] = 1
        for agent in archived["config"]["agents"]:
            del agent["traits_enabled"]
            agent["traits"] = dict.fromkeys(TRAITS, 3)
        archived["config"]["agents"][0]["traits"]["risk"] = 1
        archived["config"]["agents"][0]["reasoning"] = True
        archived["attempts"][0]["reasoning"] = "Dawne podsumowanie"
        app.state.engine.save(archived)
        original = client.get(f"{path}/export").json()
        assert client.get(path).json()["model"] == "old-model"
        assert "reasoning" not in client.get(path).json()["attempts"][0]
        assert original["attempts"][0]["reasoning"] == "Dawne podsumowanie"
        for action in ["resume", "step"]:
            assert client.post(f"{path}/control", json={"action": action}).status_code == 409
        assert client.get(f"{path}/export").json() == original
        copied = client.post("/api/debates", json=original["config"])
        assert copied.status_code == 201
        assert copied.json()["provider"] == "gemini"
        assert copied.json()["model"] == MODEL_ID
        assert copied.json()["config"]["agents"][0]["traits_enabled"] is True
        assert copied.json()["config"]["agents"][0]["traits"]["risk"] == 1
        assert copied.json()["config"]["agents"][0]["traits"]["aggression"] is None
        assert copied.json()["config"]["agents"][1]["traits_enabled"] is False
        assert copied.json()["id"] != debate_id
        assert "reasoning" not in copied.json()["config"]["agents"][0]
        assert client.get(f"{path}/export").json() == original


def test_legacy_debate_settings_do_not_override_fixed_instructions(tmp_path):
    from app.models import DebateConfig

    data = config().model_dump(mode="json")
    old_settings = {"target_words": 60, "goal": "Dawny cel", "opening": "Dawne otwarcie"}
    legacy = {**data, **old_settings}
    restored = DebateConfig.model_validate(legacy)
    assert restored.model_dump(mode="json") == data
    assert legacy == {**data, **old_settings}
    request = build_request(restored, 0, [])
    assert request["generationConfig"]["maxOutputTokens"] == 1536
    assert "najwyżej 100 słów" in request["systemInstruction"]["parts"][0]["text"]
    assert "1536" not in request["systemInstruction"]["parts"][0]["text"]
    with TestClient(create_app(str(tmp_path / "legacy.sqlite3"), client=FakeGemini())) as client:
        current = client.post("/api/prompts/preview", json=data)
        previous = client.post("/api/prompts/preview", json=legacy)
        assert previous.status_code == 200
        assert previous.json() == current.json()
        preview = previous.json()
        assert preview["opening"] == OPENING_INSTRUCTION
        assert preview["reply"] == REPLY_INSTRUCTION
        for task in (preview["opening"], preview["reply"]):
            assert "zwykle 50–80 słów, najwyżej 100 słów" in task
        for prompt in preview["agents"]:
            assert "najwyżej 100 słów" in prompt
            assert "Wymiana argumentów i próba przekonania rozmówcy" in prompt
        assert preview["agents"] == [
            build_request(restored, i, [])["systemInstruction"]["parts"][0]["text"]
            for i in range(2)
        ]
