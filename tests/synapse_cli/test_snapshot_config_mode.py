"""A NixOS rebuild owns the shared config mode, not the snapshot."""

import pytest

from synapse_cli.backup import create_quick_snapshot, restore_quick_snapshot


@pytest.mark.platforms("linux")
def test_shared_config_keeps_live_mode_on_snapshot_restore(tmp_path, monkeypatch):
    monkeypatch.setenv("SYNAPSE_HOME", str(tmp_path))
    monkeypatch.delenv("SYNAPSE_MANAGED", raising=False)
    config = tmp_path / "config.yaml"
    config.write_text("model: previous\n")
    config.chmod(0o600)
    snapshot = create_quick_snapshot(synapse_home=tmp_path)
    assert snapshot

    (tmp_path / ".managed").write_text("nixos")
    config.write_text("model: current\n")
    config.chmod(0o660)
    assert restore_quick_snapshot(snapshot, synapse_home=tmp_path)
    assert config.read_text() == "model: previous\n"
    assert config.stat().st_mode & 0o777 == 0o660
