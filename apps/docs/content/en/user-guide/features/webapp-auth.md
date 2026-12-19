---
title: "Webapp Authentication"
description: "Configure remote sign-in for the Synapse gateway Webapp and remote Desktop connections — Nous Portal OAuth, username/password, deployment session tokens, and self-hosted OIDC"
---

# Webapp Authentication

When the Synapse gateway serves the [Webapp](../desktop.md#use-the-desktop-workspace-from-a-browser) on loopback (`127.0.0.1`, `::1`, or `localhost`) with no `webapp.public_url`, `synapse webapp` opens it with a private one-use link — no sign-in gate is needed.

The moment you make the Webapp reachable beyond loopback — by setting `webapp.host` to `0.0.0.0`, `::`, or a LAN/Tailscale IP, or by setting `webapp.public_url` for a reverse proxy or tunnel — the gateway engages its **sign-in gate**. Every browser request and WebSocket connection must authenticate against a configured sign-in provider, or the gateway refuses to start the Webapp listener.

Four bundled sign-in providers ship out of the box:

- **[Nous Research (OAuth)](#nous-research) *(recommended)*** — the default choice for all remote access: **Tailscale Serve**, **Cloudflare Tunnel**, TLS reverse proxies, the **[Synapse Mobile](../mobile.md)** app, and the **Synapse Desktop** app. Every sign-in is verified against your Nous account.
- **[Self-hosted OIDC](#self-hosted-oidc)** — bring your own OpenID Connect identity provider (Keycloak, Authentik, Zitadel, Authelia, Auth0, Okta, Google, etc.) behind HTTPS.
- **[Deployment session token](#deployment-session-token)** — for secret-managed, token-only deployments (Nix/agenix, headless remote Desktop connections) using `SYNAPSE_DASHBOARD_SESSION_TOKEN` behind HTTPS.
- **[Username and password](#username-password) *(discouraged)*** — single shared credential with no external identity provider or MFA. Use only as a last resort on an isolated or offline LAN where OAuth/OIDC is unavailable, and **never on an internet-facing host**.

:::tip[Want a turnkey setup without self-hosting?]
If you don't want to configure tunnels, TLS reverse proxies, OAuth registration, or keep a host machine running in the background, **[Synapse Cloud](https://portal.nousresearch.com/cloud)** in Nous Portal gives you a turnkey managed Synapse instance out of the box — ready to connect from the **Synapse Desktop** app, the **Synapse Mobile** app, and browsers with zero networking setup.
:::

## Quickstarts

:::danger[Never directly port-forward Synapse to the web without SSL/TLS]
**Never directly port-forward port `9120` on your router or firewall to the public internet without a reverse proxy or tunnel terminating SSL/TLS in front of it.** The gateway Webapp listens on plain HTTP (`127.0.0.1:9120`); exposing plain HTTP to the internet leaks session tokens, sign-in traffic, and full agent control over the wire. Always use **[Tailscale Serve](#example-tailscale-serve)** or **[Cloudflare Tunnel](#example-cloudflare-tunnel)** (recommended), or terminate HTTPS with a reverse proxy (Caddy, nginx, Traefik), paired with **Nous Portal OAuth**.
:::

### Tailscale Serve or Cloudflare Tunnel with Nous Portal OAuth (recommended)

**Tailscale Serve** (private tailnet HTTPS) and **Cloudflare Tunnel** (outbound tunnel to your own domain, no open router ports) are the safest ways to reach your gateway Webapp remotely. Both keep `webapp.host` on loopback `127.0.0.1:9120`, preserve full HTTPS browser features (Agent Screen, microphone, clipboard, notifications), and work with browsers, the **Synapse Desktop** app, and the **[Synapse Mobile](../mobile.md)** app (Caddy, nginx, and Traefik with TLS work the same way):

```bash
synapse auth add nous            # sign in to Nous Portal (recommended auth)
synapse webapp register --public-url https://synapse.example.com
synapse webapp --host 127.0.0.1 --port 9120 --no-open   # keep loopback when the tunnel/proxy runs on this machine
synapse gateway restart --detach # reload public_url & OAuth registration if 9120 was already running
synapse webapp --status          # confirm: Serving at ...
```

If the tunnel or reverse proxy connects from **another container or host** (not loopback), bind `--host 0.0.0.0` (or the LAN IP) and list the proxy's IP or dedicated proxy subnet in `~/.synapse/config.yaml` so `X-Forwarded-Proto: https` and `X-Forwarded-For` are trusted:

```yaml
dashboard:
  trusted_proxies:
    - "172.20.0.5"        # exact proxy IP, or a bounded CIDR such as "172.20.0.0/24"
```

See [Example: Tailscale Serve](#example-tailscale-serve), [Example: Cloudflare Tunnel](#example-cloudflare-tunnel), [Public URL and trusted proxies](#public-url-and-trusted-proxies), and [Docker → Behind a tunnel or reverse proxy](../docker.md#webapp-behind-a-proxy) for step-by-step setup.

### Self-Hosted OIDC (Keycloak, Authentik, Okta, etc.)

1. Register a **public PKCE (S256)** OIDC client in your identity provider with redirect URI `https://synapse.example.com/auth/callback` (or `http://localhost:9120/auth/callback` for local testing).
2. Configure the issuer, client ID, and Webapp public URL in `~/.synapse/config.yaml` (keeping `host: 127.0.0.1` when your TLS proxy or tunnel runs on the same machine):

```yaml
webapp:
  enabled: true
  host: 127.0.0.1
  port: 9120
  public_url: "https://synapse.example.com"

dashboard:
  oauth:
    provider: self-hosted
    self_hosted:
      issuer: "https://auth.example.com/application/o/synapse/"
      client_id: "synapse-webapp"
```

3. Restart the gateway and start the Webapp:

```bash
synapse webapp --host 127.0.0.1 --port 9120 --no-open
```

See the full [Keycloak worked example](#worked-example-keycloak) below.

### Direct LAN (`0.0.0.0`) with Nous Portal (local network only)

Only if you cannot run [Tailscale Serve](#example-tailscale-serve), [Cloudflare Tunnel](#example-cloudflare-tunnel), or a TLS reverse proxy on a private home/office LAN — **never port-forward `9120` to the public internet**:

```bash
synapse auth add nous            # if not already logged into Nous Portal
synapse webapp register --lan
synapse webapp --host 0.0.0.0
```

Running `synapse webapp register` without a target flag also auto-detects the callback URL from `webapp.public_url`, else a specific `webapp.host`, else this machine's LAN IPv4 address and `webapp.port` (default `9120`).

:::caution[What plain HTTP on another host loses]
Browsers disable secure-context APIs on plain `http://` origins other than `localhost` / `127.0.0.1`: the Agent Screen viewer, microphone (dictation, live voice, remote wake word), clipboard reads (terminal paste, pasting images), and system notifications will not work over `http://<lan-ip>:9120`. To keep all features and protect traffic in transit, serve the Webapp over HTTPS using [Tailscale Serve](#example-tailscale-serve), [Cloudflare Tunnel](#example-cloudflare-tunnel), or a TLS reverse proxy (`webapp.public_url`), or reach `127.0.0.1` over an SSH tunnel.
:::

## One owner per Synapse [#one-owner-per-synapse]

Synapse is a personal agent with one owner. Sign-in only decides whether a browser or remote app may open the Webapp; it never creates a second identity. **Everyone who signs in acts as you**: they see and resume the same chats, share the same memory, drive the same agent with the same tools, and get the same terminal on this machine. There are no per-user chat lists, memories, or permissions inside one profile, and none are planned.

To give several people Synapse, give each person their own:

- **[Agent](../profiles.md)**, for people who trust each other on one host: `synapse profile create <name>` gives that person their own config, chats, memory, and skills. Agents multiplexed on the default gateway share its Webapp and sign-in, and anyone signed in can switch between them. To give an agent its own Webapp port and sign-in, mark it `gateway.standalone: true` so it runs its own gateway and configure its own `webapp:` and sign-in settings. Even then, an agent is separate, not a sandbox: agents under one OS user can read each other's files through the terminal and file tools.
- **Instance**, when people must not reach each other's data: a separate OS user, container, VM, or machine running its own Synapse with its own sign-in. This is the boundary [SECURITY.md](https://github.com/NousResearch/synapse-agent/blob/main/SECURITY.md) §2.2 names for keeping people's data apart.

Which sign-in providers can admit more than one account:

| Provider | Accounts it admits |
|----------|--------------------|
| Username/password (`basic`) | One: the configured username |
| Nous Portal (`nous`) | One: the Nous account that registered this Webapp |
| Deployment session token (`session-token`) | One provisioned token |
| Self-hosted OIDC (`self-hosted`) | **Every account your IdP lets into the app**; Synapse cannot tell how many |
| Third-party provider plugin | Unknown, unless the plugin sets `single_account = True` |

When the sign-in gate engages with a provider that can admit more than one account, the gateway logs a warning once at startup, `synapse doctor` shows it under **Dashboard Sign-in**, and Desktop's **Web Access** pane shows it while the Webapp is served. The warning stays even when your IdP app is limited to one account, because Synapse cannot see that setting. Restrict the app to yourself in the IdP, or give each person their own profile or instance.

## When the sign-in gate engages

| Configuration | Sign-in gate | How you open it |
|---------------|--------------|-----------------|
| `webapp.host: 127.0.0.1` / `::1` / `localhost` and no `webapp.public_url` | **OFF** | `synapse webapp` opens a private one-use link |
| `webapp.host: 0.0.0.0`, `::`, or a LAN/Tailscale IP | **ON** | Open the Webapp URL and sign in with a configured provider |
| `webapp.public_url` set to a non-loopback origin (even with `webapp.host: 127.0.0.1`) | **ON** | Open `webapp.public_url` through your proxy/tunnel and sign in |

There is **no `--insecure` or unauthenticated public-bind mode**. Any non-loopback bind or non-loopback `webapp.public_url` always requires at least one configured sign-in provider. If you want auth-free access from another machine, keep `webapp.host: 127.0.0.1` with no `webapp.public_url` and connect over an SSH tunnel.

### Fail-closed semantics

If the sign-in gate would engage but **no** `DashboardAuthProvider` is configured, Synapse **fails closed** — it never serves an unauthenticated remote Webapp:

- When the gateway's Webapp listener is refused, the gateway still runs and serves local native clients (CLI, TUI, local Desktop) on loopback, while keeping the Webapp off. Run `synapse webapp --status` to see the exact reason and fix it, then restart the gateway (`synapse gateway restart`).
- The gateway reads sign-in provider settings from **its own** environment, `~/.synapse/.env`, `~/.synapse/config.yaml`, and `<gateway_home>/webapp/sign-in-registration.json`. Credentials given only to a separate process do not reach the gateway.
- When a sign-in refusal stops a gated listener from starting at all, Synapse prints the exact reason on stderr and exits with:
  - **`78` (`EX_CONFIG`)** when configuration decided the refusal (missing provider settings). Generated systemd units (`RestartPreventExitStatus=78`) and launchd services stop restarting until you fix the config and run `synapse gateway start`.
  - **`1`** when a restart may register a provider (a non-bundled plugin that could register a provider failed to load, or plugin loading had not finished). Generated units retry automatically.

## Nous Research [#nous-research]

The bundled `plugins/dashboard_auth/nous` plugin is **always installed** and auto-loaded. Because every sign-in is verified against Nous Portal and tied to your Nous account, **the Nous provider is the recommended option for exposing the Webapp over the public internet or a tunnel.**

### Registering the Webapp (`synapse webapp register`)

Run `synapse webapp register` on the host where the gateway runs (make sure you are logged into Nous Portal first with `synapse auth add nous` or `synapse setup --portal`). It creates or updates the Webapp's own OAuth client with Nous Portal and stores the registration in `<gateway_home>/webapp/sign-in-registration.json` — it never touches `SYNAPSE_DASHBOARD_OAUTH_CLIENT_ID` in `.env`.

| Flag | Description |
|------|-------------|
| `--lan` | Register for LAN / Tailscale access (`http://<ip>:<port>/auth/callback`). Sets `webapp.enabled: true` and `webapp.host: 0.0.0.0` (preserving an existing specific IP), and clears `webapp.public_url`. |
| `--public-url URL` | Register `<public_url>/auth/callback` for a reverse proxy or tunnel. Sets `webapp.enabled: true` and `webapp.public_url`. |
| `--redirect-uri URI` | Register an explicit `http(s)://.../auth/callback` callback URL. Also sets `webapp.public_url` for non-loopback `https://` callbacks. |
| `--name NAME` | Optional human-readable label in Nous Portal. |
| `--portal-url URL` | Optional Nous Portal base URL override. |
| *(no target flag)* | Auto-detects the callback from `webapp.public_url`, else a specific `webapp.host`, else this machine's LAN IPv4 address + `webapp.port`. |

Examples:

```bash
# Register behind an HTTPS tunnel or reverse proxy (Tailscale Serve, Cloudflare Tunnel, Caddy, nginx)
synapse auth add nous
synapse webapp register --public-url https://synapse.example.com
synapse webapp --host 127.0.0.1 --port 9120 --no-open   # keeps loopback when proxy/tunnel runs on this host
synapse gateway restart --detach                        # reload public_url & OAuth registration if 9120 was already running

# Register for direct LAN access (plain HTTP)
synapse webapp register --lan
synapse webapp --host 0.0.0.0

# Auto-detect from existing webapp.public_url / webapp.host / LAN IP
synapse webapp register
```

Native Synapse Desktop's **Settings → Machines → Web access** writes the same `<gateway_home>/webapp/sign-in-registration.json` file, so registrations created from the CLI and from Desktop stay in sync.

### Managing registrations in Nous Portal

Open [`/local-dashboards`](https://portal.nousresearch.com/local-dashboards) in Nous Portal to view, rename, or revoke registered Webapp OAuth clients from your browser. You can also create a client ID (`agent:{instance_id}`) there manually for hosted or container deployments.

### Config and environment surface (hosted / container deploys)

For hosted, container, Fly, Docker, or Nix provisioning — where you inject credentials declaratively instead of running `synapse webapp register` — the `nous` plugin also reads `dashboard.oauth` in `config.yaml` and the `SYNAPSE_DASHBOARD_OAUTH_CLIENT_ID` environment variable (env wins when non-empty; empty env values are treated as unset):

```yaml
dashboard:
  oauth:
    client_id: "agent:01HXYZ..."         # optional when registered via `synapse webapp register`
    portal_url: ""                       # blank -> default production Portal
    token_leeway: 60                     # optional; seconds of JWT clock-skew tolerance
```

| Env var | Overrides | Format |
|---------|-----------|--------|
| `SYNAPSE_DASHBOARD_OAUTH_CLIENT_ID` | `dashboard.oauth.client_id` | `agent:{instance_id}` |
| `SYNAPSE_DASHBOARD_PORTAL_URL` | `dashboard.oauth.portal_url` | Portal base URL (optional; defaults to production Portal) |

`dashboard.oauth.token_leeway` (`config.yaml` only) sets the clock-skew tolerance in seconds applied to the Portal access token's `exp`/`nbf`/`iat` claims during JWT verification (default `60` per RFC 7519 §4.1.4–4.1.6; `0` enforces strict verification; invalid values fail closed to `0`).

## Username and password [#username-password]

:::warning[Discouraged — prefer Nous Portal OAuth or OIDC]
**Basic username/password auth is discouraged.** It protects a single shared credential with no external identity provider or MFA. Prefer **[Nous Research (OAuth)](#nous-research)** (recommended) or **[Self-hosted OIDC](#self-hosted-oidc)** — including on Tailscale Serve and Cloudflare Tunnel. Use `basic` only as a last resort on an isolated or offline LAN where OAuth/OIDC is unavailable, and **never expose a password-only Webapp directly to the public internet**.
:::

When an isolated homelab or offline network cannot reach an external identity provider, the bundled `plugins/dashboard_auth/basic` plugin registers a `DashboardAuthProvider` named `basic` that authenticates with a **username and password**.

Sessions are HMAC-signed tokens minted by the server itself (no database, no external IdP). Password hashing uses stdlib `scrypt`. The signing key is bound to the configured username and password, so changing either immediately ends every existing session. Logging out revokes that session (and its renewals) via `dashboard_auth/basic-revoked-sessions.json` in the Synapse home.

### Setting the password (`synapse webapp password`)

```bash
# Interactive prompt (asks twice, never echoes the password)
synapse webapp password --username admin

# Non-interactive (scripts, containers, secret mounts)
synapse webapp password --username admin --password-stdin < /run/secrets/webapp_password
```

`synapse webapp password` writes `username`, an scrypt `password_hash` (never plaintext), and a signing `secret` (if missing) under `dashboard.basic_auth` in `config.yaml`, and re-enables the bundled `basic` plugin if `plugins.disabled` lists it. Restart the gateway afterward (`synapse gateway restart`) — the gateway reads credentials at startup, and starting with a new password invalidates all earlier sign-ins.

- `--username USERNAME` — username to sign in with (default: existing configured username, else `admin`). Spaces are refused.
- `--password-stdin` — read the password from the first line of stdin (must be a pipe or file, not a terminal; UTF-8, max 1024 bytes, non-empty).
- Add `-p <profile>` to configure a standalone agent's own gateway; agents multiplexed on the default gateway use the default home's sign-in (`synapse -p default webapp password`).

See [CLI Reference → `synapse webapp password`](../../reference/cli-commands.md#synapse-webapp-password) for exit codes and `.env` override behavior.

### Configuration and environment overrides

Like other providers, `basic` reads `config.yaml` (canonical) with non-empty environment variables taking precedence. It activates only when `username` plus either `password_hash` (preferred) or `password` are set.

```yaml
dashboard:
  basic_auth:
    username: admin
    # Preferred — no plaintext at rest. Prefer `synapse webapp password`, or compute with:
    #   python -c "from plugins.dashboard_auth.basic import hash_password; print(hash_password('PW'))"
    password_hash: "scrypt$16384$8$1$...$..."
    # Or plaintext (hashed in-memory at load; less safe at rest):
    # password: "s3cret"
    secret: "<32+ random bytes, base64 or hex>"  # token-signing key
    session_ttl_seconds: 43200                    # optional; access-token lifetime (default 12h)
```

| Env var | Overrides | Notes |
|---------|-----------|-------|
| `SYNAPSE_DASHBOARD_BASIC_AUTH_USERNAME` | `dashboard.basic_auth.username` | Required to activate |
| `SYNAPSE_DASHBOARD_BASIC_AUTH_PASSWORD_HASH` | `dashboard.basic_auth.password_hash` | Preferred (no plaintext at rest) |
| `SYNAPSE_DASHBOARD_BASIC_AUTH_PASSWORD` | `dashboard.basic_auth.password` | Plaintext; **wins over a config `password_hash`** for env rotation |
| `SYNAPSE_DASHBOARD_BASIC_AUTH_SECRET` | `dashboard.basic_auth.secret` | Token-signing key (32+ random bytes) |
| `SYNAPSE_DASHBOARD_BASIC_AUTH_TTL_SECONDS` | `dashboard.basic_auth.session_ttl_seconds` | Access-token lifetime in seconds |

:::caution[Set an explicit `secret` for stable sessions]
When `secret` is empty, a random per-process key is generated, so **every session is logged out on restart**. `synapse webapp password` generates and saves a persistent `secret` automatically; if configuring via env vars in Docker or systemd, set `SYNAPSE_DASHBOARD_BASIC_AUTH_SECRET` to a real random value (e.g. `openssl rand -base64 32`) — never a literal unexpanded shell string.
:::

The `/auth/password-login` endpoint is rate-limited per client IP (default 10 attempts/minute → HTTP `429`) and returns a single generic `401 Invalid credentials` for both unknown users and wrong passwords, preventing username enumeration.

### Writing your own password provider

Any plugin can register a custom password provider (for LDAP bind, a credentials database, etc.): set `supports_password = True` on a `DashboardAuthProvider` subclass and implement `complete_password_login(*, username, password) -> Session` (raising `InvalidCredentialsError` on rejection or `ProviderError` when the backing store is unreachable). The OAuth `start_login` / `complete_login` methods can raise `NotImplementedError`. The framework handles the login form, cookies, refresh, and audit logging.

## Deployment session token [#deployment-session-token]

The bundled `plugins/dashboard_auth/session_token` plugin makes `SYNAPSE_DASHBOARD_SESSION_TOKEN` a first-class gated-mode credential for secret-managed, token-only deployments (such as Nix/agenix provisioning `SYNAPSE_DASHBOARD_SESSION_TOKEN=file:<path>` and Synapse Desktop remote connections configured with **Session token** auth).

When `SYNAPSE_DASHBOARD_SESSION_TOKEN` is provisioned, the provider registers automatically and constant-time-compares presented credentials on both REST (`X-Synapse-Session-Token` or `Authorization: Bearer`, with Bearer winning if both are sent; only this provider accepts `X-Synapse-Session-Token`) and WebSockets (`/api/ws?token=`). There is **no browser login flow**: `/login` displays a note explaining the token channel instead of sign-in buttons, and the provider is excluded from auto-SSO redirects.

:::warning[Treat the token like a password]
The provisioned token grants full access to whoever holds it. Provision it from a secret manager (never a Nix store path) and rotate by redeploying the secret. There is no per-user identity behind it — for browser access or internet-facing hosts, prefer [Nous Research](#nous-research) or [Self-hosted OIDC](#self-hosted-oidc).
:::

To disable the session-token provider while keeping the env var internal-only (for example when authenticating the gate with OAuth or basic auth instead):

```yaml
dashboard:
  session_token_auth:
    enabled: false
```

Verify a token-gated Webapp:

```bash
curl -s http://<host>:9120/api/status | jq '.auth_required, .auth_providers'
# true
# ["session-token"]

curl -s -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer $TOKEN" http://<host>:9120/api/auth/me
# 200
```

## Self-hosted OIDC [#self-hosted-oidc]

The bundled `plugins/dashboard_auth/self_hosted` plugin authenticates the Webapp against any conformant OpenID Connect identity provider — no per-IdP code and no Nous Portal involved:

> **Authentik · Keycloak · Zitadel · Authelia · Auth0 · Okta · Google · …**

Like the Nous provider, it auto-loads and registers itself only once configured.

### Configuration

Configure an **issuer** and a **client_id**. The plugin discovers `authorization_endpoint`, `token_endpoint`, and `jwks_uri` from `{issuer}/.well-known/openid-configuration`. Both **public PKCE clients** (no secret) and **confidential clients** (with `client_secret` layered on top of PKCE) are supported.

**`config.yaml`** (canonical):

```yaml
dashboard:
  oauth:
    provider: self-hosted
    self_hosted:
      issuer: "https://auth.example.com/application/o/synapse/"   # required
      client_id: "synapse-webapp"                                 # required
      scopes: "openid profile email"                             # optional (default)
      # client_secret: ""                                        # optional; prefer SYNAPSE_DASHBOARD_OIDC_CLIENT_SECRET in .env
      id_token_leeway: 60                                        # optional; seconds of clock-skew tolerance
```

**Environment overrides** (non-empty env wins over `config.yaml`):

| Env var | Overrides | Notes |
|---------|-----------|-------|
| `SYNAPSE_DASHBOARD_OIDC_ISSUER` | `dashboard.oauth.self_hosted.issuer` | OIDC issuer URL (required) |
| `SYNAPSE_DASHBOARD_OIDC_CLIENT_ID` | `dashboard.oauth.self_hosted.client_id` | OIDC client ID (required) |
| `SYNAPSE_DASHBOARD_OIDC_CLIENT_SECRET` | `dashboard.oauth.self_hosted.client_secret` | Optional secret for confidential clients (always layered on top of PKCE; keep in `.env` or secret store rather than `config.yaml`) |
| `SYNAPSE_DASHBOARD_OIDC_SCOPES` | `dashboard.oauth.self_hosted.scopes` | Default: `openid profile email` |

In your IdP, register an Authorization Code + PKCE (`S256`) client and add `<webapp.public_url>/auth/callback` (or `http://<host>:<port>/auth/callback`) as an allowed redirect URI. Leave `client_secret` blank for a public client; when set, Synapse authenticates at the token endpoint using `client_secret_post` if the IdP advertises it exclusively, otherwise HTTP Basic (RFC 6749 §2.3.1), while still sending PKCE.

### Claims verification

Every account your IdP admits acts as the machine owner ([one owner per Synapse](#one-owner-per-synapse)). Restrict the application to your own account in the IdP (for example Okta app assignment, Microsoft Entra "Assignment required", or a single-user Google Workspace assignment). Synapse warns at startup and in `synapse doctor` whenever `self-hosted` is configured because it cannot inspect your IdP's assignment rules.

The plugin verifies the OIDC **ID token** (`RS256` / `ES256`) against the discovered `jwks_uri`, pinning `iss` and `aud` to your configured `issuer` and `client_id`. Time claims (`exp`/`nbf`/`iat`) allow `id_token_leeway` seconds of clock skew (default `60`; `0` for strict verification; invalid values fail closed to `0`). Claims map onto the session as:

| Session field | OIDC claim(s) |
|---------------|---------------|
| `user_id` | `sub` (required) |
| `email` | `email` |
| `display_name` | `name` → `preferred_username` → `nickname` → `email` |
| `org_id` | `org_id` / `organization`, else joined `groups` |

The access token is treated as opaque. Endpoint URLs must be HTTPS (loopback `http://` is permitted for local development IdPs), and the discovery document's `issuer` must match your configured issuer (a trailing-slash difference is tolerated). Refresh tokens, when issued by the IdP, drive silent re-auth via `refresh_token`, and logout calls RFC 7009 `revocation_endpoint` when advertised.

### Worked example: Keycloak

[Keycloak](https://www.keycloak.org/) runs as a single dev container with standard OIDC discovery, making it quick to test end-to-end with `synapse webapp` on port `9120`.

**1. Start Keycloak with a pre-configured realm.** Save `realm-synapse.json`:

```json
{
  "realm": "synapse",
  "enabled": true,
  "clients": [
    {
      "clientId": "synapse-webapp",
      "name": "Synapse Agent Webapp",
      "enabled": true,
      "publicClient": true,
      "standardFlowEnabled": true,
      "protocol": "openid-connect",
      "redirectUris": ["http://localhost:9120/auth/callback"],
      "webOrigins": ["http://localhost:9120"],
      "attributes": { "pkce.code.challenge.method": "S256" }
    }
  ],
  "users": [
    {
      "username": "testuser",
      "enabled": true,
      "emailVerified": true,
      "email": "testuser@example.com",
      "firstName": "Test",
      "lastName": "User",
      "credentials": [
        { "type": "password", "value": "testpassword", "temporary": false }
      ]
    }
  ]
}
```

Start Keycloak 26+ importing that realm:

```bash
docker run --rm -p 8080:8080 \
  -e KC_BOOTSTRAP_ADMIN_USERNAME=admin \
  -e KC_BOOTSTRAP_ADMIN_PASSWORD=admin \
  -v "$PWD/realm-synapse.json:/opt/keycloak/data/import/realm-synapse.json:ro" \
  quay.io/keycloak/keycloak:26.0 \
  start-dev --import-realm
```

Discovery is now live at `http://localhost:8080/realms/synapse/.well-known/openid-configuration`.

**2. Configure the Webapp and start the gateway.** Loopback `http://` issuers are allowed for local testing (HTTPS is required for non-loopback issuers):

```bash
synapse config set webapp.public_url http://localhost:9120
synapse config set dashboard.oauth.provider self-hosted
synapse config set dashboard.oauth.self_hosted.issuer http://localhost:8080/realms/synapse
synapse config set dashboard.oauth.self_hosted.client_id synapse-webapp
synapse webapp --host 0.0.0.0 --port 9120 --no-open
```

`webapp.public_url` tells the Webapp its callback URL is `http://localhost:9120/auth/callback` — matching the Keycloak client above — and `--host 0.0.0.0` restarts the gateway with the sign-in gate engaged.

**3. Sign in.** Open `http://localhost:9120/`, click **Sign in with Self-Hosted OIDC**, authenticate at Keycloak as `testuser` / `testpassword`, and return to the authenticated Webapp. `GET /api/auth/me` returns the verified session (`provider: self-hosted`, `email: testuser@example.com`).

> If you expose the Webapp on a different origin (e.g. `https://synapse.example.com`), update `webapp.public_url` and add `https://synapse.example.com/auth/callback` to **Valid redirect URIs** in Keycloak.

## Public URL and trusted proxies [#public-url-and-trusted-proxies]

:::important[Use `webapp.public_url` — not `SYNAPSE_DASHBOARD_PUBLIC_URL`]
The gateway Webapp reads **`webapp.public_url`** in `config.yaml`. It **never** reads `dashboard.public_url` or `SYNAPSE_DASHBOARD_PUBLIC_URL` — those legacy settings apply only to the deprecated standalone `synapse dashboard` / `synapse serve` process. If you are moving behind a reverse proxy or tunnel, set `webapp.public_url` (or run `synapse webapp register --public-url https://...`, which sets it for you).
:::

When `webapp.public_url` is set:

- **Callback URL:** OAuth redirects use `<webapp.public_url>/auth/callback` verbatim (ignoring `X-Forwarded-Prefix`, so path prefixes baked into `webapp.public_url` are never doubled).
- **Host / Origin guard:** The exact hostname (and port, if non-default) in `webapp.public_url` is added to the HTTP `Host` and WebSocket `Origin` allowlist. Wildcards and suffix matches are never accepted, preserving DNS-rebinding protection.
- **Auth gate always engages for non-loopback public hosts:** Even when `webapp.host` stays on `127.0.0.1` (for a reverse proxy on the same machine), a non-loopback `webapp.public_url` turns on the sign-in gate and refuses to start without a configured auth provider.
- **Canonical host redirect:** If a user begins `/auth/login` or `/auth/native/authorize` on an alias hostname, Synapse redirects to the same sign-in path on the `webapp.public_url` host so cookies land on the callback host.
- **Validation:** `webapp.public_url` must be a valid `http://` or `https://` URL with no embedded credentials, query string, or fragment; invalid values keep the Webapp listener off.

### `dashboard.trusted_proxies`

The Webapp listener reads `dashboard.trusted_proxies` in `config.yaml`:

```yaml
webapp:
  enabled: true
  host: 0.0.0.0
  port: 9120
  public_url: "https://synapse.example.com"

dashboard:
  trusted_proxies:
    - "172.20.0.5"        # exact proxy IP
    # Or a bounded CIDR for a dedicated proxy-only network:
    # - "172.20.0.0/24"
```

- **Loopback proxies are trusted automatically.** If nginx, Caddy, or Tailscale Serve runs on the same machine and proxies to `http://127.0.0.1:9120`, you do not need to list `127.0.0.1` in `trusted_proxies`.
- **Proxies in another container or host** must be listed explicitly by exact IP or a bounded CIDR for a dedicated proxy network. Synapse rejects `*`, `0.0.0.0/0`, and `::/0`.
- Only trusted peers may supply `X-Forwarded-Proto` (which controls the `Secure` flag on session and PKCE cookies) and `X-Forwarded-For` (used for password-login rate limits, native sign-in caps, and auth audit log IPs). Without a trusted-proxy entry, clients behind that proxy share the proxy's rate-limit bucket and audit entries log the proxy IP.

### Example: Tailscale Serve [#example-tailscale-serve]

Tailscale Serve terminates tailnet-only HTTPS on `https://<machine>.<tailnet>.ts.net` while forwarding to loopback `127.0.0.1:9120`. **MagicDNS** is enabled by default on new tailnets; if **Serve** or **HTTPS Certificates** are not yet enabled on your tailnet, `tailscale serve` prints a one-click browser approval link.

Check existing Serve routes first so you do not overwrite an existing port-443 mapping, start Tailscale Serve to get your `https://<machine>.<tailnet>.ts.net` URL, then register it with Nous Portal OAuth (either via **Settings → Machines → Web access → My own URL → Start** in Synapse Desktop, or via the CLI below):

```bash
tailscale serve status                  # check existing port-443 routes first
tailscale serve --bg 9120               # prints https://<machine>.<tailnet>.ts.net/ -> http://127.0.0.1:9120
synapse auth add nous                    # if not already logged into Nous Portal
synapse webapp register --public-url https://<machine>.<tailnet>.ts.net
synapse webapp --host 127.0.0.1 --port 9120 --no-open
synapse gateway restart --detach         # reload public_url & OAuth registration if 9120 was already running
synapse webapp --status                  # confirm: Serving at ...
```

Because `webapp.public_url` is a non-loopback HTTPS origin, the sign-in gate engages automatically while `webapp.host` stays private on `127.0.0.1`.

:::danger[Never use `tailscale funnel` for private access]
Use **`tailscale serve`**, never `tailscale funnel`. Funnel exposes the endpoint to the public internet, whereas `tailscale serve` keeps traffic inside your tailnet.
:::

:::note[Certificate Transparency logs]
Enabling Tailscale HTTPS certificates records your `*.ts.net` hostname in public Certificate Transparency (CT) logs. Outsiders still cannot reach a `tailscale serve` endpoint because it only serves traffic on your tailnet.
:::

### Example: Cloudflare Tunnel [#example-cloudflare-tunnel]

Cloudflare Tunnel exposes your Webapp at `https://<your-hostname>` over an outbound `cloudflared` connection — no VPN app on your phone or remote devices and no open inbound router ports — while keeping `webapp.host` on loopback `127.0.0.1:9120`. It gives you remote access for the **Synapse Mobile** app, the **Synapse Desktop** app, and browsers at the same URL with no extra setup.

**Prerequisites:** a free Cloudflare account and a domain using Cloudflare DNS. *(If you don't own a domain, use [Tailscale Serve](#example-tailscale-serve) above for a free `.ts.net` HTTPS hostname.)*

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/), go to **Networking → Tunnels** → **Create a tunnel**, give it a name (e.g. `synapse`), and select **Create Tunnel**.
2. Under **Setup Environment**, pick your host's OS and architecture, then copy and run the commands under **Install and Run** on your Synapse host — this installs `cloudflared` and runs it as a background service (macOS, Linux, Windows, or Docker; see [Cloudflare Tunnel docs](https://developers.cloudflare.com/tunnel/get-started/) for full package options). Wait for the tunnel to connect and select **Continue**.
3. On the tunnel's **Routes** tab, select **Add route** → **Published application**, choose your subdomain (`https://<your-hostname>`), set **Service URL** to `http://127.0.0.1:9120`, and select **Add route**.
4. Register that URL with **Nous Portal OAuth** and start the Webapp on loopback `9120` — either via **Settings → Providers** + **Settings → Machines → Web access → My own URL → Start** in Synapse Desktop, or from the CLI:

```bash
synapse auth add nous                    # if not already logged into Nous Portal
synapse webapp register --public-url https://<your-hostname>
synapse webapp --host 127.0.0.1 --port 9120 --no-open
synapse gateway restart --detach         # reload public_url & OAuth registration if 9120 was already running
synapse webapp --status                  # confirm: Serving at ...
```

- **Use a named tunnel, not a quick tunnel:** Do not use `cloudflared tunnel --url …` (`trycloudflare.com`) for Webapp remote access — quick-tunnel URLs rotate on every restart and break your registered Nous Portal OAuth callback URL.
- **Do not put Cloudflare Access in front of the Webapp route** if you connect from the **Synapse Mobile** app or **Synapse Desktop** app — it intercepts native app probes and WebSocket upgrades before Synapse's own Nous Portal OAuth gate.
- **Trusted proxies:** When `cloudflared` runs on the same host and forwards to `127.0.0.1:9120`, loopback is trusted automatically. You only need to list the proxy's IP or dedicated CIDR in `dashboard.trusted_proxies` if `cloudflared` runs on **another machine or container** on your LAN.
- **Never directly port-forward port `9120` to the public internet without a reverse proxy or tunnel terminating SSL/TLS.** Always terminate HTTPS through Cloudflare Tunnel, Tailscale Serve, or a TLS reverse proxy rather than exposing `9120` directly.

For pairing and end-to-end encrypted push notifications with the **Synapse Mobile** app over either Tailscale Serve or Cloudflare Tunnel, see [Synapse Mobile](../mobile.md).

## OAuth flow

The Nous provider implements the [Nous Portal OAuth contract v1](https://github.com/NousResearch/nous-account-service/blob/main/docs/agent-dashboard-oauth-contract.md) — authorization-code grant with PKCE (`S256`):

1. Browser requests `/` without a session cookie → gate redirects to `/login`.
2. Login page renders **Continue with Nous Research** → `/auth/login?provider=nous`.
3. Server stashes PKCE state in a short-lived cookie and redirects to `https://portal.nousresearch.com/oauth/authorize?...`.
4. User authenticates at Nous Portal and returns to `/auth/callback?code=...&state=...`.
5. Server exchanges the code at `POST /api/oauth/token`, verifies the JWT signature against the Portal's JWKS (`/.well-known/jwks.json`), and sets the `synapse_session_at` cookie.
6. Browser is redirected to `/` (or the original deep-link path via `next=`).

Access tokens have a 15-minute TTL. When a token expires (and no refresh token is issued), the Webapp detects the `401` response and redirects to `/login` to re-authenticate.

## Cookies set

| Name | Lifetime | Notes |
|------|----------|-------|
| `synapse_session_at` | Token TTL (15 min for Nous, 12h default for basic) | `HttpOnly`, `SameSite=Lax`, `Secure` when HTTPS |
| `synapse_session_pkce` | 10 min | `HttpOnly`; holds PKCE verifier and provider hint during login round trip. `SameSite=None; Secure` over HTTPS (required to survive cross-site IdP redirects in Chromium); `SameSite=Lax` on loopback HTTP |
| `synapse_session_rt` | Refresh token TTL | `HttpOnly`, `SameSite=Lax`, `Secure` when HTTPS; omitted when the provider does not issue a refresh token |

All cookies use `Path=/`. The `Secure` flag is enabled whenever the Webapp is reached over HTTPS (including `X-Forwarded-Proto: https` from a loopback or `trusted_proxies` TLS terminator).

## Logout

- **Single browser:** sign out from the Webapp UI (`POST /auth/logout`), which clears the session cookies and redirects to `/login` (and calls the provider's revocation hook when supported).
- **Every browser at once:** run `synapse webapp --sign-out` on the host. It closes active Webapp sockets (including Agent Screen viewers), revokes one-use loopback links, and forces every browser logged in through the sign-in gate to sign in again. Native Synapse apps (Desktop / mobile) that signed in on their own stay signed in.

## Audit log

Every login start, success, failure, session-verify failure, and `peer_control` action is written as a JSON line to `$SYNAPSE_HOME/logs/dashboard-auth.log`. Sensitive fields (`access_token`, `refresh_token`, `code`, `code_verifier`, `state`, `Authorization` header) are redacted before writing.

## Custom providers [#custom-providers]

To plug in a custom OAuth, OIDC, or password identity provider, write a Synapse plugin that registers a `DashboardAuthProvider`:

```python
# ~/.synapse/plugins/dashboard-auth-myidp/__init__.py
from synapse_cli.dashboard_auth import DashboardAuthProvider, Session, LoginStart

class MyIdPProvider(DashboardAuthProvider):
    name = "myidp"
    display_name = "My Identity Provider"

    def start_login(self, *, redirect_uri): ...
    def complete_login(self, *, code, state, code_verifier, redirect_uri): ...
    def verify_session(self, *, access_token): ...
    def refresh_session(self, *, refresh_token): ...
    def revoke_session(self, *, refresh_token): ...

def register(ctx):
    ctx.register_dashboard_auth_provider(MyIdPProvider())
```

Multiple providers can be registered side by side; `/login` lists all of them so the user can choose.

Synapse reads your provider's `name` once, when it registers the provider. It must be a non-empty string, and that string stays the provider's name for as long as it is registered, even if `name` later answers something else:

- `/login`, `/api/auth/providers` and `/api/status` show it, and sign-in dispatches on it.
- The sign-in round trip returns to the provider that started it. Synapse writes the provider name, the post-login target and the native-app handle into its PKCE cookie itself; the same fields in your `start_login` payload are ignored.
- The `provider` of every `Session` (and `TokenPrincipal`) Synapse accepts from your provider is set to that name, so the session cookie, the native app's token response, the audit log and later verification and refresh all name it. Synapse does this by copying the object with `dataclasses.replace`, so return a `Session` or `TokenPrincipal` itself; a subclass works only if its constructor accepts every dataclass field as a keyword.
- If the name is not a string, the provider is ignored with a warning. The rest of your plugin still loads.

Important provider hooks and flags:

- **Logout & refresh replay:** Override `revoke_access_session(access_token=...)` when access tokens can outlive refresh tokens (logout passes the access-token cookie too). Set `refresh_reuse_detection = False` when a used refresh token stays valid, so the gate's 30-second refresh replay cache never serves a rotation revoked by logout.
- **Native-app bearer isolation:** Behind the Webapp sign-in gate, a standalone bearer token (`Authorization: Bearer` or WebSocket `?token=`) is accepted only when no browser login on that listener could hold it, preventing cookie tokens from bypassing `synapse webapp --sign-out`. Three classes qualify: tokens minted by that listener's `/auth/native/*` flow, the deployment session token (`SYNAPSE_DASHBOARD_SESSION_TOKEN` while `session-token` is enabled), and tokens issued directly by an IdP to a native app. For the last case, override `issued_to_native_app(token=...) -> bool` (only that same provider's `verify_session` may then accept the token; `/auth/native/refresh` refuses it; exceptions fail closed to `False`). The bundled Nous provider returns `True` for Portal machine passes (`hdk_` Desktop, `hmb_` mobile, or `act` claim derived from a Synapse install login) matching its portal URL and `client_id`, and `False` for browser (`acg_`) tokens.
- **Single-account declaration:** Set `single_account = True` only when the provider itself can never admit more than one account. Left unset, Synapse surfaces the multi-account owner warning at startup, in `synapse doctor`, and in Desktop's **Web Access** pane ([one owner per Synapse](#one-owner-per-synapse)).
- **Issuer id:** Override the read-only `issuer_id` property to return the public identifier of your registration with the identity issuer (an OAuth client id); the default is `None`. A direct local `GET /api/status` reports it under `auth_provider_issuers` (a property that raises reports `null`), so it must never be a secret.

## Non-interactive (bearer-token) auth

Alongside interactive login, `DashboardAuthProvider` supports **non-interactive, service-to-service** endpoints via `supports_token = True` and `verify_token(token=...)`. On a valid `Authorization: Bearer <token>`, a `TokenPrincipal` is attached at `request.state.token_principal` for the endpoints that provider marks token-authable — no cookie, redirect, or refresh.

The bundled **drain** provider (`plugins/dashboard_auth/drain`) uses this mechanism: `SYNAPSE_DASHBOARD_DRAIN_SECRET` enables constant-time bearer auth for `/api/gateway/drain`. It fails closed if the secret is shorter than the entropy minimum (< 256 bits) and is a no-op when unset. Tuning knobs (`scope`, `min_secret_chars`) live under `dashboard.drain_auth` in `config.yaml`.

## Peer passes (`/api/peer`)

A provider can accept **peer passes** (`supports_peer_pass = True` + `verify_peer_pass(token=...)`): short-lived tokens minted for one agent that let another Synapse agent call this agent's API server through the gateway listener without holding `API_SERVER_KEY`:

- `/api/peer/<path>` forwards to the gateway API server on loopback and attaches the API server key; `/api/peer/p/<profile>/<path>` targets a specific agent (matching the API server's `/p/<profile>/` naming, where `synapse` is the default agent unless an agent has that name).
- Permissions are scoped per route:
  - `agents:message` covers what `synapse peer` uses in the agent's Bot Chat only (health, capabilities, finding/creating/reading Bot Chat, plain/streaming turns, and runs). Turns execute with the agent's tools (terminal included), so a messaging pass lets its holder ask the agent to perform tasks, while overriding model, system prompt, or history requires `agents:control`.
  - `agents:control` includes messaging in any session plus run approvals, clarify/steer/resolve-unknown, session listing/fork/messages/model/rename/delete, scheduled jobs (which keep running after the pass expires), models/skills/toolsets, and chat completions/responses. Only `agents:control` may set or receive `X-Synapse-Session-Key`.
- Every chat turn and run is attributed to the verified pass holder regardless of the request body.
- Non-allowlisted paths (including `/api/cron/fire`, platform event intake, RoomLink grants, and `/health/detailed`) are never forwarded.
- A sleeping or restarting gateway returns `503` with `Retry-After`; a request dropped after receipt returns `502 peer_gateway_dropped` with no retry hint.
- Peer passes are verified independently of `verify_token` and interactive sessions: a peer pass never authorizes other token routes or opens a Webapp session.
- `GET /api/status` advertises `peer_access` (`1` when a registered provider accepts peer passes, else `0`). Issuers should mint passes only for agents reporting `peer_access >= 1`.
- Control actions log `peer_control` events to `logs/dashboard-auth.log` and record `peer_principal` on created jobs.

The bundled Nous provider verifies peer passes against the same Portal JWKS and audience, separating scopes cleanly: interactive sign-in requires `agent_dashboard:access` (a Portal token without it, or with no `scope` claim, never opens a Webapp session), while peer passes carry only peer permissions.

## Verifying the gate

Check the running gateway and Webapp listener status:

```bash
synapse webapp --status
```

Probe the public `/api/status` endpoint from any reachable machine to confirm the gate is active and lists the expected provider(s):

```bash
curl -s http://<host>:9120/api/status | jq '.auth_required, .auth_providers'
# true
# ["nous"]      # or ["basic"], ["self-hosted"], ["session-token"]
```

- `auth_required: true` and your provider in `auth_providers` → the gate is active and ready.
- `auth_required: false` → the Webapp is bound to loopback with no `webapp.public_url`.
- `synapse webapp --status` reports the Webapp is off → read the printed reason (missing auth provider, invalid `webapp.public_url`, or port conflict), fix it, and run `synapse gateway restart`.

On the machine itself, a direct request to a loopback address (`127.0.0.1`, `localhost` or `[::1]`) with no forwarding headers also gets two read-only fields, so a local supervisor (for example one that runs a tunnel in front of the Webapp) can check the live listener without signing in:

```bash
curl -s http://127.0.0.1:9120/api/status | jq '.bound_host, .auth_provider_issuers'
# "127.0.0.1"
# {"nous": "agent:<id>"}
```

- `bound_host`: the address this listener bound (`webapp.host`, or the dashboard's `--host`).
- `auth_provider_issuers`: each provider's registered name (the key sign-in dispatches on, not whatever its `name` reports later) mapped to its public client id: the effective one for `nous` (the Webapp's own registration, then `SYNAPSE_DASHBOARD_OAUTH_CLIENT_ID`, then `dashboard.oauth.client_id`), the configured one for `self-hosted`, and `null` for providers that have none. Its keys are exactly the `auth_providers` list, in the same order: both come from one read of the registry.

Neither field is a secret. Both are left out unless the request is a direct local connection: a loopback socket peer, exactly one `Host` header naming a loopback address, and none of the headers a proxy adds when it relays a request (`Forwarded`, `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Proto`, `X-Forwarded-Port`, `X-Forwarded-Server`, `X-Forwarded-Prefix`, `X-Real-IP`, `CF-Connecting-IP`, `CF-Ray`, `True-Client-IP`, `Via`). So a request from another machine, a tunnel on the same machine that forwards the public hostname as Host, and a same-machine proxy that rewrites Host to `localhost` but adds forwarding headers never see them.

This check proves a direct local connection, not that the caller is on this machine. A same-machine relay that presents Host as `localhost` and adds no forwarding header looks exactly like a local client, so its remote callers would see both fields. Plain TCP forwarding (`ssh -L`, `socat`) is like that out of the box; an HTTP proxy is like that when it rewrites Host and strips forwarding headers. That is acceptable only because neither value is secret; don't expose the listener that way, and never return a secret from a provider's `issuer_id`.

After signing in through the browser (or with a token), `GET /api/auth/me` returns the verified session identity and provider name.
