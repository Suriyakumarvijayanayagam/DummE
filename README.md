# Fleetwarden

A dashboard for your own Linux servers, with AI agents that look into problems and **suggest** fixes. Nothing changes on a server until you approve it.

- **Local-first.** It runs on your computer and talks to your servers over SSH. No cloud account and no telemetry. Your data stays in `~/.fleetwarden`.
- **Your AI key.** Agents use the Claude Code CLI with your own Anthropic API key, or your existing Claude sign-in.
- **Approval-gated.** Agents can only run a fixed list of read-only lookups. To change anything they queue a command, and you approve or reject it in the dashboard. High-risk commands need you to type the server name.

## What you get

- Live CPU, memory, disk, containers, failed services and Kubernetes pods for every server
- Alerts for full disks, crash-looping containers, failed services, down sites and expiring certificates
- Specialist agents (containers, storage, databases, network, security, Kubernetes) and a lead agent that writes one briefing
- An approval queue and a full audit log

## Requirements

- Node.js 24 or newer
- `ssh`, `ssh-keyscan` and `ssh-keygen` (built into macOS, Linux and Windows 10+)
- An SSH key that can sign in to your servers
- For the agents: the [Claude Code CLI](https://docs.claude.com/en/docs/claude-code) (`npm install -g @anthropic-ai/claude-code`)

## Start

```sh
git clone <this repo> fleetwarden && cd fleetwarden
npm run setup      # builds the dashboard once
./open.sh          # starts it and opens a one-time sign-in link
```

Then open **Setup** in the dashboard:

1. **Add a server:** its host, SSH port, user and the private key file on your computer. Fleetwarden shows the server's key fingerprint. Add it only if the fingerprint matches the server's own.
2. **Add your Anthropic API key** (optional if you already use Claude Code).
3. **Add websites** to check for errors and certificate expiry.

`./stop.sh` stops it.

## How it stays safe

| Risk | What Fleetwarden does |
|---|---|
| Someone else opening the dashboard | Listens on 127.0.0.1 only, with a one-time sign-in link and a strict content security policy |
| A fake server (man in the middle) | You confirm the host key fingerprint once; after that SSH refuses any other key |
| An agent doing something harmful | Agents have no shell. They get fixed read-only lookups and can only *propose* commands |
| Prompt injection from logs | Server output is labelled untrusted, and agents cannot act on it without your approval |
| A command changed after you read it | Approval is bound to a hash of the exact command and expires after 30 minutes |
| Secrets leaking into the UI or logs | Passwords, tokens and keys are masked in all output. Agents cannot propose commands that contain credentials |

Commands you approve run on your server as the SSH user you chose. Read them before approving. Use a less privileged user if you only want monitoring.

## Develop

```sh
npm test            # unit tests (node:test)
cd web && npm run build
```

Settings live in `~/.fleetwarden/config.json`. Set `OPS_HOME` to use another folder and `OPS_PORT` for another port.

## License

MIT
