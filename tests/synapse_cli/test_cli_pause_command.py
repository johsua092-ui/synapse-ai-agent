"""Invariant: ``/pause [reason]`` and ``/pause off`` typed in the classic CLI (which the TUI's slash
worker runs too) engage and lift the same global emergency stop as the messaging ``/pause`` and
``synapse pause``, with the messaging reply text. On main the command was messaging-only."""
from __future__ import annotations

import pytest

from agent import estop
from agent.i18n import t


@pytest.fixture
def cli(tmp_path, monkeypatch):
    monkeypatch.setenv("SYNAPSE_HOME", str(tmp_path))
    from cli import SynapseCLI
    return SynapseCLI.__new__(SynapseCLI)


def test_cli_pause_engages_and_lifts_the_global_estop(cli, capsys):
    cli.process_command("/pause deploy freeze")
    assert estop.get_state()["reason"] == "deploy freeze"
    assert t("gateway.pause.paused", suffix=t("gateway.pause.reason_suffix", reason="deploy freeze")) \
        in capsys.readouterr().out

    cli.process_command("/pause off")
    assert estop.is_engaged() is False
    assert t("gateway.pause.resumed") in capsys.readouterr().out
