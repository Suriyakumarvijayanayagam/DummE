<p align="center"><img src="docs/banner.svg" alt="Heimdall: watch every server. Approve every fix." width="100%"></p>

<p align="center">
  <b>A self-hosted dashboard for your Linux servers, with AI agents that find problems and propose fixes. Nothing runs until you approve it.</b>
</p>

<p align="center">
  <a href="#try-it-in-30-seconds">Try the demo</a> ·
  <a href="#start-with-your-servers">Install</a> ·
  <a href="#how-it-stays-safe">Safety model</a> ·
  <a href="#screenshots">Screenshots</a>
</p>

<p align="center"><img src="docs/tour.gif" alt="A tour of Heimdall: dashboard, server, agents, report, approvals, Kubernetes and setup" width="900"></p>

## Why Heimdall

You run a handful of VPSs. Something breaks at 2 a.m.: a disk fills up, a container crash-loops, a certificate expires. Heimdall watches all of it from your laptop, and its agents do the first hour of investigation for you:

- 🛰️ **One view of every server:** CPU, memory, disk, containers, failed services, Kubernetes pods, websites and certificates
- 🤖 **Specialist agents:** containers, storage, databases, network, security and Kubernetes, plus a lead agent that writes one briefing of what matters now
- ✅ **You stay in control:** agents can only *look*. Every change is a proposed command with the reason, the risk and how to undo it, waiting for your click
- 🔒 **Local-first:** runs on your computer, talks to servers over plain SSH, no agent to install, no cloud account and no telemetry
- 🔑 **Bring your own AI:** your Anthropic API key or your existing Claude Code sign-in

## Try it in 30 seconds

No servers needed. Demo mode loads a made-up fleet with alerts, agent reports and queued fixes:

```sh
git clone https://github.com/Suriyakumarvijayanayagam/heimdall.git && cd heimdall
npm run setup   # builds the dashboard once
npm run demo    # prints a sign-in link
```

## Start with your servers

You need Node.js 24+, an SSH key that can sign in to your servers, and for the agents the [Claude Code CLI](https://docs.claude.com/en/docs/claude-code) (`npm install -g @anthropic-ai/claude-code`).

```sh
./open.sh       # starts Heimdall and opens a one-time sign-in link
```

Then open **Setup**:

1. **Add a server:** host, SSH port, user and your private key file. Heimdall shows the server's key fingerprint; add it only if it matches the server's own.
2. **Add your Anthropic API key**, or skip it if you already use Claude Code.
3. **Add websites** to check for errors and certificate expiry.

`./stop.sh` stops it. Your data lives in `~/.heimdall`.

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

| Risk | What Heimdall does |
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
npm test                    # unit tests (node:test)
cd web && npm run build     # rebuild the dashboard
```

Settings live in `~/.heimdall/config.json`. Set `OPS_HOME` for another folder and `OPS_PORT` for another port.

## Name

Named after Heimdallr, the ever-watchful guardian of the rainbow bridge in Norse mythology. Not affiliated with any film or comic.

## License

MIT
