from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    ValidationInfo,
    field_validator,
    model_validator,
)

MODEL_ID = "gemini-3.5-flash-lite"
GEMINI_MODELS = {
    MODEL_ID: "Gemini 3.5 Flash-Lite",
    "gemini-3.8-flash": "Gemini 3.8 Flash",
    "gemini-4-hydrogen": "Gemini 4 Hydrogen",
}
MAX_OUTPUT_TOKENS = 65536
DEFAULT_OUTPUT_TOKENS = 1536
Level = Annotated[int, Field(ge=1, le=5, strict=True)]
RequiredText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=12000)
]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Traits(Model):
    escalation: Level | None = None
    openness: Level | None = None
    reactivity: Level | None = None
    risk: Level | None = None
    aggression: Level | None = None
    dominance: Level | None = None


class Agent(Model):
    name: ShortText
    role: str = Field(default="", max_length=12000)
    position: RequiredText
    goal: RequiredText
    instructions: str = Field(default="", max_length=12000)
    traits: Traits = Field(default_factory=Traits)
    traits_enabled: bool = False
    max_tokens: int = Field(
        default=DEFAULT_OUTPUT_TOKENS, ge=128, le=MAX_OUTPUT_TOKENS, strict=True
    )

    @model_validator(mode="before")
    @classmethod
    def restore_legacy_settings(cls, data, info: ValidationInfo):
        if not isinstance(data, dict):
            return data
        data = {key: value for key, value in data.items() if key != "reasoning"}
        traits = data.get("traits")
        # Older configurations used level 3 as the default. Keep custom values active.
        if isinstance(traits, dict) and (
            "traits_enabled" not in data or (info.context or {}).get("legacy_traits")
        ):
            data["traits"] = {key: None if value == 3 else value for key, value in traits.items()}
            data.setdefault(
                "traits_enabled", any(value is not None for value in data["traits"].values())
            )
        return data


class DebateConfig(Model):
    name: ShortText = "Nowa debata"
    model: str = MODEL_ID
    topic: RequiredText
    question: str = Field(default="", max_length=12000)
    context: str = Field(default="", max_length=24000)
    first_speaker: Literal["A", "B", "random"] = "A"
    rounds: int = Field(default=10, ge=1, le=100, strict=True)
    agents: tuple[Agent, Agent]

    @field_validator("model")
    @classmethod
    def supported_model(cls, value: str) -> str:
        if value not in GEMINI_MODELS:
            raise ValueError("Nieobsługiwany model Gemini.")
        return value

    @model_validator(mode="before")
    @classmethod
    def discard_legacy_fields(cls, data):
        # Existing drafts and archived configurations remain reusable.
        if isinstance(data, dict):
            legacy = {"target_words", "provider", "goal", "opening"}
            if data.get("provider") == "groq":
                legacy.add("model")
            return {key: value for key, value in data.items() if key not in legacy}
        return data


class Annotation(Model):
    notes: str = Field(default="", max_length=20000)
    outcome: Literal["unrated", "consensus", "partial", "disagreement"] = "unrated"


class Control(Model):
    action: Literal["pause", "resume", "step", "stop"]
