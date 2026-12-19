"""Full backups leave the proxy caller token out, and import never recreates it.

``synapse proxy start`` publishes its token to ``proxy_token`` (staged as
``.proxy_token.<random>.tmp``) in each profile home. It is valid only for the proxy that
wrote it, and import writes restored files with the ordinary new-file mode, so neither name
may enter a backup or come back out of an older one.
"""
import os
import zipfile
from argparse import Namespace
from pathlib import Path

import synapse_cli.gateway_setup_service as service_setup

_TOKEN_PATHS = [
    "proxy_token", ".proxy_token.k2v9x1aq.tmp",
    "profiles/work/proxy_token", "profiles/work/.proxy_token.zz81mmqe.tmp",
    # On a case-insensitive filesystem these spell the same entries.
    "PROXY_TOKEN", ".PROXY_TOKEN.x.TMP", "Profiles/work/Proxy_Token", "profiles/Work/PROXY_TOKEN",
]
# Same names below a root, and unrelated .tmp files, are user data.
_KEPT = ["config.yaml", "notes.tmp", "profiles/work/notes.tmp", "skills/mine/proxy_token", "skills/x/PROXY_TOKEN",
         "Profiles/work/skills/x/proxy_token", ".proxy_token.notes", "profiles/work/config.yaml"]
# What the memory provider in the ``_external/`` rows declares: every folder they restore, the Synapse
# home included, so the token stays out even where a provider declares the folder holding it.
_DECLARED = (".honcho", ".synapse-notes", ".synapse")


def _touch(root: Path, rel: str) -> None:
    path = root / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("marker\n", encoding="utf-8")


def test_full_backup_leaves_the_proxy_token_and_its_staging_file_out(tmp_path):
    from synapse_cli.backup import _iter_backup_files

    root = tmp_path / "home"
    for rel in _TOKEN_PATHS + _KEPT:
        _touch(root, rel)

    # Compared case-folded: on a case-insensitive volume the walk returns each entry's first spelling.
    selected = {rel.as_posix().casefold() for _, rel in _iter_backup_files(root, tmp_path / "out.zip")}

    assert not selected & {rel.casefold() for rel in _TOKEN_PATHS}
    assert {rel.casefold() for rel in _KEPT} <= selected


def test_full_backup_leaves_the_proxy_token_out_of_an_active_provider_s_external_files(
        tmp_path, monkeypatch, install_memory_provider):
    """The active memory provider's declared files go into ``_external/``; where it declares the
    folder holding the Synapse home, the proxy tokens and their staging files there stay out."""
    from synapse_cli.backup import run_backup

    synapse_home = tmp_path / ".synapse"
    for rel in _TOKEN_PATHS + _KEPT:
        _touch(synapse_home, rel)
    install_memory_provider(synapse_home, ".synapse")
    (synapse_home / "config.yaml").write_text("memory:\n  provider: declaring\n")
    monkeypatch.setenv("SYNAPSE_HOME", str(synapse_home))
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    run_backup(Namespace(output=str(tmp_path / "out.zip")))

    with zipfile.ZipFile(tmp_path / "out.zip") as zf:
        external = {n.removeprefix("_external/.synapse/").casefold() for n in zf.namelist() if n.startswith("_external/")}
    assert not external & {rel.casefold() for rel in _TOKEN_PATHS}
    assert {rel.casefold() for rel in _KEPT} <= external


def _import(tmp_path, monkeypatch, members: dict[str, str], user_home: Path | None = None, *,
            active: str = ".synapse", damaged: str | None = None, install=None, declared: tuple[str, ...] = (),
            ) -> tuple[Path, int | None]:
    """Run a real ``synapse import`` of a ZIP holding ``members`` into ``<tmp>/<active>``, with
    ``user_home`` (default ``tmp_path``) as the user's home; the ``damaged`` member fails its CRC.
    ``install`` (the ``install_memory_provider`` fixture) installs a memory provider declaring the
    home-relative ``declared`` paths first. Return the Synapse home and the command's exit status."""
    import synapse_cli.gateway as gateway_mod
    from synapse_cli.backup import run_import

    monkeypatch.setattr(service_setup, "ensure_gateway_service", lambda **kw: False)
    monkeypatch.setattr(gateway_mod, "_is_service_running", lambda: False)
    synapse_home = tmp_path / active
    synapse_home.mkdir(parents=True)
    (synapse_home / "config.yaml").write_text("model: live\n")
    if install:
        install(synapse_home, *declared)
    monkeypatch.setenv("SYNAPSE_HOME", str(synapse_home))
    monkeypatch.setattr(Path, "home", lambda: user_home or tmp_path)
    zip_path = tmp_path / "backup.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:  # stored: a flipped data byte fails the CRC
        for name, content in members.items():
            zf.writestr(name, content)
    if damaged:
        with zipfile.ZipFile(zip_path) as zf:
            info = zf.getinfo(damaged)
        raw = bytearray(zip_path.read_bytes())
        raw[info.header_offset + 30 + len(info.filename.encode()) + len(info.extra)] ^= 0xFF
        zip_path.write_bytes(bytes(raw))
    status = run_import(Namespace(zipfile=str(zip_path), force=True))
    return synapse_home, status


