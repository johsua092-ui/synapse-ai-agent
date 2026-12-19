"""Pure tests for the Discord VC wake-name gate."""

from speech.voice.wake_gate import (
    apply_wake_gate,
    default_wake_names,
    normalize_wake_names,
    wake_gate_active,
)


def test_auto_off_for_one_human():
    ok, text = apply_wake_gate("what's the weather", policy="auto", human_count=1)
    assert ok is True
    assert text == "what's the weather"


def test_auto_drops_without_name_when_crowded():
    ok, _ = apply_wake_gate("what's the weather", policy="auto", human_count=2)
    assert ok is False


def test_auto_accepts_leading_name():
    ok, text = apply_wake_gate("Synapse what's the weather", policy="auto", human_count=3)
    assert ok is True
    assert text == "what's the weather"


def test_hey_synapse_prefix():
    ok, text = apply_wake_gate("hey Synapse, list the files", policy="auto", human_count=2)
    assert ok is True
    assert text == "list the files"


def test_trailing_name():
    ok, text = apply_wake_gate("list the files, Synapse", policy="auto", human_count=2)
    assert ok is True
    assert text == "list the files"


def test_name_only_still_accepted():
    ok, text = apply_wake_gate("Synapse", policy="auto", human_count=2)
    assert ok is True
    assert text == ""


def test_two_word_bot_name_preferred():
    ok, text = apply_wake_gate(
        "Synapse Agent check disk",
        policy="true",
        human_count=1,
        names=["Synapse Agent", "Synapse"],
    )
    assert ok is True
    assert text == "check disk"


def test_policy_false_never_gates():
    ok, text = apply_wake_gate("chatter", policy="false", human_count=9)
    assert ok is True
    assert text == "chatter"


def test_policy_true_always_gates():
    ok, _ = apply_wake_gate("chatter", policy="true", human_count=1)
    assert ok is False


def test_wake_gate_active_counts():
    assert wake_gate_active("auto", 0) is False
    assert wake_gate_active("auto", 1) is False
    assert wake_gate_active("auto", 2) is True
    assert wake_gate_active("true", 0) is True
    assert wake_gate_active("false", 8) is False


def test_normalize_caps_at_two_words_and_dedupes():
    assert normalize_wake_names(["  Synapse Agent bot ", "synapse agent", "Synapse"]) == [
        "Synapse Agent",
        "Synapse",
    ]


def test_default_wake_names_includes_synapse_and_bot():
    names = default_wake_names("Synapse Agent")
    assert "Synapse Agent" in names
    assert "Synapse" in names
