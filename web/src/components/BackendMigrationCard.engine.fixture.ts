// Engine and route output captured on this branch with the engine tests' fake host and the route test client
// (real engine, real routes; a scratch home per case): the plan route's blockers for the new refusals, the
// status route's records for a late turn (exit 4), a run killed while writing a file (exit 5), refused
// restores with missing backups, a relative launcher refused in the background, and an unrecognized record
// state. Pasted as returned.

export const unknownActivityBlocker = "Cannot tell whether turns are running on the old backend: these turn-marker files cannot be read, or hold a marker whose writer cannot be checked: /var/tmp/synapse-pytest-1000/r-hnrt3wof/pytest-of-mark/pytest-0/test_unreadable_marker_automat0/synapse-home/desktop/interrupted_turns.json. To move it, confirm it is idle, then re-run with --force-interrupt (any running turn is interrupted).";

export const refusedUrlPlans = {
  "held": {
    "applied": false,
    "dry_run": true,
    "exit_code": 3,
    "plan": {
      "home": "/var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_refused_url0/synapse-home",
      "old_backend": null,
      "old_address": null,
      "new_address": null,
      "keep_webapp_address": false,
      "copy_env_keys": [],
      "generate_secret": false,
      "public_url": null,
      "auth_before": null,
      "gateway": {},
      "linger": null,
      "webapp_bundle_missing": null,
      "running_turns": null,
      "blockers": [
        "The old backend's public URL (dashboard.public_url) is not one the gateway accepts as webapp.public_url: it must be http:// or https:// with no credentials, query or fragment. Fix it, or set webapp.public_url yourself (its value is not printed here)."
      ],
      "unsupported": [
        {
          "supervisor": "systemd",
          "unit": "synapse-dashboard.service",
          "pid": 4242,
          "instructions": "The backend is a systemd SYSTEM unit: this command changes no system unit, and synapse -p default cannot run as root on a per-user install. Run the steps below as yourself; only the one `sudo systemctl` line needs root.",
          "steps": []
        }
      ],
      "notices": [],
      "nothing_to_do": false,
      "steps": [],
      "text": [
        "Backend migration plan (dry run — nothing changed)",
        "  home:          /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_refused_url0/synapse-home",
        "  ✗ systemd synapse-dashboard.service cannot be migrated automatically. Nothing changed.",
        "    The backend is a systemd SYSTEM unit: this command changes no system unit, and synapse -p default cannot run as root on a per-user install. Run the steps below as yourself; only the one `sudo systemctl` line needs root.",
        "    Steps, in this order (one command per line):",
        "",
        "  ✗ Blockers (nothing will be changed):",
        "    • The old backend's public URL (dashboard.public_url) is not one the gateway accepts as webapp.public_url: it must be http:// or https:// with no credentials, query or fragment. Fix it, or set webapp.public_url yourself (its value is not printed here)."
      ],
      "expect_token": null,
      "found": true
    },
    "report": [
      {
        "supervisor": "systemd",
        "running": true,
        "pid": 4242,
        "unit": "synapse-dashboard.service",
        "scope": "system",
        "state": "enabled",
        "this_home": true,
        "not_applied": "",
        "notes": []
      }
    ],
    "run": {
      "state": "none",
      "step": "",
      "steps": [],
      "message": "",
      "old_address": "",
      "new_address": "",
      "started_at": 0.0,
      "finished_at": null,
      "manual_steps": [],
      "reason": null
    },
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  },
  "forced": {
    "applied": false,
    "dry_run": true,
    "exit_code": 3,
    "plan": {
      "home": "/var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_refused_url0/synapse-home",
      "old_backend": null,
      "old_address": null,
      "new_address": null,
      "keep_webapp_address": false,
      "copy_env_keys": [],
      "generate_secret": false,
      "public_url": null,
      "auth_before": null,
      "gateway": {},
      "linger": null,
      "webapp_bundle_missing": null,
      "running_turns": null,
      "blockers": [
        "The old backend's public URL (dashboard.public_url) is not one the gateway accepts as webapp.public_url: it must be http:// or https:// with no credentials, query or fragment. Fix it, or set webapp.public_url yourself (its value is not printed here)."
      ],
      "unsupported": [
        {
          "supervisor": "systemd",
          "unit": "synapse-dashboard.service",
          "pid": 4242,
          "instructions": "The backend is a systemd SYSTEM unit: this command changes no system unit, and synapse -p default cannot run as root on a per-user install. Run the steps below as yourself; only the one `sudo systemctl` line needs root.",
          "steps": []
        }
      ],
      "notices": [],
      "nothing_to_do": false,
      "steps": [],
      "text": [
        "Backend migration plan (dry run — nothing changed)",
        "  home:          /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_refused_url0/synapse-home",
        "  ✗ systemd synapse-dashboard.service cannot be migrated automatically. Nothing changed.",
        "    The backend is a systemd SYSTEM unit: this command changes no system unit, and synapse -p default cannot run as root on a per-user install. Run the steps below as yourself; only the one `sudo systemctl` line needs root.",
        "    Steps, in this order (one command per line):",
        "",
        "  ✗ Blockers (nothing will be changed):",
        "    • The old backend's public URL (dashboard.public_url) is not one the gateway accepts as webapp.public_url: it must be http:// or https:// with no credentials, query or fragment. Fix it, or set webapp.public_url yourself (its value is not printed here)."
      ],
      "expect_token": null,
      "found": true
    },
    "report": [
      {
        "supervisor": "systemd",
        "running": true,
        "pid": 4242,
        "unit": "synapse-dashboard.service",
        "scope": "system",
        "state": "enabled",
        "this_home": true,
        "not_applied": "",
        "notes": []
      }
    ],
    "run": {
      "state": "none",
      "step": "",
      "steps": [],
      "message": "",
      "old_address": "",
      "new_address": "",
      "started_at": 0.0,
      "finished_at": null,
      "manual_steps": [],
      "reason": null
    },
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  }
};

