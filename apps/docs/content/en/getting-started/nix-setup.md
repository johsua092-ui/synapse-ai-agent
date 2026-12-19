---
sidebar_position: 3
title: "Nix & NixOS Setup"
description: "Install and deploy Synapse Agent with Nix — from quick `nix run` to fully declarative NixOS module with container mode"
---

# Nix & NixOS Setup

:::warning[Tier 2 platform]
Nix and NixOS are [Tier 2 platforms](./platform-support.md#tier-2). The flake and NixOS module documented here are maintained on a best-effort basis only. Commits to `main` may break these packages at any point in time.

For a supported setup, use one of the standard [installation](./installation.md) paths - either Docker or an FHS environment.
:::

Synapse Agent ships a Nix flake, a NixOS module, and a Home Manager module.

| Level | Who it's for | What you get |
|-------|-------------|--------------|
| **`nix run` / `nix profile install`** | Any Nix user (macOS, Linux) | Pre-built binary with all deps — then use the standard CLI workflow |
| **Home Manager module** | An agent for one person, on any distribution or on macOS | Declarative configuration and a user service, without root |
| **NixOS module (native)** | NixOS server deployments | Declarative config, hardened systemd service, managed secrets |
| **NixOS module (container)** | Agents that need self-modification | Everything above, plus a persistent Ubuntu container where the agent can `apt`/`pip`/`npm install` |

:::info[What's different from the standard install]
The `curl | bash` installer manages Python, Node, and dependencies itself. The Nix flake replaces all of that — every Python dependency is a Nix derivation built by [uv2nix](https://github.com/pyproject-nix/uv2nix), and runtime tools (Node.js, git, ripgrep, ffmpeg) are wrapped into the binary's PATH. There is no runtime pip, no venv activation, no `npm install`.

**For non-NixOS users**, this only changes the install step. Everything after (`synapse setup`, `synapse gateway install`, config editing) works identically to the standard install.

**For NixOS module users**, the entire lifecycle is different: configuration lives in `configuration.nix`, secrets go through sops-nix/agenix, the service is a systemd unit, and CLI config commands are blocked. You manage synapse the same way you manage any other NixOS service.
:::

## Runtime pins

PM's tool lock is also a Nix build input. `nix/npm-pinned.nix` reads the npm
pin, and `nix/pm-packages.nix` exposes matching archives as `pm-NAME` derivations:

```bash
nix build .#pm-ripgrep
```

These outputs unpack the pinned archives. They are not the complete Synapse
wrapper or a guarantee that each archive runs without platform integration.
The application still uses the uv2nix environment and Nix wrapper.

`nix/pythonLock.nix` reads Python's major/minor from `pm/lock.json`.
The uv2nix environment, package overrides, plugin packages, and developer shell
use that interpreter family. If the pinned nixpkgs lacks that family, evaluation
stops instead of selecting a different Python.

Native Nix evaluation and builds remain CI gates. Update through Nix. Do not
repair a Nix store path with pip.

## Prerequisites

- **Nix with flakes enabled** — [Determinate Nix](https://install.determinate.systems) recommended (enables flakes by default)
- **API keys** for the services you want to use (at minimum: an OpenRouter or Anthropic key)

---

## Quick Start (Any Nix User)

No clone needed. Nix fetches, builds, and runs everything:

```bash
# Run the desktop app
nix run github:NousResearch/synapse-agent#desktop

# Or install persistently
nix profile install github:NousResearch/synapse-agent#desktop

# run the tui
nix run github:NousResearch/synapse-agent -- setup
nix run github:NousResearch/synapse-agent -- --tui

# or install it in your profile
nix profile install github:NousResearch/synapse-agent
synapse setup
synapse --tui
```

After `nix profile install`, `synapse`, `synapse-agent`, and `synapse-acp` are on your PATH. From here, the workflow is identical to the [standard installation](./installation.md) — `synapse setup` walks you through provider selection, `synapse gateway install` sets up a launchd (macOS) or systemd user service, and config lives in `~/.synapse/`.

:::warning[Messaging platforms (Discord, Telegram, Slack)]
The default package includes ALL libraries synapse-agent might need. if you want a smaller variant, check the other flake outputs. 

The `default` package adds ~700 MB to the closure. If you only need messaging platforms, `#messaging` adds just ~33 MB.

:::

<details>
<summary><strong>Running from a local clone</strong></summary>

```bash
git clone https://github.com/NousResearch/synapse-agent.git
cd synapse-agent
nix develop
synapse-checkout setup
```

</details>

---

## NixOS Module

The flake exports `nixosModules.default` — a full NixOS service module that declaratively manages user creation, directories, config generation, secrets, documents, and service lifecycle.

:::note
This module needs NixOS. Synapse is an agent for one person. If you want an agent for one person and not a system service, use the [Home Manager module](#home-manager-module). That module runs on NixOS and on each other system that Home Manager supports.
:::

### Add the Flake Input

```nix
# /etc/nixos/flake.nix (or your system flake)
{
  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    synapse-agent.url = "github:NousResearch/synapse-agent";
  };

  outputs = { nixpkgs, synapse-agent, ... }: {
    nixosConfigurations.your-host = nixpkgs.lib.nixosSystem {
      system = "x86_64-linux";
      modules = [
        synapse-agent.nixosModules.default
        ./configuration.nix
      ];
    };
  };
}
```

### Minimal Configuration

```nix
# configuration.nix
{ config, ... }: {
  services.synapse-agent = {
    enable = true;
    settings.model.default = "anthropic/claude-sonnet-4";
    environmentFiles = [ config.sops.secrets."synapse-env".path ];
    addToSystemPackages = true;
  };
}
```

That's it. `nixos-rebuild switch` creates the `synapse` user, generates `config.yaml`, wires up secrets, and starts the gateway — a long-running service that connects the agent to messaging platforms (Telegram, Discord, etc.) and listens for incoming messages.

:::warning[Secrets are required]
The `environmentFiles` line above assumes you have [sops-nix](https://github.com/Mic92/sops-nix) or [agenix](https://github.com/ryantm/agenix) configured. The file should contain at least one LLM provider key (e.g., `OPENROUTER_API_KEY=sk-or-...`). See [Secrets Management](#secrets-management) for full setup. If you don't have a secrets manager yet, you can use a plain file as a starting point — just ensure it's not world-readable:

```bash
echo "OPENROUTER_API_KEY=sk-or-your-key" | sudo install -m 0600 -o synapse /dev/stdin /var/lib/synapse/env
```

```nix
services.synapse-agent.environmentFiles = [ "/var/lib/synapse/env" ];
```
:::

:::tip[addToSystemPackages]
Setting `addToSystemPackages = true` does two things: puts the `synapse` CLI on your system PATH **and** sets `SYNAPSE_HOME` system-wide so the interactive CLI shares state (sessions, skills, cron) with the gateway service. Without it, running `synapse` in your shell creates a separate `~/.synapse/` directory.
:::

:::warning[Upgrading a shared NixOS configuration]
If `config.yaml` is readable only by a member of the service group other than the service user, the next rebuild can fail. The service account now merges `settings` on activation and needs read access. Before switching, stop writers and confirm that `$SYNAPSE_HOME/config.yaml` is a regular file, not a link, and belongs to the intended service group. If it is owner-only and you use `addToSystemPackages = true`, have the file owner run `chmod g+rw "$SYNAPSE_HOME/config.yaml"` on that file only.
:::

### Container-aware CLI

:::info
When `container.enable = true` and `addToSystemPackages = true`, **every** `synapse` command on the host automatically routes into the managed container. This means your interactive CLI session runs inside the same environment as the gateway service — with access to all container-installed packages and tools.

- The routing is transparent: `synapse chat`, `synapse sessions list`, `synapse --version`, etc. all exec into the container under the hood
- All CLI flags are forwarded as-is
- If the container isn't running, the CLI retries briefly (5s with a spinner for interactive use, 10s silently for scripts) then fails with a clear error — no silent fallback
- For developers working on the synapse codebase, set `SYNAPSE_DEV=1` in the shell that runs `synapse` (a `SYNAPSE_DEV` line in `$SYNAPSE_HOME/.env` is ignored for routing) to bypass container routing and run the local checkout directly
- The host CLI only routes through `docker` or `podman`, found on the `PATH` it was started with; a `.container-mode` file naming anything else stops the command with an error

The module also writes a root-owned copy of the routing file to `/etc/synapse/container-mode`, a regular `root:root` `0644` file outside anything the container mounts. Its `synapse_home=` line names the service's Synapse home (`<stateDir>/.synapse`). The copy in `$SYNAPSE_HOME/.container-mode` sits in the state directory, which the container can write. For a command whose Synapse home is that home, a profile under its `profiles/`, or a link to it (such as the `container.hostUsers` `~/.synapse`), the host CLI reads only the `/etc` copy: a home copy that is missing or edited does not change where commands go, and neither do `HOME` or `SYNAPSE_DATA_DIR_SUFFIX` lines in that home's `.env`, also when a launch `SYNAPSE_HOME` is spelled with `~` or `$HOME`. A link left at `<stateDir>/.synapse` itself does not bring the home it points to, or that home's profiles, into the `/etc` copy's scope. On the `/etc` route, the CLI forwards an explicit selection as `--profile <id>`. For a named profile selected through `SYNAPSE_HOME` or the active profile setting, it passes `-e SYNAPSE_HOME=/data/.synapse/profiles/<id>` to the container runtime. Profile IDs are validated against `PROFILE_ID_RE`; no host path is forwarded. Any other Synapse home is routed by its own `.container-mode` as before. `SYNAPSE_DEV=1` at launch still bypasses routing. If the `/etc` copy is a link, is not owned by root, is writable by anyone but root, or has no absolute `synapse_home=`, the CLI stops with an error and does not fall back to the home copy or run natively. Don't bind-mount `/etc/synapse` into the container through `container.extraVolumes`.

Set `container.hostUsers` to create a `~/.synapse` symlink to the service state directory, so the host CLI and the container share sessions, config, and memories:

```nix
services.synapse-agent = {
  container.enable = true;
  container.hostUsers = [ "your-username" ];
  addToSystemPackages = true;
};
```

Users listed in `hostUsers` are automatically added to the `synapse` group for file permission access.

**Podman users:** The NixOS service runs the container as root. Docker users get access via the `docker` group socket, but Podman's rootful containers require sudo. Grant passwordless sudo for your container runtime:

```nix
security.sudo.extraRules = [{
  users = [ "your-username" ];
  commands = [{
    command = "/run/current-system/sw/bin/podman";
    options = [ "NOPASSWD" ];
  }];
}];
```

The CLI auto-detects when sudo is needed and uses it transparently. Without this, you'll need to run `sudo synapse chat` manually.
:::

### Verify It Works

After `nixos-rebuild switch`, check that the service is running:

```bash
# Check service status
systemctl status synapse-agent

# Watch logs (Ctrl+C to stop)
journalctl -u synapse-agent -f

# If addToSystemPackages is true, test the CLI
synapse --version
synapse config       # shows the generated config
```

### Choosing a Deployment Mode

The module supports two modes, controlled by `container.enable`:

| | **Native** (default) | **Container** |
|---|---|---|
| How it runs | Hardened systemd service on the host | Persistent Ubuntu container with `/nix/store` bind-mounted |
| Security | `NoNewPrivileges`, `ProtectSystem=strict`, `PrivateTmp` | Container isolation, runs as unprivileged user inside |
| Agent can self-install packages | No — only tools on the Nix-provided PATH | Yes — `apt`, `pip`, `npm` installs persist across restarts |
| Config surface | Same | Same |
| When to choose | Standard deployments, maximum security, reproducibility | Agent needs runtime package installation, mutable environment, experimental tools |

To enable container mode, add one line:

```nix
{
  services.synapse-agent = {
    enable = true;
    container.enable = true;
    # ... rest of config is identical
  };
}
```

:::info
Container mode auto-enables `virtualisation.docker.enable` via `mkDefault`. If you use Podman instead, set `container.backend = "podman"` and `virtualisation.docker.enable = false`.
:::

:::note[Cron on a native install needs a lingering service user]
Scheduled cron jobs are launched in a transient `systemd-run --user --scope` so a gateway restart cannot kill a running job. That needs a systemd user manager for the service uid, which a system service only gets when the uid lingers. With `createUser = true` the module sets `users.users.<user>.linger = true` (nixpkgs ≥ 25.05), orders the gateway after `linger-users.service`, and waits briefly for `/run/user/<uid>/bus` before starting. If you declare the user yourself (`createUser = false`), set `linger = true` on it or run `sudo loginctl enable-linger <user>` once; otherwise cron degrades to unscoped workers (or fails closed under `cron.require_restart_safe_scope: true`).
:::

---

## Configuration

### Declarative Settings

The `settings` option accepts an arbitrary attrset that is rendered as `config.yaml`. It supports deep merging across multiple module definitions (via `lib.recursiveUpdate`), so you can split config across files:

```nix
# base.nix
services.synapse-agent.settings = {
  model.default = "anthropic/claude-sonnet-4";
  toolsets = [ "all" ];
  terminal = { backend = "local"; timeout = 180; };
};

# personality.nix
services.synapse-agent.settings = {
  display = { compact = false; personality = "kawaii"; };
  memory = { memory_enabled = true; user_profile_enabled = true; };
};
```

Both are deep-merged at evaluation time. Nix-declared keys always win over keys in an existing `config.yaml` on disk, but **user-added keys that Nix doesn't touch are preserved**. This means if the agent or a manual edit adds keys like `skills.disabled` or `streaming.enabled`, they survive `nixos-rebuild switch`.

:::note[Model naming]
`settings.model.default` uses the model identifier your provider expects. With [OpenRouter](https://openrouter.ai) (the default), these look like `"anthropic/claude-sonnet-4"` or `"google/gemini-3-flash"`. If you're using a provider directly (Anthropic, OpenAI), set `settings.model.base_url` to point at their API and use their native model IDs (e.g., `"claude-sonnet-4-20250514"`). When no `base_url` is set, Synapse defaults to OpenRouter.
:::

:::tip[Discovering available config keys]
Run `nix build .#configKeys && cat result` to see every leaf config key extracted from Python's `DEFAULT_CONFIG`. You can paste your existing `config.yaml` into the `settings` attrset — the structure maps 1:1.
:::

<details>
<summary><strong>Full example: all commonly customized settings</strong></summary>

```nix
{ config, ... }: {
  services.synapse-agent = {
    enable = true;
    container.enable = true;

    # ── Model ──────────────────────────────────────────────────────────
    settings = {
      model = {
        base_url = "https://openrouter.ai/api/v1";
        default = "anthropic/claude-opus-4.6";
      };
      toolsets = [ "all" ];
      max_turns = 100;
      terminal = { backend = "local"; cwd = "."; timeout = 180; };
      compression = {
        enabled = true;
        threshold = 0.85;
      };
      auxiliary.compression.model = "google/gemini-3-flash-preview";
      memory = { memory_enabled = true; user_profile_enabled = true; };
      display = { compact = false; personality = "kawaii"; };
      agent = { max_turns = 60; verbose = false; };
    };

    # ── Secrets ────────────────────────────────────────────────────────
    environmentFiles = [ config.sops.secrets."synapse-env".path ];

    # ── Documents ──────────────────────────────────────────────────────
    # USER.md is memory, so it goes to SYNAPSE_HOME. Workspace files use
    # `documents`, and that option needs an explicit `workingDirectory`.
    synapseHomeFiles = {
      "memories/USER.md" = ./documents/USER.md;
    };

    # ── MCP Servers ────────────────────────────────────────────────────
    mcpServers.filesystem = {
      command = "npx";
      args = [ "-y" "@modelcontextprotocol/server-filesystem" "/data/workspace" ];
    };

    # ── Container options ──────────────────────────────────────────────
    container = {
      image = "ubuntu:24.04";
      backend = "docker";
      hostUsers = [ "your-username" ];
      extraVolumes = [ "/home/user/projects:/projects:rw" ];
      extraOptions = [ "--gpus" "all" ];
    };

    # ── Service tuning ─────────────────────────────────────────────────
    addToSystemPackages = true;
    extraArgs = [ "--verbose" ];
    restart = "always";
    restartSec = 5;
  };
}
```

</details>

### Escape Hatch: Bring Your Own Config

If you'd rather manage `config.yaml` entirely outside Nix, use `configFile`:

```nix
services.synapse-agent.configFile = /etc/synapse/config.yaml;
```

This bypasses `settings` entirely — no merge, no generation. The file is copied as-is to `$SYNAPSE_HOME/config.yaml` on each activation.

### Customization Cheatsheet

Quick reference for the most common things Nix users want to customize:

| I want to... | Option | Example |
|---|---|---|
| Change the LLM model | `settings.model.default` | `"anthropic/claude-sonnet-4"` |
| Use a different provider endpoint | `settings.model.base_url` | `"https://openrouter.ai/api/v1"` |
| Add API keys | `environmentFiles` | `[ config.sops.secrets."synapse-env".path ]` |
| Give the agent an identity | `synapseHomeFiles."SOUL.md"` | `"You are a terse ops assistant."` |
| Add project context to the workspace | `documents."AGENTS.md"` | `./documents/AGENTS.md` |
| Run the backend for the desktop app or the dashboard | `backend.mode` | `"serve"` or `"dashboard"` |
| Add MCP tool servers | `mcpServers.<name>` | See [MCP Servers](#mcp-servers) |
| Add an optional extra the package does not ship | `extraDependencyGroups` | `[ "mistral" ]` |
| Mount host directories into container | `container.extraVolumes` | `[ "/data:/data:rw" ]` |
| Pass GPU access to container | `container.extraOptions` | `[ "--gpus" "all" ]` |
| Use Podman instead of Docker | `container.backend` | `"podman"` |
| Share state between host CLI and container | `container.hostUsers` | `[ "sidbin" ]` |
| Make extra tools available to the agent | `extraPackages` | `[ pkgs.pandoc pkgs.imagemagick ]` |
| Use a custom base image | `container.image` | `"ubuntu:24.04"` |
| Override the synapse package | `package` | `inputs.synapse-agent.packages.${system}.default.override { ... }` |
| Change state directory | `stateDir` | `"/opt/synapse"` |
| Set the agent's working directory | `workingDirectory` | `"/home/user/projects"` |

---

## Secrets Management

:::danger[Never put API keys in `settings` or `environment`]
Values in Nix expressions end up in `/nix/store`, which is world-readable. Always use `environmentFiles` with a secrets manager.
:::

Both `environment` (non-secret vars) and `environmentFiles` (secret files) are merged into `$SYNAPSE_HOME/.env` at activation time (`nixos-rebuild switch`). Synapse reads this file on every startup, so changes take effect with a `systemctl restart synapse-agent` — no container recreation needed.

### sops-nix

```nix
{
  sops = {
    defaultSopsFile = ./secrets/synapse.yaml;
    age.keyFile = "/home/user/.config/sops/age/keys.txt";
    secrets."synapse-env" = { format = "yaml"; };
  };

  services.synapse-agent.environmentFiles = [
    config.sops.secrets."synapse-env".path
  ];
}
```

The secrets file contains key-value pairs:

```yaml
# secrets/synapse.yaml (encrypted with sops)
synapse-env: |
    OPENROUTER_API_KEY=sk-or-...
    TELEGRAM_BOT_TOKEN=123456:ABC...
    ANTHROPIC_API_KEY=sk-ant-...
```

### agenix

```nix
{
  age.secrets.synapse-env.file = ./secrets/synapse-env.age;

  services.synapse-agent.environmentFiles = [
    config.age.secrets.synapse-env.path
  ];
}
```

### OAuth / Auth Seeding

For platforms requiring OAuth (e.g., Discord), use `authFile` to seed credentials on first deploy:

```nix
{
  services.synapse-agent = {
    authFile = config.sops.secrets."synapse/auth.json".path;
    # authFileForceOverwrite = true;  # overwrite on every activation
  };
}
```

The file is only copied if `auth.json` doesn't already exist (unless `authFileForceOverwrite = true`). Runtime OAuth token refreshes are written to the state directory and preserved across rebuilds.

---

## Documents

Synapse reads files from two directories. Thus there are two options. Use the option for the directory that the file must go into.

On NixOS, set `stateDir` and `workingDirectory` to absolute paths without `.` or `..` segments. Repeated and trailing slashes are allowed. For example, use `/var/lib/synapse/workspace` rather than `/var/lib/./synapse/workspace`.

`documents` installs into the **working directory** of the agent, which is `workingDirectory`. The agent reads its project context from that workspace:

```nix
{
  services.synapse-agent = {
    # documents needs this option. Read the note below.
    workingDirectory = "/var/lib/synapse/workspace";
    documents = {
      "AGENTS.md" = ./documents/AGENTS.md;   # path reference, copied from Nix store
      "notes/oncall.md" = "Page #infra before restarting anything.";
    };
  };
}
```

:::warning[documents needs an explicit workingDirectory]
The module refuses `documents` until you set `workingDirectory`. The default of
that option is different on each module. It is your home directory on Home
Manager, and `${stateDir}/workspace` on NixOS. Thus an unset default puts the
files in a directory that you did not select. A directory with the same path as
the default is a correct selection, and it satisfies the rule.
:::

`synapseHomeFiles` installs into **`SYNAPSE_HOME`**. Synapse reads the identity file and the memory files of the agent from that directory. `SOUL.md` and `memories/` work only from there. A `SOUL.md` in `documents` makes a workspace file. Synapse does not load that file as the identity:

```nix
{
  services.synapse-agent.synapseHomeFiles = {
    "SOUL.md" = "You are a helpful AI assistant.";
    "memories/USER.md" = ./documents/USER.md;
  };
}
```

Each value is a string or a path. A key in either option can contain subdirectories, and the module makes the parent directories. Each activation installs the files again.

`synapseHomeFiles` needs no `workingDirectory`, because the module owns the `SYNAPSE_HOME` directory. Most users want `synapseHomeFiles`.

:::warning[NixOS upgrades with nested paths]
Older versions may have created directories such as `notes/` for `documents."notes/oncall.md"` as root.
Before switching, check nested paths under both `workingDirectory` and `SYNAPSE_HOME`.
If the service user cannot write to a parent directory, activation can fail and leave the old file in place.

Stop writers and back up the affected directories. As the configured service user, move each affected
real directory aside, recreate it and copy its contents back without preserving root ownership.
Rebuild and verify the updated documents before removing the backups.
:::

---

## MCP Servers

The `mcpServers` option declaratively configures [MCP (Model Context Protocol)](https://modelcontextprotocol.io) servers. Each server uses either **stdio** (local command) or **HTTP** (remote URL) transport.

### Stdio Transport (Local Servers)

```nix
{
  services.synapse-agent.mcpServers = {
    filesystem = {
      command = "npx";
      args = [ "-y" "@modelcontextprotocol/server-filesystem" "/data/workspace" ];
    };
    github = {
      command = "npx";
      args = [ "-y" "@modelcontextprotocol/server-github" ];
      env.GITHUB_PERSONAL_ACCESS_TOKEN = "\${GITHUB_TOKEN}"; # resolved from .env
    };
  };
}
```

:::tip
Environment variables in `env` values are resolved from `$SYNAPSE_HOME/.env` at runtime. Use `environmentFiles` to inject secrets — never put tokens directly in Nix config.
:::

### HTTP Transport (Remote Servers)

```nix
{
  services.synapse-agent.mcpServers.remote-api = {
    url = "https://mcp.example.com/v1/mcp";
    headers.Authorization = "Bearer \${MCP_REMOTE_API_KEY}";
    timeout = 180;
  };
}
```

### HTTP Transport with OAuth

Set `auth = "oauth"` for servers using OAuth 2.1. Synapse implements the full PKCE flow — metadata discovery, dynamic client registration, token exchange, and automatic refresh.

```nix
{
  services.synapse-agent.mcpServers.my-oauth-server = {
    url = "https://mcp.example.com/mcp";
    auth = "oauth";
  };
}
```

OAuth state persists across restarts and Nix rebuilds as long as the Synapse home directory is preserved. OAuth JSON state is stored in the active profile's `$SYNAPSE_HOME/mcp-tokens/` directory (`~/.synapse/mcp-tokens/` for the default profile): `<server>.json` stores tokens, `<server>.client.json` stores client registration, and `<server>.meta.json` stores discovered authorization-server metadata, including the token endpoint. Here `<server>` is the sanitized server name used for filenames. Files are created as needed; internal lock, marker, or backup files may also be present.

<details>
<summary><strong>Initial OAuth authorization on headless servers</strong></summary>

The first OAuth authorization requires a browser-based consent flow. In a headless deployment, Synapse prints the authorization URL to stdout/logs instead of opening a browser.

**Option A: Interactive bootstrap** — run the flow once via `docker exec` (container) or `sudo -u synapse` (native):

```bash
# Container mode
docker exec -it synapse-agent \
  synapse mcp add my-oauth-server --url https://mcp.example.com/mcp --auth oauth
docker exec -it synapse-agent synapse mcp login my-oauth-server

# Native mode
sudo -u synapse SYNAPSE_HOME=/var/lib/synapse/.synapse \
  synapse mcp add my-oauth-server --url https://mcp.example.com/mcp --auth oauth
sudo -u synapse SYNAPSE_HOME=/var/lib/synapse/.synapse \
  synapse mcp login my-oauth-server
```

The container uses `--network=host`, so the OAuth callback listener on `127.0.0.1` is reachable from the host browser.

**Option B: Pre-seed OAuth state.** Complete authorization on a workstation, then stop Synapse processes using that server before copying the existing JSON state files. The Bash example uses the workstation's `SYNAPSE_HOME`, or the default profile when it is unset; the destination directory must already exist and be writable by your SSH account:

```bash
synapse mcp add my-oauth-server --url https://mcp.example.com/mcp --auth oauth
synapse mcp login my-oauth-server
state_files=()
for file in "${SYNAPSE_HOME:-$HOME/.synapse}/mcp-tokens"/my-oauth-server{,.client,.meta,.client-binding}.json; do
  if [ -f "$file" ]; then
    state_files+=("$file")
  fi
done
scp "${state_files[@]}" server:/var/lib/synapse/.synapse/mcp-tokens/
# Ensure: chown synapse:synapse, chmod 0600
```

</details>

### Sampling (Server-Initiated LLM Requests)

Some MCP servers can request LLM completions from the agent:

```nix
{
  services.synapse-agent.mcpServers.analysis = {
    command = "npx";
    args = [ "-y" "analysis-server" ];
    sampling = {
      enabled = true;
      model = "google/gemini-3-flash";
      max_tokens_cap = 4096;
      timeout = 30;
      max_rpm = 10;
    };
  };
}
```

---

## Managed Mode

When synapse runs via the NixOS module, the following CLI commands are **blocked** with a descriptive error pointing you to `configuration.nix`:

| Blocked command | Why |
|---|---|
| `synapse setup` | Config is declarative — edit `settings` in your Nix config |
| `synapse config edit` | Config is generated from `settings` |
| `synapse config set <key> <value>` | Config is generated from `settings` |
| `synapse gateway install` | The systemd service is managed by NixOS |
| `synapse gateway uninstall` | The systemd service is managed by NixOS |

This prevents drift between what Nix declares and what's on disk. Detection uses two signals:

1. **The `SYNAPSE_MANAGED` environment variable.** The service sets it, and the gateway process reads it.
2. **The `.managed` marker file** in `SYNAPSE_HOME`. The activation script writes it, and an interactive shell reads it. Thus the CLI also blocks a command such as `docker exec -it synapse-agent synapse config set ...`.

Both signals hold the name of the system that manages the install. Thus the refusal names the correct rebuild command. The NixOS module gives `sudo nixos-rebuild switch`. The Home Manager module gives `home-manager switch`.

---

## Home Manager Module

The flake also exports `homeManagerModules.default`. Synapse is an agent for one person. The credentials, the memory, the sessions and the cron jobs all belong to that person. Thus a user service is the correct shape on a personal machine. It runs on each distribution that Home Manager supports, and not only on NixOS.

The option set is the same set that the NixOS module uses. It is `services.synapse-agent`, with the same `settings`, `environmentFiles`, `documents`, `mcpServers`, `extraPlugins` and `backend` options. Each example above works here without a change. Only the necessary parts are different:

| | NixOS module | Home Manager module |
|---|---|---|
| Runs as | a system user that you declare, with `user`, `group` and `createUser` | you |
| State directory | `stateDir` and `/.synapse` | `synapseHome`, set directly. The default is `~/.synapse`. |
| Service | `systemd.services` | `systemd.user.services` on Linux, `launchd.agents` on macOS |
| CLI on the PATH | `addToSystemPackages`, which exports `SYNAPSE_HOME` for the full system | `programs.synapse-agent.enable`, which exports it for your session only |
| Desktop application | not supported, because a system service cannot own a user session | `programs.synapse-agent.desktop.enable` |
| Container mode | supported | not supported, because it needs root and the Docker socket |

### Add the Flake Input

```nix
{
  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    home-manager.url = "github:nix-community/home-manager";
    home-manager.inputs.nixpkgs.follows = "nixpkgs";
    synapse-agent.url = "github:NousResearch/synapse-agent";
  };
}
```

Then import the module into your Home Manager configuration. The configuration can be standalone. It can also be under `home-manager.users.<name>` in a NixOS or nix-darwin configuration:

```nix
{
  imports = [ synapse-agent.homeManagerModules.default ];

  services.synapse-agent = {
    enable = true;
    gateway.enable = true;
    settings.model.default = "anthropic/claude-sonnet-4";
    environmentFiles = [ config.sops.secrets."synapse-env".path ];
  };
}
```

`home-manager switch` makes `~/.synapse`, writes `config.yaml`, builds `.env` and starts the gateway as a user service.

:::warning[Enable linger, or the service stops at logout]
CAUTION: Enable linger for your account. Without linger, systemd stops the user manager when your last session ends, and the gateway stops with it. Home Manager cannot set linger, because linger is a property of the account:

```nix
# NixOS
users.users.your-username.linger = true;
```

```bash
# anywhere else (non-Nix installs using `synapse gateway install` try non-root `loginctl enable-linger` automatically first; Home Manager requires enabling it yourself — use `sudo` if non-root is denied)
loginctl enable-linger your-username   # or: sudo loginctl enable-linger your-username
```

macOS has no equivalent option. A `launchd` agent with `RunAtLoad` starts at login and continues to run.
:::

### Running the Desktop / Dashboard Backend *(legacy)* [#running-the-desktop--dashboard-backend]

:::note[Prefer the gateway Webapp]
New deployments should enable the gateway's built-in **Webapp** on port `9120` ([Running the Webapp](#running-the-webapp) below) instead of `backend.mode`. Standalone `backend.mode` (`serve` / `dashboard` on port `9119`) is legacy and kept here for existing Nix configs migrating via [Moving the Backend to the Gateway](#moving-the-backend-to-the-gateway).
:::

`gateway.enable` runs the messaging gateway for Telegram, Discord, Slack and the other platforms. The legacy `backend.mode` option runs a separate standalone process alongside the gateway:

```nix
{
  services.synapse-agent = {
    enable = true;
    gateway.enable = true;      # messaging platforms
    backend.mode = "dashboard"; # + the browser dashboard on 127.0.0.1:9119
    backend.port = 9119;
  };
}
```

`serve` runs without a user interface. It gives the `/api/ws` and `/api/pty` sockets that Synapse Desktop connects to, and it does not build the web application. `dashboard` gives all of that, and also serves the browser admin panel. Both processes use one `SYNAPSE_HOME` with the gateway. Thus the sessions, the skills, the memory and the cron jobs are the same for all of them. `backend.mode` works in the same way on the NixOS module, but not in container mode.

:::warning[Binding to an address other than loopback]
The default address is `127.0.0.1`. Each other address starts the authentication gate of the dashboard. The server also refuses each request with a `Host` header that is different from the address that the server bound to. This is a defence against DNS rebinding. Bind to the name or the address that your client uses.
:::

### Running the Webapp

The package ships the [Webapp](../user-guide/desktop.md#use-the-desktop-workspace-from-a-browser) (Synapse Desktop in a browser) prebuilt, so nothing is built at run time; the store is read-only. The gateway serves it when its settings turn it on (see [Configuration → Webapp](../user-guide/configuration.mdx#webapp)):

```nix
{
  services.synapse-agent = {
    enable = true;
    gateway.enable = true;
    settings.webapp = {
      enabled = true;
      host = "127.0.0.1";
      port = 9120;
    };
  };
}
```

Open it with `synapse webapp`. A non-loopback `host` or a `public_url` needs one of the [Webapp sign-in providers](../user-guide/features/webapp-auth.md). `nix build .#webapp` builds the bundle on its own. The wrapper points `SYNAPSE_WEBAPP_DIST` at it, so `synapse webapp --force-build` has nothing to rebuild and says so.

### Moving the Backend to the Gateway [#moving-the-backend-to-the-gateway]

The `synapse-backend` unit (or launchd agent) that `backend.mode` runs is a second copy of Synapse beside the gateway: chats started in it run in its own process. The gateway's Webapp can serve the backend's address instead, so every chat runs in the gateway. `synapse gateway migrate --backends --apply` does not do this on Nix: the unit is generated by Nix and the configuration is declarative (`synapse config set` is [blocked](#managed-mode)), so it exits 6 and changes nothing; an exit 3 means something blocks the move, and it prints no steps until you fix what it names. Make the change in your Nix configuration instead. Turn the backend off and give its address to the Webapp:

```nix
{
  services.synapse-agent = {
    enable = true;
    backend.mode = "none";      # was "serve" or "dashboard"; removes the synapse-backend unit
    settings.webapp = {
      enabled = true;
      host = "127.0.0.1";       # the old backend.host
      port = 9119;              # the old backend.port
      # public_url = "https://dashboard.example.com";  # only when the backend had one (below)
    };
  };
}
```

On Home Manager, keep `gateway.enable = true` (the NixOS module always runs the gateway). Then rebuild, and restart the gateway: a changed `config.yaml` alone does not restart it, and it reads `webapp` when it starts.

```bash
# NixOS
sudo nixos-rebuild switch
sudo systemctl restart synapse-agent

# Home Manager on Linux
home-manager switch
systemctl --user restart synapse-agent

# Home Manager on macOS
home-manager switch
launchctl kickstart -k gui/$(id -u)/org.nix-community.home.synapse-agent
```

Check it with `synapse webapp --status` (a gateway that has just restarted takes a few seconds to serve the address: if it prints "The gateway is not running", wait 5 seconds and run it again) and `synapse gateway migrate --backends` (no backend left), then open the old address in a browser (the public `https://` one when there is one) and sign in.

- **A public address.** A backend reached through a proxy or tunnel at its own `https://` hostname has that address in `SYNAPSE_DASHBOARD_PUBLIC_URL` or `settings.dashboard.public_url`. The Webapp reads neither: it builds its sign-in callback on `webapp.public_url`. When `settings.webapp.public_url` is unset, set it to the address the backend actually used, the first of these that is an `http://` or `https://` URL (a blank or malformed value is skipped): `SYNAPSE_DASHBOARD_PUBLIC_URL` (from `environment` or `environmentFiles`, which the module writes into the Synapse home's `.env`), then `settings.dashboard.public_url`. `settings.dashboard.trusted_proxies` already applies to the Webapp.

- **Sign-in.** Keep the sign-in the backend used, in `environmentFiles` (`SYNAPSE_DASHBOARD_BASIC_AUTH_*`, `SYNAPSE_DASHBOARD_OAUTH_CLIENT_ID`, `SYNAPSE_DASHBOARD_OIDC_*`) or in `settings.dashboard`: the Webapp signs in with the same providers, and a non-loopback `host` needs one.
- **The address.** `settings.webapp.host` takes `127.0.0.1`, `::1`, `localhost`, `0.0.0.0`, `::` or one IP address of this machine, not a hostname. A backend bound to a name (such as a Tailscale MagicDNS name) moves to that name's IP address. `settings.webapp` has no counterpart to `backend.waitFor` or `backend.interfaceName`: the gateway service waits up to 20 seconds for the address to be assigned to an interface, then keeps running without the Webapp until it restarts.
- **Desktop.** With `backend.mode = "none"`, the `programs.synapse-agent.desktop` wrapper no longer points the app at the backend (`SYNAPSE_DESKTOP_REMOTE_URL`), and `backend.sessionTokenFile` has no effect. The app attaches to the gateway on this machine instead.

See [What clients notice after the move](../user-guide/features/web-dashboard.md#after-the-move).

### Verify It Works

```bash
# Linux
systemctl --user status synapse-agent
journalctl --user -u synapse-agent -f

# macOS
launchctl list | grep synapse
tail -f ~/Library/Logs/synapse-agent.log

synapse --version
synapse config     # shows the configuration that Nix wrote
```

---

## Container Architecture

:::info
This section is only relevant if you're using `container.enable = true`. Skip it for native mode deployments.
:::

When container mode is enabled, synapse runs inside a persistent Ubuntu container with the Nix-built binary bind-mounted read-only from the host:

```
Host                                    Container
────                                    ─────────
/nix/store/...-synapse-agent-0.1.0  ──►  /nix/store/... (ro)
~/.synapse -> /var/lib/synapse/.synapse       (symlink bridge, per hostUsers)
/var/lib/synapse/                    ──►  /data/          (rw)
  ├── current-package -> /nix/store/...    (symlink, updated each rebuild)
  ├── .gc-root -> /nix/store/...           (prevents nix-collect-garbage)
  ├── .container-identity                  (sha256 hash, triggers recreation)
  ├── .synapse/                             (SYNAPSE_HOME)
  │   ├── .env                             (merged from environment + environmentFiles)
  │   ├── config.yaml                      (Nix-generated, deep-merged by activation)
  │   ├── .managed                         (marker file)
  │   ├── .container-mode                  (routing metadata: backend, exec_user, etc.)
  │   ├── state.db, sessions/, memories/   (runtime state)
  │   └── mcp-tokens/                      (OAuth tokens for MCP servers)
  ├── home/                                ──►  /home/synapse    (rw)
  └── workspace/                           (agent working directory)
      ├── AGENTS.md                        (from the documents option)
      └── (agent-created files)

Container writable layer (apt/pip/npm):   /usr, /usr/local, /tmp
```

The Nix-built binary works inside the Ubuntu container because `/nix/store` is bind-mounted — it brings its own interpreter and all dependencies, so there's no reliance on the container's system libraries. The container entrypoint resolves through a `current-package` symlink: `/data/current-package/bin/synapse gateway run --replace`. On `nixos-rebuild switch`, only the symlink is updated — the container keeps running.

### What Persists Across What

| Event | Container recreated? | `/data` (state) | `/home/synapse` | Writable layer (`apt`/`pip`/`npm`) |
|---|---|---|---|---|
| `systemctl restart synapse-agent` | No | Persists | Persists | Persists |
| `nixos-rebuild switch` (code change) | No (symlink updated) | Persists | Persists | Persists |
| Host reboot | No | Persists | Persists | Persists |
| `nix-collect-garbage` | No (GC root) | Persists | Persists | Persists |
| Image change (`container.image`) | **Yes** | Persists | Persists | **Lost** |
| Volume/options change | **Yes** | Persists | Persists | **Lost** |
| `environment`/`environmentFiles` change | No | Persists | Persists | Persists |

The container is only recreated when its **identity hash** changes. The hash covers: schema version, image, `extraVolumes`, `extraOptions`, and the entrypoint script. Changes to environment variables, settings, documents, or the synapse package itself do **not** trigger recreation.

:::warning[Writable layer loss]
When the identity hash changes (image upgrade, new volumes, new container options), the container is destroyed and recreated from a fresh pull of `container.image`. Any `apt install`, `pip install`, or `npm install` packages in the writable layer are lost. State in `/data` and `/home/synapse` is preserved (these are bind mounts).

If the agent relies on specific packages, consider baking them into a custom image (`container.image = "my-registry/synapse-base:latest"`) or scripting their installation in the agent's SOUL.md.
:::

### GC Root Protection

The `preStart` script creates a GC root at `${stateDir}/.gc-root` pointing to the current synapse package. This prevents `nix-collect-garbage` from removing the running binary. If the GC root somehow breaks, restarting the service recreates it.

---

## Plugins

The NixOS module supports declarative plugin installation — no imperative `synapse plugins install` needed.

### Directory Plugins (`extraPlugins`)

For plugins that are just a source tree with `plugin.yaml` + `__init__.py` (e.g., [synapse-lcm](https://github.com/stephenschoettler/synapse-lcm)):

```nix
services.synapse-agent.extraPlugins = [
  (pkgs.fetchFromGitHub {
    owner = "stephenschoettler";
    repo = "synapse-lcm";
    rev = "v0.7.0";
    hash = "sha256-...";
  })
];
```

Plugins are symlinked into `$SYNAPSE_HOME/plugins/` at activation time. Synapse discovers them via its normal directory scan. Removing a plugin from the list and running `nixos-rebuild switch` removes the symlink.

### Entry-Point Plugins (`extraPythonPackages`)

For pip-packaged plugins that register via `[project.entry-points."synapse_agent.plugins"]` (e.g., [rtk-synapse](https://github.com/ogallotti/rtk-synapse)):

```nix
services.synapse-agent.extraPythonPackages = [
  (config.services.synapse-agent.package.python.pkgs.buildPythonPackage {
    pname = "rtk-synapse";
    version = "1.0.0";
    src = pkgs.fetchFromGitHub {
      owner = "ogallotti";
      repo = "rtk-synapse";
      rev = "v1.0.0";
      hash = "sha256-...";
    };
    format = "pyproject";
    build-system = [ config.services.synapse-agent.package.python.pkgs.setuptools ];
  })
];
```

The package and its Python dependencies join the sealed venv, so Synapse imports them however it is started, and `synapse plugins enable` admits a plugin that needs them. `importlib.metadata` discovers the entry point at session start. A package that ships a distribution the venv already has fails the build: remove it from `extraPythonPackages`.

### Optional Dependency Groups (`extraDependencyGroups`)

For optional extras declared in synapse-agent's `pyproject.toml`, use `extraDependencyGroups` to include them in the sealed venv at build time. This is required for any extra the selected package does not already ship — on Nix, runtime installation into the read-only store is not possible.

```nix
# Add the Mistral SDK on top of what the package ships
services.synapse-agent.extraDependencyGroups = [ "mistral" ];
```

`extraDependencyGroups` and `extraPythonPackages` **add to** the groups the selected package ships; they never replace them. The `default` package already ships `messaging`, `voice`, `exa` and the other groups in the table below, so naming one of those changes nothing. The same holds for `pkgs.synapse-agent.override { extraDependencyGroups = [ ... ]; }`. For a smaller build, start from a smaller package: `package = inputs.synapse-agent.packages.${system}.minimal;` (or `#messaging`), or `.override { defaultDependencyGroups = [ ]; }` to drop the shipped groups and list only the ones you want.

These groups join the core dependency resolution at build time. Conflicting
requirements can still fail that resolution. The table lists common groups;
`pyproject.toml` is authoritative for the complete list and platform markers.

| Group | What it enables |
|-------|-----------------|
| `messaging` | Discord, Telegram, Slack |
| `matrix` | Matrix/Element (mautrix with encryption; Linux only) |
| `feishu` | Feishu/Lark |
| `voice` | Local speech-to-text (faster-whisper) |
| `edge-tts` | Edge TTS provider |
| `tts-premium` | ElevenLabs TTS |
| `anthropic` | Native Anthropic SDK (not needed via OpenRouter) |
| `bedrock` | AWS Bedrock (boto3) |
| `azure-identity` | Azure Entra ID auth |
| `modal` | Modal terminal backend |
| `daytona` | Daytona terminal backend |
| `exa` | Exa web search |
| `firecrawl` | Firecrawl web search |
| `fal` | FAL image generation |

Memory providers that live in the [plugin catalog](../user-guide/features/plugins.md) rather than in the Synapse tree (e.g. Hindsight) are not extras. Install them like any catalog plugin with `synapse plugins install hindsight`, or declaratively via [`extraPlugins`](#directory-plugins-extraplugins) pointing at the plugin's source tree.

The same goes for Google Meet: the `google-meet` extra no longer exists, so drop it from `extraDependencyGroups`. Meet support is the [`google-meet`](https://github.com/NousResearch/synapse-official-plugins/tree/main/google-meet) catalog plugin, which brings its own Python dependencies (Playwright, `websockets`). On Nix the plugin source alone does not bring them: add the plugin through [`extraPlugins`](#directory-plugins-extraplugins) and Playwright through `extraPythonPackages` (`websockets` already ships with Synapse), e.g. `extraPythonPackages = with config.services.synapse-agent.package.python.pkgs; [ playwright ];`.

Or use the pre-built `#messaging` or `#full` flake packages instead of per-extra configuration (see [Quick Start](#quick-start-any-nix-user)).

**When to use which:**

| Need | Option |
|------|--------|
| Enable a pyproject.toml optional extra | `extraDependencyGroups` |
| Add an external Python plugin not in pyproject.toml | `extraPythonPackages` |
| Add a system binary (pandoc, jq, etc.) | `extraPackages` |
| Add a directory-based plugin source tree | `extraPlugins` |

### Combining Both

A directory plugin with third-party Python dependencies needs both options:

```nix
services.synapse-agent = {
  extraPlugins = [ my-plugin-src ];          # plugin source
  extraPythonPackages = [ config.services.synapse-agent.package.python.pkgs.redis ];  # its Python dep
  extraPackages = [ pkgs.redis ];            # system binary it needs
};
```

### Using the Overlay

External flakes can override the package directly:

```nix
{
  inputs.synapse-agent.url = "github:NousResearch/synapse-agent";
  outputs = { synapse-agent, nixpkgs, ... }: {
    nixpkgs.overlays = [ synapse-agent.overlays.default ];
    # Then:
    #   pkgs.synapse-agent.override { extraPythonPackages = [...]; }
    #   pkgs.synapse-agent.override { extraDependencyGroups = [ "mistral" ]; }
    # Both add to the groups the default package ships. To drop those:
    #   pkgs.synapse-agent.override { defaultDependencyGroups = [ ]; }
  };
}
```

### Plugin Configuration

Plugins still need to be enabled in `config.yaml`. Add them via the declarative settings:

```nix
services.synapse-agent.settings.plugins.enabled = [
  "synapse-lcm"
  "rtk-rewrite"
];
```

:::note
A build-time collision check prevents plugin packages from shadowing core synapse dependencies. If a plugin provides a package already in the sealed venv, `nixos-rebuild` fails with a clear error.
:::

---

## Development

### Dev Shell

The flake provides an editable Python venv with the `dev` dependency group, running
on the interpreter `pm/lock.json` pins. `SYNAPSE_PYTHON` and `VIRTUAL_ENV` point at it,
and it needs no `PYTHONPATH`. It does not install
Python dependencies into a repository-local `.venv`. The shell also provides
Node.js and runtime tools. Its pnpm hook refreshes JS workspaces when their inputs change.

The shell does not change which `synapse` runs. `synapse` stays your installed Synapse, so you
can keep using it while you work on the checkout. `synapse-checkout` runs this checkout's code
and takes the same arguments. Give it a separate `SYNAPSE_HOME` when a change touches stored
state, because both commands read the same one by default.

```bash
cd synapse-agent
nix develop
"$SYNAPSE_PYTHON" -c "import sys; print(sys.executable); print(sys.version)"
synapse-checkout --version
SYNAPSE_HOME="$PWD/.scratch/home" synapse-checkout chat
```

### direnv (Recommended)

The included `.envrc` activates the dev shell automatically:

```bash
cd synapse-agent
direnv allow    # one-time
# Nix reuses its built Python environment; the pnpm hook checks JS inputs.
```

### Updating the pnpm Lockfile

The flake builds every JavaScript surface from one fixed-output pnpm store whose
hash is in `nix/pnpm-deps-hash`. A `pnpm-lock.yaml` change that adds, removes or
re-resolves a package changes that hash, and every frontend build fails with a
hash mismatch until it is updated. `synapse pm update --pnpm`, a plain
`pnpm install` and the `nix develop` shell hook rewrite the lockfile but not the
hash. From the checkout, run:

```bash
nix run .#update-pnpm-lockfile
```

It brings `pnpm-lock.yaml` up to date with the manifests, rebuilds `.#pnpm-deps`
to take the new hash, writes `nix/pnpm-deps-hash`, and builds `.#tui`, `.#web`,
`.#webapp` and `.#desktop`. Without Nix, copy the hash the `nix` CI workflow's
`pnpm-deps-hash` job prints.

### Flake Checks

The flake includes build-time verification that runs in CI and locally:

```bash
# Run all checks
nix flake check

# Individual checks
nix build .#checks.x86_64-linux.package-contents   # binaries exist + version
nix build .#checks.x86_64-linux.entry-points-sync  # pyproject.toml ↔ Nix package sync
nix build .#checks.x86_64-linux.cli-commands        # gateway/config subcommands
nix build .#checks.x86_64-linux.managed-guard       # SYNAPSE_MANAGED blocks mutation
nix build .#checks.x86_64-linux.bundled-skills      # skills present in package
nix build .#checks.x86_64-linux.config-roundtrip    # merge script preserves user keys
```

<details>
<summary><strong>What each check verifies</strong></summary>

| Check | What it tests |
|---|---|
| `package-contents` | `synapse` and `synapse-agent` binaries exist and `synapse --version` runs |
| `entry-points-sync` | Every `[project.scripts]` entry in `pyproject.toml` has a wrapped binary in the Nix package |
| `cli-commands` | `synapse --help` exposes `gateway` and `config` subcommands |
| `managed-guard` | `SYNAPSE_MANAGED=true synapse config set ...` prints the NixOS error |
| `bundled-skills` | Skills directory exists, contains SKILL.md files, `SYNAPSE_BUNDLED_SKILLS` is set in wrapper |
| `config-roundtrip` | 7 merge scenarios: fresh install, Nix override, user key preservation, mixed merge, MCP additive merge, nested deep merge, idempotency |

</details>

---

## Options Reference

### Core

| Option | Type | Default | Description |
|---|---|---|---|
| `enable` | `bool` | `false` | Enable the synapse-agent service |
| `package` | `package` | `synapse-agent` | The synapse-agent package to use |
| `user` | `str` | `"synapse"` | System user |
| `group` | `str` | `"synapse"` | System group |
| `createUser` | `bool` | `true` | Auto-create user/group |
| `stateDir` | `str` | `"/var/lib/synapse"` | State directory (`SYNAPSE_HOME` parent) |
| `workingDirectory` | `str` | `"${stateDir}/workspace"` | Agent working directory |
| `addToSystemPackages` | `bool` | `false` | Add `synapse` CLI to system PATH and set `SYNAPSE_HOME` system-wide |

### Configuration

| Option | Type | Default | Description |
|---|---|---|---|
| `settings` | `attrs` (deep-merged) | `{}` | Declarative config rendered as `config.yaml`. Supports arbitrary nesting; multiple definitions are merged via `lib.recursiveUpdate` |
| `configFile` | `null` or `path` | `null` | Path to an existing `config.yaml`. Overrides `settings` entirely if set |

### Secrets & Environment

| Option | Type | Default | Description |
|---|---|---|---|
| `environmentFiles` | `listOf str` | `[]` | Paths to env files with secrets. Merged into `$SYNAPSE_HOME/.env` at activation time |
| `environment` | `attrsOf str` | `{}` | Non-secret env vars. **Visible in Nix store** — do not put secrets here |
| `authFile` | `null` or `path` | `null` | OAuth credentials seed. Only copied on first deploy |
| `authFileForceOverwrite` | `bool` | `false` | Always overwrite `auth.json` from `authFile` on activation |

### Documents

| Option | Type | Default | Description |
|---|---|---|---|
| `documents` | `attrsOf (either str path)` | `{}` | Workspace files. Each key is a path relative to `workingDirectory`. You must set that option to use this one. |
| `synapseHomeFiles` | `attrsOf (either str path)` | `{}` | Files that go into `SYNAPSE_HOME`. `SOUL.md` and `memories/` must be here, or Synapse does not load them. |

### MCP Servers

| Option | Type | Default | Description |
|---|---|---|---|
| `mcpServers` | `attrsOf submodule` | `{}` | MCP server definitions, merged into `settings.mcp_servers` |
| `mcpServers.<name>.command` | `null` or `str` | `null` | Server command (stdio transport) |
| `mcpServers.<name>.args` | `listOf str` | `[]` | Command arguments |
| `mcpServers.<name>.env` | `attrsOf str` | `{}` | Environment variables for the server process |
| `mcpServers.<name>.url` | `null` or `str` | `null` | Server endpoint URL (HTTP/StreamableHTTP transport) |
| `mcpServers.<name>.headers` | `attrsOf str` | `{}` | HTTP headers, e.g. `Authorization` |
| `mcpServers.<name>.auth` | `null` or `"oauth"` | `null` | Authentication method. `"oauth"` enables OAuth 2.1 PKCE |
| `mcpServers.<name>.enabled` | `bool` | `true` | Enable or disable this server |
| `mcpServers.<name>.timeout` | `null` or `int` | `null` | Tool call timeout in seconds (default: 120) |
| `mcpServers.<name>.connect_timeout` | `null` or `int` | `null` | Connection timeout in seconds (default: 60) |
| `mcpServers.<name>.tools` | `null` or `submodule` | `null` | Tool filtering (`include`/`exclude` lists) |
| `mcpServers.<name>.sampling` | `null` or `submodule` | `null` | Sampling config for server-initiated LLM requests |

### Service Behavior

| Option | Type | Default | Description |
|---|---|---|---|
| `extraArgs` | `listOf str` | `[]` | Extra args for `synapse gateway` |
| `extraPackages` | `listOf package` | `[]` | Extra packages available to the agent. Added to the synapse user's per-user profile so terminal commands, skills, and cron jobs all see them |
| `extraPlugins` | `listOf package` | `[]` | Directory plugin packages to symlink into `$SYNAPSE_HOME/plugins/`. Each must contain `plugin.yaml` |
| `extraPythonPackages` | `listOf package` | `[]` | Python packages added to the sealed venv for entry-point plugin discovery. Use the selected package’s `python.pkgs` |
| `extraDependencyGroups` | `listOf str` | `[]` | pyproject.toml optional extras added to the groups `package` already ships (e.g. `["mistral"]`). Resolved by uv — no collisions |
| `restart` | `str` | `"always"` | The systemd `Restart=` policy. macOS does not use it. |
| `restartSec` | `int` | `5` | The systemd `RestartSec=` value. macOS does not use it. |

### Backend (`synapse serve` / `synapse dashboard`)

This option runs the process that a remote Synapse Desktop connection and the web dashboard connect to, with the gateway. You cannot use it with `container.enable`.

| Option | Type | Default | Description |
|---|---|---|---|
| `backend.mode` | `enum ["none" "serve" "dashboard"]` | `"none"` | `serve` runs without a user interface and gives `/api/ws` and `/api/pty`. `dashboard` also serves the browser panel. |
| `backend.host` | `str` | `"127.0.0.1"` | The address to bind to. Each address other than loopback starts the authentication gate. |
| `backend.port` | `port` | `9119` | The port to bind to |
| `backend.extraArgs` | `listOf str` | `[]` | More arguments for the backend command |

### Home Manager only

| Option | Type | Default | Description |
|---|---|---|---|
| `synapseHome` | `str` | `"${config.home.homeDirectory}/.synapse"` | `SYNAPSE_HOME` directly. The NixOS module builds it from `stateDir`. |
| `gateway.enable` | `bool` | `false` | Run the messaging gateway. On the NixOS module the gateway is the service, so that module has no such option. |

### `programs.synapse-agent` (Home Manager only)

Home Manager separates "install this application for me" from "run this
daemon". `services.synapse-agent` keeps the state, the configuration and the
daemons. `programs.synapse-agent` installs what you use, and reads
`synapseHome` and the backend address from the services.

| Option | Type | Default | Description |
|---|---|---|---|
| `enable` | `bool` | `false` | Add the `synapse` CLI to `home.packages`, and export `SYNAPSE_HOME` for your shells |
| `package` | `package` | `services.synapse-agent.package` | The package to install. The default applies `extraPythonPackages` and `extraDependencyGroups` from the services, so both are one build. |
| `desktop.enable` | `bool` | `false` | Add the Synapse Desktop application, with a launcher entry on Linux |
| `desktop.package` | `package` | `package.synapseDesktop` | The desktop package. The default follows `package`, so the application and the services run one Synapse runtime. |

```nix
programs.synapse-agent = {
  enable = true;
  desktop.enable = true;
};

services.synapse-agent = {
  enable = true;
  backend.mode = "serve";
  backend.sessionTokenFile = config.sops.secrets."synapse/desktop-token".path;
};
```

The launcher carries `SYNAPSE_HOME` itself. A desktop menu reads no shell
profile, so the value that `programs.synapse-agent.enable` exports with
`home.sessionVariables` reaches an interactive shell only. Without the
value in the launcher, the application opens `~/.synapse` while the
services use `synapseHome`, and you see no sessions and no keys.

With `backend.sessionTokenFile`, the application connects to the backend
of the service instead of starting one of its own. Both sides read the
file at start time, so the token enters no Nix store path. Without the
option, each side runs its own backend.

`services.synapse-agent.installPackage` was removed by this split. A
configuration that still sets it gets an error that names the
replacement.

### Container (NixOS only)

| Option | Type | Default | Description |
|---|---|---|---|
| `container.enable` | `bool` | `false` | Enable OCI container mode |
| `container.backend` | `enum ["docker" "podman"]` | `"docker"` | Container runtime |
| `container.image` | `str` | `"ubuntu:24.04"` | Base image (pulled at runtime) |
| `container.extraVolumes` | `listOf str` | `[]` | Extra volume mounts (`host:container:mode`) |
| `container.extraOptions` | `listOf str` | `[]` | Extra args passed to `docker create` |
| `container.hostUsers` | `listOf str` | `[]` | Interactive users who get a `~/.synapse` symlink to the service stateDir and are auto-added to the `synapse` group |

---

## Directory Layout

### Native Mode

```
/var/lib/synapse/                     # stateDir (owned by synapse:synapse, 0750)
├── .synapse/                         # SYNAPSE_HOME
│   ├── SOUL.md                      # from synapseHomeFiles: the agent identity
│   ├── config.yaml                  # Nix-generated (deep-merged each rebuild)
│   ├── .managed                     # Marker: CLI config mutation blocked
│   ├── .env                         # Merged from environment + environmentFiles
│   ├── auth.json                    # OAuth credentials (seeded, then self-managed)
│   ├── gateway.pid
│   ├── state.db
│   ├── mcp-tokens/                  # OAuth tokens for MCP servers
│   ├── sessions/
│   ├── memories/
│   ├── skills/
│   ├── cron/
│   └── logs/
├── home/                            # Agent HOME
└── workspace/                       # Agent working directory
    ├── AGENTS.md                    # from the documents option
    └── (agent-created files)
```

### Home Manager

```
~/.synapse/                           # synapseHome (SYNAPSE_HOME), 0700
├── SOUL.md                          # from synapseHomeFiles
├── config.yaml                      # written by Nix, merged at each activation
├── .managed                         # marker: names the system that manages this
├── .env                             # written again from environment + environmentFiles
├── auth.json                        # OAuth credentials: seeded, then Synapse owns it
├── memories/  sessions/  skills/  cron/  logs/  plugins/
└── (runtime state)

~/                                   # workingDirectory, your home by default
└── AGENTS.md                        # from the documents option
```

### Container Mode

Same layout, mounted into the container:

| Container path | Host path | Mode | Notes |
|---|---|---|---|
| `/nix/store` | `/nix/store` | `ro` | Synapse binary + all Nix deps |
| `/data` | `/var/lib/synapse` | `rw` | All state, config, workspace |
| `/home/synapse` | `${stateDir}/home` | `rw` | Persistent agent home — `pip install --user`, tool caches |
| `/usr`, `/usr/local`, `/tmp` | (writable layer) | `rw` | `apt`/`pip`/`npm` installs — persists across restarts, lost on recreation | <!-- no-tmp: ok — documents the container's own writable layer -->

---

## Updating

```bash
# Update the flake input (run from the directory containing flake.nix)
cd /etc/nixos && nix flake update synapse-agent

# Rebuild
sudo nixos-rebuild switch          # for the NixOS module
home-manager switch                # for the Home Manager module
```

In container mode, the `current-package` symlink is updated and the agent picks up the new binary on restart. No container recreation, no loss of installed packages.

---

## Troubleshooting

:::tip[Podman users]
All `docker` commands below work the same with `podman`. Substitute accordingly if you set `container.backend = "podman"`.
:::

### Service Logs

```bash
# Both modes use the same systemd unit
journalctl -u synapse-agent -f

# Container mode: also available directly
docker logs -f synapse-agent
```

### Container Inspection

```bash
systemctl status synapse-agent
docker ps -a --filter name=synapse-agent
docker inspect synapse-agent --format='{{.State.Status}}'
docker exec -it synapse-agent bash
docker exec synapse-agent readlink /data/current-package
docker exec synapse-agent cat /data/.container-identity
```

### Force Container Recreation

If you need to reset the writable layer (fresh Ubuntu):

```bash
sudo systemctl stop synapse-agent
docker rm -f synapse-agent
sudo rm /var/lib/synapse/.container-identity
sudo systemctl start synapse-agent
```

### Verify Secrets Are Loaded

If the agent starts but can't authenticate with the LLM provider, check that the `.env` file was merged correctly:

```bash
# Native mode
sudo -u synapse cat /var/lib/synapse/.synapse/.env

# Container mode
docker exec synapse-agent cat /data/.synapse/.env
```

### GC Root Verification

```bash
nix-store --query --roots $(docker exec synapse-agent readlink /data/current-package)
```

### Common Issues

| Symptom | Cause | Fix |
|---|---|---|
| `Cannot save configuration: managed by NixOS` | CLI guards active | Edit `configuration.nix` and `nixos-rebuild switch` |
| `No adapter available for discord` (or telegram/slack) | Messaging deps missing from the sealed Nix venv | Install `#messaging` variant: `nix profile install ...#messaging`. For NixOS module: `extraDependencyGroups = [ "messaging" ]`. Read `journalctl -u synapse-agent` for `InstallError` or `requirements not met` and the underlying cause. |
| Container recreated unexpectedly | `extraVolumes`, `extraOptions`, or `image` changed | Expected — writable layer resets. Reinstall packages or use a custom image |
| `synapse --version` shows old version | Container not restarted | `systemctl restart synapse-agent` |
| Permission denied on `/var/lib/synapse` | State dir is `0750 synapse:synapse` | Use `docker exec` or `sudo -u synapse` |
| `nix-collect-garbage` removed synapse | GC root missing | Restart the service (preStart recreates the GC root) |
| `no container with name or ID "synapse-agent"` (Podman) | Podman rootful container not visible to regular user | Add passwordless sudo for podman (see [Container Mode](#container-mode) section) |
| `unable to find user synapse` | Container still starting (entrypoint hasn't created user yet) | Wait a few seconds and retry — the CLI retries automatically |
| Tool added via `extraPackages` not found in terminal | Requires `nixos-rebuild switch` to update the per-user profile | Rebuild and restart: `nixos-rebuild switch && systemctl restart synapse-agent` |
