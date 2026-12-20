<p align="center"><img src="docs/banner.png" alt="DummE: your servers, your AI, your approval" width="100%"></p>

<p align="center">
  <b>A self-hosted dashboard for your Linux servers, with AI agents that find problems and propose fixes. Nothing runs until you approve it.</b>
</p>

<p align="center">
  <a href="https://github.com/Suriyakumarvijayanayagam/DummE/actions/workflows/ci.yml"><img src="https://github.com/Suriyakumarvijayanayagam/DummE/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Suriyakumarvijayanayagam/DummE/releases/latest"><img src="https://img.shields.io/github/v/release/Suriyakumarvijayanayagam/DummE?label=download" alt="Latest release"></a>
  <a href="https://www.npmjs.com/package/dumme"><img src="https://img.shields.io/npm/v/dumme?label=npx%20dumme" alt="npm"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A524-339933" alt="Node 24 or later">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#try-it-in-30-seconds">Try the demo</a> ·
  <a href="#install">Install</a> ·
  <a href="#how-it-stays-safe">Safety model</a> ·
  <a href="#screenshots">Screenshots</a>
</p>

<p align="center"><img src="docs/tour.gif" alt="A walkthrough of DummE: switching charts, reading the lead agent's report, approving a fix, a server page, Kubernetes and light mode" width="100%"></p>

## Why DummE

You run a handful of VPSs. Something breaks at 2 a.m.: a disk fills up, a container crash-loops, a certificate expires. DummE watches all of it from your laptop, and its agents do the first hour of investigation for you:

- 🛰️ **One view of every server:** CPU, memory, disk, containers, failed services, Kubernetes pods, websites and certificates
- 🤖 **Specialist agents:** containers, storage, databases, network, security and Kubernetes, plus a lead agent that writes one briefing of what matters now
- ✅ **You stay in control:** agents can only *look*. Every change is a proposed command with the reason, the risk and how to undo it, waiting for your click
- 🔒 **Local-first:** runs on your computer, talks to servers over plain SSH, no agent to install, no cloud account and no telemetry
- 🔑 **Bring your own AI:** your Anthropic API key or your existing Claude Code sign-in

## Try it in 30 seconds

👉 **[Open the online demo](https://suriyakumarvijayanayagam.github.io/DummE/)**: click around, approve a fix, nothing to install.

Or run it on your computer. No servers needed. Demo mode loads a made-up fleet with alerts, agent reports and queued fixes:

```sh
npx dumme demo
```

## Install

Pick one:

| | How | Best for |
|---|---|---|
| 🖥️ **Desktop app** | Download for [macOS (Apple silicon)](https://github.com/Suriyakumarvijayanayagam/DummE/releases/latest/download/DummE-0.1.0-mac-arm64.dmg), [macOS (Intel)](https://github.com/Suriyakumarvijayanayagam/DummE/releases/latest/download/DummE-0.1.0-mac-x64.dmg) or [Windows](https://github.com/Suriyakumarvijayanayagam/DummE/releases/latest/download/DummE-0.1.0-windows-setup.exe) | Everyone |
| ⚡ **One command** | `npx dumme` (needs [Node.js 24+](https://nodejs.org)) | Developers |
| 🛠️ **From source** | `git clone https://github.com/Suriyakumarvijayanayagam/DummE.git && cd DummE && npm install && node bin/dumme.mjs` | Contributors |

The apps are not signed yet. On macOS, right-click the app and choose **Open** the first time. On Windows, choose **More info ▸ Run anyway**.

For the AI agents, install the [Claude Code CLI](https://docs.claude.com/en/docs/claude-code) (`npm install -g @anthropic-ai/claude-code`) and sign in, or paste an Anthropic API key in Setup.

## Start with your servers

DummE opens on **Setup** the first time:

1. **Add a server:** host, SSH port, user and your private key file. DummE shows the server's key fingerprint; add it only if it matches the server's own.
2. **Add your Anthropic API key**, or skip it if you already use Claude Code.
3. **Add websites** to check for errors and certificate expiry.

`npx dumme stop` stops it. Your data lives in `~/.dumme`, shared by the app and the command.

## Screenshots

| Dashboard | Light mode |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Dashboard in light mode](docs/screenshots/dashboard-light.png) |
| **Agent report** | **Approvals** |
| ![An agent's report with findings and next steps](docs/screenshots/agent.png) | ![Queued fixes waiting for approval](docs/screenshots/approvals.png) |
| **Server detail** | **Kubernetes** |
| ![One server's live state and history](docs/screenshots/server.png) | ![Nodes and pods](docs/screenshots/kubernetes.png) |
| **Agents** | **Setup** |
| ![All agents and their verdicts](docs/screenshots/agents.png) | ![Adding a server](docs/screenshots/setup.png) |

## How it stays safe

| Risk | What DummE does |
|---|---|
| Someone else opening the dashboard | Listens on 127.0.0.1 only, with a one-time sign-in link and a strict content security policy |
| A fake server (man in the middle) | You confirm the host key fingerprint once; after that SSH refuses any other key |
| An agent doing something harmful | Agents have no shell. They get a fixed list of read-only lookups and can only *propose* commands |
| Prompt injection from logs | Server output is labelled untrusted, and nothing it says can run without your approval |
| A command changed after you read it | Approval is bound to a hash of the exact command and expires after 30 minutes |
| A dangerous command | Commands are rated low, medium or high risk; high risk needs you to type the server's name |
| Secrets leaking into the UI or logs | Passwords, tokens and keys are masked in all output, and agents cannot propose commands that contain credentials |

Approved commands run as the SSH user you chose. Read them before approving, and use a less privileged user if you only want monitoring.

## Develop

```sh
npm install                 # also builds the dashboard
npm test                    # unit tests (node:test)
npm run site                # builds the online demo into site/
cd desktop && npm install && npm run dist   # desktop installers
```

Settings live in `~/.dumme/config.json`. Set `OPS_HOME` for another folder and `OPS_PORT` for another port.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security problems: [SECURITY.md](SECURITY.md).

## License

MIT