export const refusalBlockers = {
  "configBackend": "SYNAPSE_CONFIG_BACKEND=remote keeps the settings outside config.yaml, but the migration backs up, rolls back and restores only config.yaml, so it needs the file config backend. Move this home by hand with the steps in the docs. Nothing changed.",
  "providers": "The old backend requires sign-in but its sign-in providers could not be read (127.0.0.1:9119/api/auth/providers did not answer), so the move could not check that the gateway offers the same ones. Check that the old backend answers there, then run this again. Nothing changed.",
  "managed": "The managed config /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_managed0/managed/config.yaml sets webapp.port, which the gateway applies after this home's config.yaml: after the move its Webapp would serve 0.0.0.0:8000 instead of serving 0.0.0.0:9119, so the old backend would be stopped for nothing. Have the administrator change that setting, then run this again. Nothing changed.",
  "guardPath": "/var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_refusals_guard_path_0/systemd-user/synapse-dashboard.service.d/synapse-migrated.conf already exists; move it aside before migrating this backend."
};

export const relativeLauncherStatus = {
  "state": "failed",
  "step": "preflight",
  "steps": [
    {
      "name": "preflight",
      "state": "failed"
    }
  ],
  "message": "the background migration did not start (exit 3): the old backend was started by a relative path and its working directory could not be read; nothing changed",
  "old_address": "",
  "new_address": "",
  "started_at": 1795209898.7127728,
  "finished_at": 1795209898.7127728,
  "manual_steps": [],
  "refused": true,
  "reason": null,
  "log_tail": [],
  "launcher": null,
  "served_by": "dashboard",
  "now": 1795209898.741727,
  "profile": "default",
  "commands": {
    "status": "synapse -p default gateway migrate --backends --status",
    "restore": "synapse -p default gateway migrate --backends --restore"
  }
};

export const lateTurnStatus = {
  "running": {
    "state": "rolled_back",
    "step": "gateway_service",
    "steps": [
      {
        "name": "preflight",
        "state": "done"
      },
      {
        "name": "manifest",
        "state": "done"
      },
      {
        "name": "webapp_bundle",
        "state": "undone"
      },
      {
        "name": "write_config",
        "state": "undone"
      },
      {
        "name": "gateway_service",
        "state": "undone"
      },
      {
        "name": "stop_old_backend",
        "state": "pending"
      },
      {
        "name": "start_gateway",
        "state": "pending"
      },
      {
        "name": "verify",
        "state": "pending"
      }
    ],
    "message": "gateway_service failed: 1 turn(s) are running on the old backend. Wait for them to finish, or re-run with --force-interrupt (they are interrupted). The old backend has not been stopped.; rolled back, old backend verified on 0.0.0.0:9119",
    "old_address": "0.0.0.0:9119",
    "new_address": "0.0.0.0:9119",
    "started_at": 1795209897.5860546,
    "finished_at": 1795209897.6516888,
    "manual_steps": [],
    "reason": "gateway_service failed: 1 turn(s) are running on the old backend. Wait for them to finish, or re-run with --force-interrupt (they are interrupted). The old backend has not been stopped.",
    "log_tail": [],
    "launcher": null,
    "served_by": "dashboard",
    "now": 1795209897.6841922,
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  },
  "unknown": {
    "state": "rolled_back",
    "step": "gateway_service",
    "steps": [
      {
        "name": "preflight",
        "state": "done"
      },
      {
        "name": "manifest",
        "state": "done"
      },
      {
        "name": "webapp_bundle",
        "state": "undone"
      },
      {
        "name": "write_config",
        "state": "undone"
      },
      {
        "name": "gateway_service",
        "state": "undone"
      },
      {
        "name": "stop_old_backend",
        "state": "pending"
      },
      {
        "name": "start_gateway",
        "state": "pending"
      },
      {
        "name": "verify",
        "state": "pending"
      }
    ],
    "message": "gateway_service failed: Cannot tell whether turns are running on the old backend: its turn activity could not be read. To move it, confirm it is idle, then re-run with --force-interrupt (any running turn is interrupted). The old backend has not been stopped.; rolled back, old backend verified on 0.0.0.0:9119",
    "old_address": "0.0.0.0:9119",
    "new_address": "0.0.0.0:9119",
    "started_at": 1795209897.7477152,
    "finished_at": 1795209897.8543587,
    "manual_steps": [],
    "reason": "gateway_service failed: Cannot tell whether turns are running on the old backend: its turn activity could not be read. To move it, confirm it is idle, then re-run with --force-interrupt (any running turn is interrupted). The old backend has not been stopped.",
    "log_tail": [],
    "launcher": null,
    "served_by": "dashboard",
    "now": 1795209897.8841934,
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  }
};

