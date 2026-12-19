---
sidebar_position: 8
title: "Backup & Transfer"
description: "Back up your whole agent, or copy your agents into your Synapse Cloud machine, from Settings"
---

# Backup & Transfer

**Settings ▸ Backup & Transfer** in Synapse Desktop (and the Webapp) does two things:

- **Back up** saves your whole agent to one file.
- **Transfer to Synapse Cloud** copies this computer's agents into your Synapse Cloud machine, beside the agents already there. You can undo it.

On a Webapp that Synapse Cloud itself serves, the section is called **Backup** and has only the backup. That tab already is a cloud agent.

## Back up

**Back up** runs [`synapse backup`](../reference/cli-commands.md#synapse-backup) on the agent Settings is showing, then asks where to save the zip. The zip holds the whole Synapse home: every agent, memory, persona, skills, conversations, scheduled jobs, settings, and your keys and logins (`.env`, `auth.json`). Keep it private. To restore it, run `synapse import <zip>`.

## Transfer to Synapse Cloud

**Why move to Synapse Cloud?** The section opens with the short answer:

- Always on: your agents keep working, answering and running scheduled jobs when this computer is asleep or off.
- Seamless on the mobile app: chat with the same agents, history included, from your phone.
- Same agents everywhere: Desktop, web and mobile all talk to one place.
- Your computer stays as it is: the transfer copies your agents, it doesn't move them away.

1. Sign in to Nous Portal if the section asks you to. It then lists your Synapse Cloud machines.
2. Pick the cloud machine.
3. **Agents to copy** lists every agent (profile) on this computer, by its display name, all ticked. Untick any you want to leave here.
4. An agent whose name the cloud machine already uses gets a rename field, filled in with a free name: `<name>-<this computer>`, and for your default agent its display name (the cloud machine always has its own `default`). **Copy** stays off until every chosen name is free on the cloud machine and used only once.
5. Click **Copy N agents to &lt;cloud&gt;**.

Synapse checks the cloud machine can receive agents side by side (an older one says it needs a Synapse update, and is never replaced instead), packs the chosen agents on this computer, copies the pack a few megabytes at a time, and the cloud machine adds each one as a **new** agent under the name you chose. Nothing on the cloud machine is replaced or merged into, and nothing on this computer changes. The cloud machine checks each name again as it adds it: if another agent took the name meanwhile, that one agent is not added (nothing of it is written) and the done screen says so; the others still arrive.

**What comes with each agent:** its memory, persona (SOUL.md), skills, chats (its own `state.db`, copied consistently even while it is in use), scheduled jobs, settings and its API keys (`.env`). The cloud machine's own Nous sign-in, Tool Gateway and Synapse settings are never overwritten: those `.env` names are dropped from the copy.

**What stays here:** sign-ins (`auth.json`, OAuth logins). A sign-in's refresh token can be used only once, so a copy would break the sign-in on this computer. The done screen lists the providers each copied agent was signed in to, so you can sign in again on the cloud machine. Logs, caches and this computer's own machine state never come either.

**Messaging bots** (Telegram, Discord, Slack…) come with their tokens and settings, but switched off on the new agents: a bot token can only be used by one running Synapse at a time, so this computer keeps answering. When you're ready, switch each one over on the **Messaging** page: off here, on there.

**Scheduled jobs** arrive paused on the new agents, so each keeps running on this computer only. When you're ready, pause it here and resume it on the cloud machine. The cloud machine's own agents keep their bots and jobs as they are.

The cloud machine's running gateway starts serving each new agent as soon as it is added; it is not restarted.

**Undo** on the done screen removes exactly the agents this transfer added, and nothing else on the cloud machine. An agent you deleted and made again under the same name since is kept.

**One import at a time:** the cloud machine keeps a record of its own imports in its `backups/` folder. While one runs (a copy of agents, a whole-agent replace from `synapse cloud transfer --replace`, or an undo), it refuses another. A request retried after a lost answer finds the copy it already started instead of starting a second one.

**Signing in from the Webapp:** the Webapp uses this install's own Nous Portal sign-in (Settings ▸ Providers). If the browser is on another computer, the sign-in to the cloud machine ends on an address that computer can't open; paste that address into the field the section shows to finish.

**New cloud agent** opens Nous Portal, where you create one. Synapse Desktop cannot create agents yet; `synapse cloud transfer --new` can (below).

## From the command line

On a computer with no screen, such as a VPS, `synapse cloud` does the same over SSH. It uses this install's Nous Portal sign-in. If you signed in before this command existed, sign in once more with `synapse auth add nous` and keep **Open, create and start your Synapse Cloud machines** ticked on the Connect screen.

```bash
synapse cloud list                                   # your Synapse Cloud agents
synapse cloud transfer                               # pick a cloud machine, copy every agent into it
synapse cloud transfer --agent my-cloud              # copy every agent into this one
synapse cloud transfer --agent my-cloud --only work --only default=laptop   # only these, default renamed
synapse cloud transfer --new my-cloud                # create a cloud agent and copy into it
synapse cloud undo --agent my-cloud --transfer <id>  # remove the agents that transfer added
```

It lists each agent and the name it gets, and asks before copying. In a terminal, an agent whose name the cloud machine already uses is asked for a new name, with a free suggestion as the default. With `--yes` (or without a terminal) such a collision is refused until you name it with `--only NAME=NEWNAME`. When it finishes it prints where the agents went, which bots it switched off and jobs it paused, the sign-ins to redo on the cloud machine, and the exact `synapse cloud undo --transfer` line. If the cloud machine stops answering after the copy was sent, it prints `The transfer stopped: ... It may still have added agents.` and the same undo line all the same: the command chose the run's id before sending, so the undo finds that copy (and does nothing if it never arrived).

### Replacing the whole cloud agent

`synapse cloud transfer --replace` is the older transfer: it replaces the whole cloud agent with this Synapse ([`synapse import --keep-host`](../reference/cli-commands.md#--keep-host-replace-an-agent-but-keep-its-hosts-setup)), keeping the cloud agent's Nous sign-in, model and provider, Synapse Cloud tools and scheduler settings. The cloud agent backs itself up first and the command prints `synapse cloud undo --agent <agent> --archive <undo point>`. Desktop no longer offers it.

To do it by hand instead:
```bash
synapse backup -o my-agent.zip                 # on this computer
# copy my-agent.zip to the cloud agent, then on it:
synapse import my-agent.zip --keep-host        # prints the undo point
synapse import <undo point> --force --keep-host   # undo
```