def test_import_of_an_older_backup_does_not_recreate_the_proxy_token(tmp_path, monkeypatch):
    members = {rel: "archived-proxy-token\n" for rel in _TOKEN_PATHS}
    members.update({"config.yaml": "model: restored\n", "notes.tmp": "user note\n",
                    "profiles/work/config.yaml": "model: work\n"})
    synapse_home, _ = _import(tmp_path, monkeypatch, members)

    assert (synapse_home / "config.yaml").read_text() == "model: restored\n"
    assert (synapse_home / "notes.tmp").read_text() == "user note\n"
    assert (synapse_home / "profiles/work/config.yaml").read_text() == "model: work\n"
    assert [rel for rel in _TOKEN_PATHS if (synapse_home / rel).exists()] == []


def test_import_never_restores_the_proxy_token_through_an_external_member(tmp_path, monkeypatch, install_memory_provider):
    """``_external/`` members restore relative to the user's home, which holds the Synapse home;
    one that lands on a profile's proxy token is skipped like the SYNAPSE_HOME-relative members,
    even where an installed memory provider declares the folder holding it."""
    tokens = [".synapse/proxy_token", ".synapse/PROXY_TOKEN", ".synapse/profiles/work/.proxy_token.ab12cd.tmp",
              ".synapse/Profiles/work/Proxy_Token"]
    members = {f"_external/{rel}": "archived-proxy-token\n" for rel in tokens}
    members.update({"_external/.honcho/config.json": "{}\n", "_external/.synapse-notes/proxy_token": "user\n",
                    "config.yaml": "model: restored\n"})
    _, status = _import(tmp_path, monkeypatch, members, install=install_memory_provider, declared=_DECLARED)

    assert status is None
    assert (tmp_path / ".honcho/config.json").read_text() == "{}\n"
    assert (tmp_path / ".synapse-notes/proxy_token").read_text() == "user\n"  # outside the Synapse home
    assert [rel for rel in tokens if (tmp_path / rel).exists()] == []


def test_a_proxy_token_member_no_provider_declares_is_left_out_once_as_the_token(
        tmp_path, monkeypatch, install_memory_provider, capsys):
    """A token member outside every declared path is the proxy token first: left out without a
    warning, so it neither asks for the provider to be installed nor ends the import incomplete."""
    tokens = [".synapse/proxy_token", ".synapse/profiles/work/proxy_token"]
    members = {f"_external/{rel}": "archived-proxy-token\n" for rel in tokens}
    members.update({"_external/.honcho/config.json": "{}\n", "config.yaml": "model: restored\n"})
    synapse_home, status = _import(tmp_path, monkeypatch, members, install=install_memory_provider, declared=(".honcho",))

    out = capsys.readouterr().out
    assert status is None
    assert "_external/.synapse/" not in out and "declares" not in out
    assert (synapse_home / "config.yaml").read_text() == "model: restored\n"
    assert [rel for rel in tokens if (tmp_path / rel).exists()] == []


def test_an_external_member_reaching_the_synapse_home_by_another_spelling_is_still_skipped(
        tmp_path, monkeypatch, install_memory_provider):
    """On a case-insensitive POSIX volume ``~/.SYNAPSE`` is the Synapse home, and ``resolve()`` may keep
    that spelling. Here the user's home is reached through a symlink alias whose spelling
    ``resolve()`` keeps, which gives the same shape on any host: the alias path is not textually
    under the Synapse home but is the same directory."""
    real_home, alias = tmp_path / "real", tmp_path / "alias"
    real_home.mkdir()
    alias.symlink_to(real_home, target_is_directory=True)
    real_resolve = Path.resolve

    def resolve(self, strict=False):  # keeps the alias spelling, as a case-insensitive volume keeps case
        return Path(os.path.abspath(self)) if str(self).startswith(str(alias)) else real_resolve(self, strict)

    monkeypatch.setattr(Path, "resolve", resolve)
    tokens = [".synapse/proxy_token", ".synapse/Profiles/work/proxy_token", ".synapse/profiles/work/.proxy_token.ab12cd.tmp"]
    members = {f"_external/{rel}": "archived-proxy-token\n" for rel in tokens}
    members.update({"_external/.honcho/config.json": "{}\n", "_external/.synapse-notes/proxy_token": "user\n",
                    "_external/.synapse/skills/x/proxy_token": "skill data\n", "config.yaml": "model: restored\n"})
    synapse_home, status = _import(real_home, monkeypatch, members, user_home=alias, install=install_memory_provider,
                                  declared=_DECLARED)

    assert status is None
    assert (real_home / ".honcho/config.json").read_text() == "{}\n"
    assert (real_home / ".synapse-notes/proxy_token").read_text() == "user\n"
    assert (synapse_home / "skills/x/proxy_token").read_text() == "skill data\n"
    assert [rel for rel in tokens if (real_home / rel).exists()] == []