export const killedWhileWritingStatus = {
  "config": {
    "state": "failed",
    "step": "write_config",
    "steps": [
      {
        "name": "preflight",
        "state": "done"
      },
      {
        "name": "manifest",
        "state": "done"
      },
      {
        "name": "webapp_bundle",
        "state": "done"
      },
      {
        "name": "write_config",
        "state": "running"
      },
      {
        "name": "gateway_service",
        "state": "pending"
      },
      {
        "name": "stop_old_backend",
        "state": "pending"
      },
      {
        "name": "start_gateway",
        "state": "pending"
      },
      {
        "name": "verify",
        "state": "pending"
      }
    ],
    "message": "interrupted at write_config; rollback incomplete: restored config.yaml: the migration stopped while writing /var/tmp/synapse-pytest-1000/r-6k0fwp96/pytest-of-mark/pytest-0/test_killed_while_writing_conf0/synapse-home/config.yaml, so it may hold the migration's changes; it was not written back",
    "old_address": "0.0.0.0:9119",
    "new_address": "0.0.0.0:9119",
    "started_at": 1795209912.180449,
    "finished_at": 1795209912.7922745,
    "manual_steps": [
      "synapse -p default gateway stop",
      "the migration stopped while writing /var/tmp/synapse-pytest-1000/r-6k0fwp96/pytest-of-mark/pytest-0/test_killed_while_writing_conf0/synapse-home/config.yaml, so it may hold the migration's changes: compare it with /var/tmp/synapse-pytest-1000/r-6k0fwp96/pytest-of-mark/pytest-0/test_killed_while_writing_conf0/synapse-home/backend_migration/config.yaml.bak and put back by hand what the migration changed, before you start the old backend",
      "/var/tmp/synapse-pytest-1000/r-6k0fwp96/pytest-of-mark/pytest-0/test_killed_while_writing_conf0/synapse-home/.env was restored from its backup (nothing to do for it)",
      "synapse -p default gateway uninstall",
      "systemctl --user enable synapse-dashboard.service",
      "systemctl --user start synapse-dashboard.service"
    ],
    "reason": "interrupted at write_config",
    "log_tail": [],
    "launcher": null,
    "served_by": "dashboard",
    "now": 1795209912.9019082,
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  },
  "env": {
    "state": "failed",
    "step": "write_config",
    "steps": [
      {
        "name": "preflight",
        "state": "done"
      },
      {
        "name": "manifest",
        "state": "done"
      },
      {
        "name": "webapp_bundle",
        "state": "done"
      },
      {
        "name": "write_config",
        "state": "running"
      },
      {
        "name": "gateway_service",
        "state": "pending"
      },
      {
        "name": "stop_old_backend",
        "state": "pending"
      },
      {
        "name": "start_gateway",
        "state": "pending"
      },
      {
        "name": "verify",
        "state": "pending"
      }
    ],
    "message": "interrupted at write_config; rollback incomplete: restored .env: the migration stopped while writing /var/tmp/synapse-pytest-1000/r-6k0fwp96/pytest-of-mark/pytest-0/test_killed_while_writing__env0/synapse-home/.env, so it may hold the migration's changes; it was not written back",
    "old_address": "0.0.0.0:9119",
    "new_address": "0.0.0.0:9119",
    "started_at": 1795209913.6149676,
    "finished_at": 1795209914.2343907,
    "manual_steps": [
      "synapse -p default gateway stop",
      "/var/tmp/synapse-pytest-1000/r-6k0fwp96/pytest-of-mark/pytest-0/test_killed_while_writing__env0/synapse-home/config.yaml was restored from its backup (nothing to do for it)",
      "the migration stopped while writing /var/tmp/synapse-pytest-1000/r-6k0fwp96/pytest-of-mark/pytest-0/test_killed_while_writing__env0/synapse-home/.env, so it may hold the migration's changes: compare it with /var/tmp/synapse-pytest-1000/r-6k0fwp96/pytest-of-mark/pytest-0/test_killed_while_writing__env0/synapse-home/backend_migration/env.bak and put back by hand what the migration changed, before you start the old backend",
      "synapse -p default gateway uninstall",
      "systemctl --user enable synapse-dashboard.service",
      "systemctl --user start synapse-dashboard.service"
    ],
    "reason": "interrupted at write_config",
    "log_tail": [],
    "launcher": null,
    "served_by": "dashboard",
    "now": 1795209914.3737178,
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  }
};

export const restoreRefusedStatus = {
  "envMissing": {
    "state": "failed",
    "step": "preflight",
    "steps": [
      {
        "name": "preflight",
        "state": "failed"
      }
    ],
    "message": "the background restore did not start (exit 3): the backup of .env (/var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_env_missing_0/synapse-home/backend_migration/env.bak) cannot be read: No such file or directory; a restore would overwrite it, so nothing was written: your edits were kept and the gateway keeps serving; nothing changed",
    "old_address": "",
    "new_address": "",
    "started_at": 1795209898.007876,
    "finished_at": 1795209898.007876,
    "manual_steps": [
      "synapse -p default gateway stop",
      "cp /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_env_missing_0/synapse-home/backend_migration/config.yaml.bak /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_env_missing_0/synapse-home/config.yaml",
      "the backup /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_env_missing_0/synapse-home/backend_migration/env.bak of .env is missing or cannot be read: recover it, or put /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_env_missing_0/synapse-home/.env back as it was before the migration by hand, before you start the old backend",
      "synapse -p default gateway uninstall",
      "rm -f /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_env_missing_0/systemd-user/synapse-dashboard.service.d/synapse-migrated.conf && systemctl --user daemon-reload",
      "systemctl --user enable synapse-dashboard.service",
      "systemctl --user start synapse-dashboard.service"
    ],
    "refused": true,
    "reason": null,
    "log_tail": [],
    "launcher": null,
    "served_by": "dashboard",
    "now": 1795209898.0234776,
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  },
  "configMissing": {
    "state": "failed",
    "step": "preflight",
    "steps": [
      {
        "name": "preflight",
        "state": "failed"
      }
    ],
    "message": "the background restore did not start (exit 3): the backup of config.yaml (/var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_config_missing_0/synapse-home/backend_migration/config.yaml.bak) cannot be read: No such file or directory; a restore would overwrite it, so nothing was written: your edits were kept and the gateway keeps serving; nothing changed",
    "old_address": "",
    "new_address": "",
    "started_at": 1795209898.158249,
    "finished_at": 1795209898.158249,
    "manual_steps": [
      "synapse -p default gateway stop",
      "the backup /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_config_missing_0/synapse-home/backend_migration/config.yaml.bak of config.yaml is missing or cannot be read: recover it, or put /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_config_missing_0/synapse-home/config.yaml back as it was before the migration by hand, before you start the old backend",
      "cp /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_config_missing_0/synapse-home/backend_migration/env.bak /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_config_missing_0/synapse-home/.env && chmod 600 /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_config_missing_0/synapse-home/.env",
      "synapse -p default gateway uninstall",
      "rm -f /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_config_missing_0/systemd-user/synapse-dashboard.service.d/synapse-migrated.conf && systemctl --user daemon-reload",
      "systemctl --user enable synapse-dashboard.service",
      "systemctl --user start synapse-dashboard.service"
    ],
    "refused": true,
    "reason": null,
    "log_tail": [],
    "launcher": null,
    "served_by": "dashboard",
    "now": 1795209898.1767595,
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  },
  "bothMissing": {
    "state": "failed",
    "step": "preflight",
    "steps": [
      {
        "name": "preflight",
        "state": "failed"
      }
    ],
    "message": "the background restore did not start (exit 3): the backup of config.yaml (/var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_both_missing_0/synapse-home/backend_migration/config.yaml.bak) cannot be read: No such file or directory; a restore would overwrite it, so nothing was written: your edits were kept and the gateway keeps serving; nothing changed",
    "old_address": "",
    "new_address": "",
    "started_at": 1795209898.316791,
    "finished_at": 1795209898.316791,
    "manual_steps": [
      "synapse -p default gateway stop",
      "the backup /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_both_missing_0/synapse-home/backend_migration/config.yaml.bak of config.yaml is missing or cannot be read: recover it, or put /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_both_missing_0/synapse-home/config.yaml back as it was before the migration by hand, before you start the old backend",
      "the backup /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_both_missing_0/synapse-home/backend_migration/env.bak of .env is missing or cannot be read: recover it, or put /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_both_missing_0/synapse-home/.env back as it was before the migration by hand, before you start the old backend",
      "synapse -p default gateway uninstall",
      "rm -f /var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_restore_both_missing_0/systemd-user/synapse-dashboard.service.d/synapse-migrated.conf && systemctl --user daemon-reload",
      "systemctl --user enable synapse-dashboard.service",
      "systemctl --user start synapse-dashboard.service"
    ],
    "refused": true,
    "reason": null,
    "log_tail": [],
    "launcher": null,
    "served_by": "dashboard",
    "now": 1795209898.3347783,
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  }
};

