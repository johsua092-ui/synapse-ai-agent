---
sidebar_position: 14
title: "WeCom (Enterprise WeChat)"
description: "WeCom moved out of Synapse core into the wecom Synapse Labs plugin"
---

# WeCom (Enterprise WeChat)

:::warning[Synapse Labs plugin]
WeCom is now a Synapse Labs plugin: built by Nous Research, not supported, and likely not maintained going forward. Fixes from the community are welcome.
:::

The [WeCom](https://work.weixin.qq.com/) (Enterprise WeChat) gateway platform is no longer part of Synapse core. It ships as the `wecom` Synapse Labs plugin in [NousResearch/synapse-labs-plugins](https://github.com/NousResearch/synapse-labs-plugins/tree/main/wecom), which carries the full setup guide. The same plugin serves both WeCom modes: the AI Bot WebSocket gateway (this page) and the [self-built app callback](wecom-callback.md).

## Install

```bash
synapse plugins install wecom
```

Answer yes when it asks to enable the plugin (or add `--enable`). Plugins are installed per agent; use `synapse -p <profile> plugins install wecom` for another agent. Restart the gateway afterwards so it serves the platform.

Every name stays the same: the `WECOM_*` environment variables (`WECOM_BOT_ID`, `WECOM_SECRET`, `WECOM_WEBSOCKET_URL`, `WECOM_ALLOWED_USERS`, `WECOM_HOME_CHANNEL`, `WECOM_DM_POLICY`, `WECOM_GROUP_POLICY`, ...), the `platforms.wecom` block in `config.yaml` (`extra.bot_id`, `extra.secret`, `dm_policy`, `group_policy`, `allow_from`, `groups`, ...) and the `synapse-wecom` toolset name.

:::info[Upgrading from a release that bundled WeCom]
Nothing to do for an agent whose `config.yaml` is from before the move. Every such agent that was already using WeCom (`WECOM_BOT_ID` plus `WECOM_SECRET` in its `.env`, or `platforms.wecom.extra.bot_id` in `config.yaml`) gets the plugin installed automatically from the catalog by `synapse update`, or the first time the agent runs (CLI or gateway start; this honours `security.allow_lazy_installs`). A failed attempt is retried with a backoff; `synapse update` always retries. This happens once per agent: if you later remove the plugin (`synapse plugins remove wecom`), it stays removed.

An agent that sets WeCom up after upgrading (credentials, or only `enabled: true`) gets nothing installed: Synapse Labs code is installed only when you ask, so the agent and gateway print one line naming `synapse plugins install wecom`. Run it, and answer yes when it asks to enable the plugin (the default is no; `synapse plugins enable wecom` turns it on later). The dashboard and Desktop Channels pages do not offer Synapse Labs platforms in their list of platforms to add, but once the plugin is enabled and loaded WeCom appears there and is configured like any other channel.

"From before the move" means the agent's `config.yaml` carries a schema stamp below 55 (`_config_version`), or recorded WeCom use when it reached 55. An agent with WeCom settings only in `.env` and no stamped `config.yaml` looks exactly like a new setup, so it is told the command instead: if you ran WeCom that way before upgrading, run `synapse plugins install wecom` once.
:::