def test_an_unresolvable_external_destination_is_reported_and_the_import_continues(
        tmp_path, monkeypatch, capsys, install_memory_provider):
    """A destination the proxy-token check cannot resolve is a per-member failure: reported in the
    warnings, never written, and the other members still restore."""
    real_resolve = Path.resolve

    def resolve(self, strict=False):
        if self.name == "locked":
            raise PermissionError(13, "Permission denied", str(self))
        return real_resolve(self, strict)

    monkeypatch.setattr(Path, "resolve", resolve)
    members = {"_external/.cache-x/locked/notes.json": "{}\n", "_external/.honcho/config.json": "{}\n",
               "config.yaml": "model: restored\n"}
    synapse_home, status = _import(tmp_path, monkeypatch, members, install=install_memory_provider, declared=_DECLARED)

    assert status == 1
    assert "_external/.cache-x/locked/notes.json: [Errno 13] Permission denied" in capsys.readouterr().out
    assert not (tmp_path / ".cache-x/locked/notes.json").exists()
    assert (tmp_path / ".honcho/config.json").read_text() == "{}\n"
    assert (synapse_home / "config.yaml").read_text() == "model: restored\n"


def test_a_damaged_external_proxy_token_member_does_not_block_the_restore(tmp_path, monkeypatch, install_memory_provider):
    """The integrity pre-flight checks only members the restore writes; an ``_external/`` member
    that lands on the proxy token is never written, so its damage cannot refuse the archive."""
    members = {"_external/.synapse/proxy_token": "archived-proxy-token\n", "_external/.honcho/config.json": "{}\n",
               "config.yaml": "model: restored\n"}
    synapse_home, status = _import(tmp_path, monkeypatch, members, damaged="_external/.synapse/proxy_token",
                                  install=install_memory_provider, declared=_DECLARED)

    assert status is None
    assert (synapse_home / "config.yaml").read_text() == "model: restored\n"
    assert (tmp_path / ".honcho/config.json").read_text() == "{}\n"
    assert not (synapse_home / "proxy_token").exists()


def test_a_damaged_external_member_the_restore_writes_still_blocks_it(tmp_path, monkeypatch, install_memory_provider):
    members = {"_external/.honcho/config.json": "{}\n", "config.yaml": "model: restored\n"}
    synapse_home, status = _import(tmp_path, monkeypatch, members, damaged="_external/.honcho/config.json",
                                  install=install_memory_provider, declared=_DECLARED)

    assert status == 1
    assert (synapse_home / "config.yaml").read_text() == "model: live\n"


def test_a_profile_import_leaves_the_installation_s_other_proxy_tokens_alone(tmp_path, monkeypatch, install_memory_provider):
    """``synapse -p work import`` restores into the work profile, but an ``_external/`` member can
    still name the default profile's (or another profile's) published token under the same root."""
    root = tmp_path / ".synapse"
    (root / "profiles/other").mkdir(parents=True)
    (root / "proxy_token").write_text("live-default-token\n")
    (root / "profiles/other/proxy_token").write_text("live-other-token\n")
    tokens = [".synapse/proxy_token", ".synapse/profiles/other/proxy_token", ".synapse/profiles/work/proxy_token"]
    members = {f"_external/{rel}": "archived-proxy-token\n" for rel in tokens}
    members.update({"config.yaml": "model: restored\n", "_external/.synapse/notes.txt": "user\n"})
    synapse_home, status = _import(tmp_path, monkeypatch, members, active=".synapse/profiles/work",
                                  install=install_memory_provider, declared=_DECLARED)

    assert status is None
    assert synapse_home == root / "profiles/work"
    assert (synapse_home / "config.yaml").read_text() == "model: restored\n"  # profile files restore where they did
    assert (root / "notes.txt").read_text() == "user\n"
    assert (root / "proxy_token").read_text() == "live-default-token\n"
    assert (root / "profiles/other/proxy_token").read_text() == "live-other-token\n"
    assert not (synapse_home / "proxy_token").exists()