export const unknownStateStatus = {
  "state": "failed",
  "step": "",
  "steps": [],
  "message": "/var/tmp/synapse-pytest-1000/r-deb5velf/pytest-of-mark/pytest-0/test_unknown_state0/synapse-home/backend_migration.json has an unrecognized migration state; nothing can be undone automatically",
  "old_address": "",
  "new_address": "",
  "started_at": 0.0,
  "finished_at": null,
  "manual_steps": [],
  "reason": null,
  "log_tail": [],
  "launcher": null,
  "served_by": "dashboard",
  "now": 1795209898.4772065,
  "profile": "default",
  "commands": {
    "status": "synapse -p default gateway migrate --backends --status",
    "restore": "synapse -p default gateway migrate --backends --restore"
  }
};

// The status route's record after the old backend changed between the check and the stop (exit 4).
export const changedBackendStatus = {
  "state": "rolled_back",
  "step": "gateway_service",
  "steps": [
    {
      "name": "preflight",
      "state": "done"
    },
    {
      "name": "manifest",
      "state": "done"
    },
    {
      "name": "webapp_bundle",
      "state": "undone"
    },
    {
      "name": "write_config",
      "state": "undone"
    },
    {
      "name": "gateway_service",
      "state": "undone"
    },
    {
      "name": "stop_old_backend",
      "state": "pending"
    },
    {
      "name": "start_gateway",
      "state": "pending"
    },
    {
      "name": "verify",
      "state": "pending"
    }
  ],
  "message": "gateway_service failed: the old backend changed since the check (it was pid 4242 at the check and is pid 5242 now), so the stop would reach a process the checks never saw. The old backend has not been stopped; run this command again.; rolled back, old backend verified on 0.0.0.0:9119",
  "old_address": "0.0.0.0:9119",
  "new_address": "0.0.0.0:9119",
  "started_at": 1795212431.7260187,
  "finished_at": 1795212431.921434,
  "manual_steps": [],
  "reason": "gateway_service failed: the old backend changed since the check (it was pid 4242 at the check and is pid 5242 now), so the stop would reach a process the checks never saw. The old backend has not been stopped; run this command again.",
  "log_tail": [],
  "launcher": null,
  "served_by": "dashboard",
  "now": 1795212431.943505,
  "profile": "default",
  "commands": {
    "status": "synapse -p default gateway migrate --backends --status",
    "restore": "synapse -p default gateway migrate --backends --restore"
  }
};

// The apply route's answers with Remote Config selected: its own pre-check, and the launcher's refusal (the
// --detach parent exits 3 and writes no refusal record) when the pre-check let it through.
export const nonFileBackendApply = {
  "precheck": {
    "ok": false,
    "error": "blocked",
    "message": "The move cannot start yet.",
    "blockers": [
      "SYNAPSE_CONFIG_BACKEND=remote keeps the settings outside config.yaml, but the migration backs up, rolls back and restores only config.yaml, so it needs the file config backend. Move this home by hand with the steps in the docs. Nothing changed."
    ]
  },
  "launcher": {
    "ok": false,
    "error": "not_started",
    "message": "SYNAPSE_CONFIG_BACKEND=remote keeps the settings outside config.yaml, but the migration backs up, rolls back and restores only config.yaml, so it needs the file config backend. Move this home by hand with the steps in the docs. Nothing changed.",
    "status_command": "synapse -p default gateway migrate --backends --status"
  }
};

// A move whose Webapp build fails while the old backend goes offline: rollback incomplete (exit 5), as the
// status route returns it, for a systemd user unit and a hand-started backend.
export const exit5BundleStatus = {
  "systemd": {
    "state": "failed",
    "step": "webapp_bundle",
    "steps": [
      {
        "name": "preflight",
        "state": "done"
      },
      {
        "name": "manifest",
        "state": "done"
      },
      {
        "name": "webapp_bundle",
        "state": "failed"
      },
      {
        "name": "write_config",
        "state": "pending"
      },
      {
        "name": "gateway_service",
        "state": "pending"
      },
      {
        "name": "stop_old_backend",
        "state": "pending"
      },
      {
        "name": "start_gateway",
        "state": "pending"
      },
      {
        "name": "verify",
        "state": "pending"
      }
    ],
    "message": "webapp_bundle failed: the Webapp bundle is still missing after the build: dist/index.html is missing; rollback incomplete: old backend not verified: synapse-dashboard.service is not active",
    "old_address": "0.0.0.0:9119",
    "new_address": "0.0.0.0:9119",
    "started_at": 1795213477.5999467,
    "finished_at": 1795213537.6100283,
    "manual_steps": [
      "synapse -p default gateway stop",
      "cp /var/tmp/synapse-pytest-1000/r-ua90v9hb/pytest-of-mark/pytest-0/test_bundle_fails_and_old_back0/synapse-home/backend_migration/config.yaml.bak /var/tmp/synapse-pytest-1000/r-ua90v9hb/pytest-of-mark/pytest-0/test_bundle_fails_and_old_back0/synapse-home/config.yaml",
      "cp /var/tmp/synapse-pytest-1000/r-ua90v9hb/pytest-of-mark/pytest-0/test_bundle_fails_and_old_back0/synapse-home/backend_migration/env.bak /var/tmp/synapse-pytest-1000/r-ua90v9hb/pytest-of-mark/pytest-0/test_bundle_fails_and_old_back0/synapse-home/.env && chmod 600 /var/tmp/synapse-pytest-1000/r-ua90v9hb/pytest-of-mark/pytest-0/test_bundle_fails_and_old_back0/synapse-home/.env",
      "synapse -p default gateway uninstall",
      "systemctl --user enable synapse-dashboard.service",
      "systemctl --user start synapse-dashboard.service"
    ],
    "reason": "webapp_bundle failed: the Webapp bundle is still missing after the build: dist/index.html is missing",
    "log_tail": [],
    "launcher": null,
    "served_by": "dashboard",
    "now": 1795213537.622485,
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  },
  "manual": {
    "state": "failed",
    "step": "webapp_bundle",
    "steps": [
      {
        "name": "preflight",
        "state": "done"
      },
      {
        "name": "manifest",
        "state": "done"
      },
      {
        "name": "webapp_bundle",
        "state": "failed"
      },
      {
        "name": "write_config",
        "state": "pending"
      },
      {
        "name": "gateway_service",
        "state": "pending"
      },
      {
        "name": "stop_old_backend",
        "state": "pending"
      },
      {
        "name": "start_gateway",
        "state": "pending"
      },
      {
        "name": "verify",
        "state": "pending"
      }
    ],
    "message": "webapp_bundle failed: the Webapp bundle is still missing after the build: dist/index.html is missing; rollback incomplete: old backend not verified: synapse-dashboard.service is not active",
    "old_address": "0.0.0.0:9119",
    "new_address": "0.0.0.0:9119",
    "started_at": 1795213537.6783073,
    "finished_at": 1795213597.6890085,
    "manual_steps": [
      "synapse -p default gateway stop",
      "cp /var/tmp/synapse-pytest-1000/r-ua90v9hb/pytest-of-mark/pytest-0/test_bundle_fails_and_old_back1/synapse-home/backend_migration/config.yaml.bak /var/tmp/synapse-pytest-1000/r-ua90v9hb/pytest-of-mark/pytest-0/test_bundle_fails_and_old_back1/synapse-home/config.yaml",
      "cp /var/tmp/synapse-pytest-1000/r-ua90v9hb/pytest-of-mark/pytest-0/test_bundle_fails_and_old_back1/synapse-home/backend_migration/env.bak /var/tmp/synapse-pytest-1000/r-ua90v9hb/pytest-of-mark/pytest-0/test_bundle_fails_and_old_back1/synapse-home/.env && chmod 600 /var/tmp/synapse-pytest-1000/r-ua90v9hb/pytest-of-mark/pytest-0/test_bundle_fails_and_old_back1/synapse-home/.env",
      "synapse -p default gateway uninstall",
      "start the old backend again the way you started it before (it was pid 4242), so it serves 0.0.0.0:9119 again"
    ],
    "reason": "webapp_bundle failed: the Webapp bundle is still missing after the build: dist/index.html is missing",
    "log_tail": [],
    "launcher": null,
    "served_by": "dashboard",
    "now": 1795213597.6973193,
    "profile": "default",
    "commands": {
      "status": "synapse -p default gateway migrate --backends --status",
      "restore": "synapse -p default gateway migrate --backends --restore"
    }
  }
};

// The plan route's blockers for a Synapse home whose path holds the engine's remedy text: a symbolic-link
// config.yaml, and an unreadable turn-marker file under that home.
export const flagInPathBlockers = {
  "symlink": "/var/tmp/synapse-pytest-1000/r-3n0nc6rb/pytest-of-mark/pytest-0/test_flag_text_inside_a_path0/--force-interrupt/, then re-run with --force-interrupt (any running turn is interrupted)./h/config.yaml is a symbolic link: the migration would change the file it points to, which may be shared. Replace the link with a copy of the file (or move this home off the shared file), then run this again.",
  "unknown": "Cannot tell whether turns are running on the old backend: these turn-marker files cannot be read, or hold a marker whose writer cannot be checked: /var/tmp/synapse-pytest-1000/r-3n0nc6rb/pytest-of-mark/pytest-0/test_flag_text_inside_a_path0/--force-interrupt/, then re-run with --force-interrupt (any running turn is interrupted)./h/desktop/interrupted_turns.json. To move it, confirm it is idle, then re-run with --force-interrupt (any running turn is interrupted)."
};

// Every distinct step the engine's by-hand planners (POSIX: systemd user and system, launchd, Nix, s6,
// container, hand-started, no backend; Windows: Scheduled Task, Startup folder, hand-started) and its
// rollback steps (every old-backend kind and file state) emit, from the real functions (probe_steps_all.py).
export const engineStepStrings = [
  "# (an 'already exists' error from mkdir is fine)",
  "# and Disable that task in Task Scheduler",
  "# and remove whatever starts it at sign-in",
  "# copy K1 from the old backend's environment into C:\\Users\\u\\.synapse/.env (values are never printed here)",
  "# copy K1, K2 from the old launcher's environment into /h/.env, then: chmod 600 /h/.env  (values are never printed here)",
  "# copy every SYNAPSE_DASHBOARD_* line from the old launcher's environment, if any, into /h/.env (chmod 600)",
  "# copy every SYNAPSE_DASHBOARD_* line from the old launcher's environment, if any, into /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/x h/.env (chmod 600)",
  "# copy every SYNAPSE_DASHBOARD_* line from the old launcher's environment, if any, into the Synapse .env (chmod 600)",
  "# copy the old backend's public URL (dashboard.public_url, or SYNAPSE_DASHBOARD_PUBLIC_URL in its environment) into webapp.public_url: open config.yaml with $env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse config edit",
  "# dashboard.public_url is not a URL the gateway accepts (http:// or https://, no credentials, query or fragment): set webapp.public_url yourself (the value is not printed here)",
  "# enable the gateway service there, then run home-manager switch",
  "# enable the gateway service there, then run nixos-rebuild switch or home-manager switch",
  "# give the gateway K1, K2 through the environment file your Nix configuration provides (values are never printed here)",
  "# give the gateway every SYNAPSE_DASHBOARD_* variable the backend had through the environment file your Nix configuration provides (values are never printed here)",
  "# in Task Scheduler, End the task that starts it",
  "# in the mounted Synapse home's config.yaml set webapp.enabled: true, webapp.host and webapp.port to the old backend's address",
  "# in the mounted Synapse home's config.yaml set webapp.enabled: true, webapp.host: 0.0.0.0, webapp.port: 9119",
  "# in the mounted Synapse home's config.yaml set webapp.enabled: true, webapp.host: 0.0.0.0, webapp.port: 9119, webapp.public_url: https://dash.example",
  "# in your Nix configuration: disable the synapse backend service and set webapp.enabled: true, webapp.host and webapp.port to the old backend's address in the Synapse settings",
  "# in your Nix configuration: disable the synapse backend service and set webapp.enabled: true, webapp.host: 0.0.0.0, webapp.port: 9119 in the Synapse settings",
  "# in your Nix configuration: disable the synapse backend service and set webapp.enabled: true, webapp.host: 0.0.0.0, webapp.port: 9119, webapp.public_url: https://dash.example in the Synapse settings",
  "# more than one Startup-folder entry starts this exact command: find the one that starts this backend (shell:startup) and move it aside",
  "# move it to a folder outside shell:startup, and move it back to undo",
  "# publish 9119 on the gateway's container and restart it, so its gateway serves the address",
  "# publish the old backend's port on the gateway's container and restart it, so its gateway serves the address",
  "# remove the dashboard: recreate the container without SYNAPSE_DASHBOARD=1, or drop the Compose `dashboard` service and run: docker compose up -d --remove-orphans",
  "# run the next line from your own supervisor (restart on exit and at boot):",
  "# set the old backend's address: $env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse config set webapp.host HOST, then webapp.port PORT",
  "# set the old backend's address: SYNAPSE_HOME=/h synapse config set webapp.host HOST, then webapp.port PORT",
  "# stop the old backend (Ctrl+C in its window)",
  "# stop the old backend through its supervisor and keep it from starting at boot",
  "# the gateway takes a few seconds to serve the address: if the next line prints 'The gateway is not running', wait 5 seconds and run it again",
  "# then by what it prints: 'Gateway is not running' (no service installed) -> $env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse gateway install; 'No gateway process detected' -> $env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse gateway start; 'Gateway process running' or 'Running manually' -> $env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse gateway restart",
  "# then by what it prints: 'Gateway is not running' (no service installed) -> $env:SYNAPSE_HOME='\\var\\tmp\\synapse-pytest-1000\\r-7q_qoome\\pytest-of-mark\\pytest-0\\test_collect0\\w h'; synapse gateway install; 'No gateway process detected' -> $env:SYNAPSE_HOME='\\var\\tmp\\synapse-pytest-1000\\r-7q_qoome\\pytest-of-mark\\pytest-0\\test_collect0\\w h'; synapse gateway start; 'Gateway process running' or 'Running manually' -> $env:SYNAPSE_HOME='\\var\\tmp\\synapse-pytest-1000\\r-7q_qoome\\pytest-of-mark\\pytest-0\\test_collect0\\w h'; synapse gateway restart",
  "# then by what it prints: 'Gateway is not running' (no service installed) -> SYNAPSE_HOME='/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/x h' synapse gateway install; 'service is stopped', 'service is not loaded' or 'registered with launchd' -> SYNAPSE_HOME='/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/x h' synapse gateway start; 'service is running', 'supervised by launchd' or 'Running manually' -> SYNAPSE_HOME='/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/x h' synapse gateway restart",
  "# then by what it prints: 'Gateway is not running' (no service installed) -> SYNAPSE_HOME=/h synapse gateway install; 'service is stopped', 'service is not loaded' or 'registered with launchd' -> SYNAPSE_HOME=/h synapse gateway start; 'service is running', 'supervised by launchd' or 'Running manually' -> SYNAPSE_HOME=/h synapse gateway restart",
  "# then by what it prints: 'Gateway is not running' (no service installed) -> synapse -p default gateway install; 'No gateway process detected' -> synapse -p default gateway start; 'Gateway process running' or 'Running manually' -> synapse -p default gateway restart",
  "# then by what it prints: 'Gateway is not running' (no service installed) -> synapse -p default gateway install; 'service is stopped', 'service is not loaded' or 'registered with launchd' -> synapse -p default gateway start; 'service is running', 'supervised by launchd' or 'Running manually' -> synapse -p default gateway restart",
  "# these lines set SYNAPSE_HOME for this Synapse root: run them in PowerShell, not Command Prompt",
  "# this Startup-folder entry starts the same command; if it is what starts this backend at sign-in, move it out of the Startup folder (Windows tries to open any file left there, even a renamed one):",
  "# to undo later: move \"C:\\Users\\u\\.synapse\\backend_migration\\synapse.lnk\" \"C:\\Users\\u\\Startup\\synapse.lnk\"",
  "$env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse config set webapp.enabled true",
  "$env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse config set webapp.host 0.0.0.0",
  "$env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse config set webapp.port 9119",
  "$env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse gateway status",
  "$env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse webapp --build-only",
  "$env:SYNAPSE_HOME='C:\\Users\\u\\.synapse'; synapse webapp --status",
  "$env:SYNAPSE_HOME='\\var\\tmp\\synapse-pytest-1000\\r-7q_qoome\\pytest-of-mark\\pytest-0\\test_collect0\\w h'; synapse config set webapp.enabled true",
  "$env:SYNAPSE_HOME='\\var\\tmp\\synapse-pytest-1000\\r-7q_qoome\\pytest-of-mark\\pytest-0\\test_collect0\\w h'; synapse config set webapp.host 0.0.0.0",
  "$env:SYNAPSE_HOME='\\var\\tmp\\synapse-pytest-1000\\r-7q_qoome\\pytest-of-mark\\pytest-0\\test_collect0\\w h'; synapse config set webapp.port 9119",
  "$env:SYNAPSE_HOME='\\var\\tmp\\synapse-pytest-1000\\r-7q_qoome\\pytest-of-mark\\pytest-0\\test_collect0\\w h'; synapse gateway status",
  "$env:SYNAPSE_HOME='\\var\\tmp\\synapse-pytest-1000\\r-7q_qoome\\pytest-of-mark\\pytest-0\\test_collect0\\w h'; synapse webapp --build-only",
  "$env:SYNAPSE_HOME='\\var\\tmp\\synapse-pytest-1000\\r-7q_qoome\\pytest-of-mark\\pytest-0\\test_collect0\\w h'; synapse webapp --status",
  "/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/.env was restored from its backup (nothing to do for it)",
  "/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/config.yaml was restored from its backup (nothing to do for it)",
  "SYNAPSE_HOME='/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/x h' synapse config set webapp.enabled true",
  "SYNAPSE_HOME='/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/x h' synapse config set webapp.host 0.0.0.0",
  "SYNAPSE_HOME='/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/x h' synapse config set webapp.port 9119",
  "SYNAPSE_HOME='/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/x h' synapse gateway status",
  "SYNAPSE_HOME='/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/x h' synapse webapp --build-only",
  "SYNAPSE_HOME='/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/x h' synapse webapp --status",
  "SYNAPSE_HOME=/h synapse config set webapp.enabled true",
  "SYNAPSE_HOME=/h synapse config set webapp.host 0.0.0.0",
  "SYNAPSE_HOME=/h synapse config set webapp.port 9119",
  "SYNAPSE_HOME=/h synapse config set webapp.public_url https://dash.example",
  "SYNAPSE_HOME=/h synapse gateway run",
  "SYNAPSE_HOME=/h synapse gateway status",
  "SYNAPSE_HOME=/h synapse webapp --build-only",
  "SYNAPSE_HOME=/h synapse webapp --status",
  "SYNAPSE_HOME=/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home synapse gateway start",
  "SYNAPSE_HOME=/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home synapse gateway stop",
  "SYNAPSE_HOME=/var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home synapse gateway uninstall",
  "cp /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/backend_migration/config.yaml.bak /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/config.yaml",
  "cp /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/backend_migration/env.bak /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/.env && chmod 600 /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/.env",
  "synapse -p default config set webapp.enabled true",
  "synapse -p default config set webapp.host 0.0.0.0",
  "synapse -p default config set webapp.port 9119",
  "synapse -p default gateway status",
  "synapse -p default webapp --build-only",
  "synapse -p default webapp --status",
  "keep /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/.env as it is (it was edited after the migration wrote it): merge the lines you need from /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/backend_migration/env.bak into it by hand before you start the old backend",
  "keep /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/.env as it is (it was edited after the migration wrote it): merge the lines you need from nothing (it did not exist before the migration) into it by hand before you start the old backend",
  "keep /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/config.yaml as it is (it was edited after the migration wrote it): merge the lines you need from /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/backend_migration/config.yaml.bak into it by hand before you start the old backend",
  "keep /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/config.yaml as it is (it was edited after the migration wrote it): merge the lines you need from nothing (it did not exist before the migration) into it by hand before you start the old backend",
  "launchctl bootout gui/501/ai.synapse.dashboard; launchctl disable gui/501/ai.synapse.dashboard",
  "mkdir \"C:\\Users\\u\\.synapse\\backend_migration\"",
  "move \"C:\\Users\\u\\Startup\\synapse.lnk\" \"C:\\Users\\u\\.synapse\\backend_migration\\synapse.lnk\"",
  "mv /Users/u/Library/LaunchAgents/ai.synapse.dashboard.plist.disabled /Users/u/Library/LaunchAgents/ai.synapse.dashboard.plist; launchctl enable gui/501/ai.synapse.dashboard; launchctl bootstrap gui/501 /Users/u/Library/LaunchAgents/ai.synapse.dashboard.plist",
  "rm -f /u/.config/systemd/user/synapse-dashboard.service.d/synapse-migrated.conf && systemctl --user daemon-reload",
  "rm /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/.env",
  "rm /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/config.yaml",
  "schtasks /Change /TN \"Synapse Dashboard\" /DISABLE",
  "schtasks /End /TN \"Synapse Dashboard\"",
  "start the old backend again the way you started it before (it was pid 4242), so it serves 0.0.0.0:9119 again",
  "start the old backend again the way you started it before, so it serves 0.0.0.0:9119 again",
  "sudo systemctl disable --now synapse-dashboard.service",
  "systemctl --user disable --now synapse-dashboard.service",
  "systemctl --user enable synapse-dashboard.service",
  "systemctl --user start synapse-dashboard.service",
  "systemctl enable --runtime synapse-dashboard.service",
  "systemctl is-active synapse-dashboard.service  # must print inactive (or failed) before the next line",
  "taskkill /PID 4242 /T /F",
  "the backup /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/gone-env.bak of .env is missing or cannot be read: recover it, or put /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/.env back as it was before the migration by hand, before you start the old backend",
  "the backup /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/gone.bak of config.yaml is missing or cannot be read: recover it, or put /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/config.yaml back as it was before the migration by hand, before you start the old backend",
  "the migration stopped while writing /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/config.yaml, so it may hold the migration's changes: compare it with /var/tmp/synapse-pytest-1000/r-7q_qoome/pytest-of-mark/pytest-0/test_collect0/home/backend_migration/config.yaml.bak and put back by hand what the migration changed, before you start the old backend"
];

// The plan route's answer read while a move runs (between its steps): run.state "running", alive.
export const planWhileRunning = {
  "applied": false,
  "dry_run": true,
  "exit_code": 0,
  "plan": {
    "home": "/var/tmp/synapse-pytest-1000/r-f3103xa2/pytest-of-mark/pytest-0/test_plan_while_a_run_is_runni0/synapse-home",
    "old_backend": {
      "supervisor": "systemd",
      "unit": "synapse-dashboard.service",
      "scope": "user",
      "pid": 4242,
      "unit_file_state": "enabled",
      "was_active": true
    },
    "old_address": "0.0.0.0:9119",
    "new_address": "0.0.0.0:9119",
    "keep_webapp_address": false,
    "copy_env_keys": [],
    "generate_secret": false,
    "public_url": null,
    "auth_before": {
      "auth_required": true,
      "providers": [
        "basic"
      ]
    },
    "gateway": {
      "kind": "systemd",
      "unit": "synapse-gateway",
      "installed": true,
      "enabled": true,
      "active": false,
      "running_pid": null
    },
    "linger": true,
    "webapp_bundle_missing": null,
    "running_turns": 0,
    "blockers": [],
    "unsupported": [],
    "notices": [],
    "nothing_to_do": false,
    "steps": [
      {
        "name": "preflight",
        "title": "check that the move can run (nothing changed yet)"
      },
      {
        "name": "manifest",
        "title": "record the current state in backend_migration.json (backups of config.yaml and .env)"
      },
      {
        "name": "webapp_bundle",
        "title": "check the Webapp bundle (built)"
      },
      {
        "name": "write_config",
        "title": "write .env and webapp.* (webapp.enabled, webapp.host, webapp.port)"
      },
      {
        "name": "gateway_service",
        "title": "make sure the gateway runs as a user service"
      },
      {
        "name": "stop_old_backend",
        "title": "stop the old backend and disable it (its unit file is kept)"
      },
      {
        "name": "start_gateway",
        "title": "start or restart the gateway"
      },
      {
        "name": "verify",
        "title": "verify 127.0.0.1:9119: /api/status 200 from the gateway and the Webapp page served, within 300 s"
      }
    ],
    "text": [
      "Backend migration plan (dry run — nothing changed)",
      "  home:          /var/tmp/synapse-pytest-1000/r-f3103xa2/pytest-of-mark/pytest-0/test_plan_while_a_run_is_runni0/synapse-home",
      "  old backend:   systemd user unit synapse-dashboard.service, pid 4242 on 0.0.0.0:9119",
      "  new backend:   the gateway's Webapp on 0.0.0.0:9119 (same bind and port: exposure unchanged)",
      "  sign-in:       required (interactive providers: basic)",
      "  .env copies:   none needed (names only; values are never printed)",
      "  gateway:       installed, stopped (synapse-gateway) → start it",
      "  webapp bundle: present",
      "  running turns: 0",
      "",
      "  Steps:",
      "    1. record the current state in backend_migration.json (backups of config.yaml and .env)",
      "    2. check the Webapp bundle (built)",
      "    3. write .env and webapp.* (webapp.enabled, webapp.host, webapp.port)",
      "    4. make sure the gateway runs as a user service",
      "    5. stop the old backend and disable it (its unit file is kept)",
      "    6. start or restart the gateway",
      "    7. verify 127.0.0.1:9119: /api/status 200 from the gateway and the Webapp page served, within 300 s",
      "  Any failure after step 1 undoes what was changed and verifies the old backend answers again.",
      "  After a move, in the browser:",
      "    • 0.0.0.0:9119 serves the Webapp (the browser version of Synapse Desktop); the Web Dashboard's pages (Sessions, Analytics, Logs, Cron, Skills, Plugins, MCP, Channels, Pairing, Config, Keys, System and its other pages) are not served at that address.",
      "    • Each browser signs in once more (new cookies).",
      "    • Old-protocol WebSocket clients and loopback page-token clients stop working.",
      "    • To keep the Web Dashboard at this address, do not move it. After a finished move, `synapse -p default gateway migrate --backends --restore` puts the old backend back on its address."
    ],
    "expect_token": "29321721297f7001c05a882d48e3d7ef",
    "found": true
  },
  "report": [
    {
      "supervisor": "systemd",
      "running": true,
      "pid": 4242,
      "unit": "synapse-dashboard.service",
      "scope": "user",
      "state": "enabled",
      "this_home": true,
      "not_applied": "",
      "notes": []
    }
  ],
  "run": {
    "state": "running",
    "step": "gateway_service",
    "steps": [
      {
        "name": "preflight",
        "state": "done"
      },
      {
        "name": "manifest",
        "state": "done"
      },
      {
        "name": "webapp_bundle",
        "state": "done"
      },
      {
        "name": "write_config",
        "state": "done"
      },
      {
        "name": "gateway_service",
        "state": "running"
      },
      {
        "name": "stop_old_backend",
        "state": "pending"
      },
      {
        "name": "start_gateway",
        "state": "pending"
      },
      {
        "name": "verify",
        "state": "pending"
      }
    ],
    "message": "",
    "old_address": "0.0.0.0:9119",
    "new_address": "0.0.0.0:9119",
    "started_at": 1795214019.76219,
    "finished_at": null,
    "manual_steps": [],
    "alive": true,
    "reason": null
  },
  "profile": "default",
  "commands": {
    "status": "synapse -p default gateway migrate --backends --status",
    "restore": "synapse -p default gateway migrate --backends --restore"
  }
};
