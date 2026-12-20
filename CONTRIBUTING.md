# Contributing

Thanks for helping. Small, focused pull requests get merged fastest.

## Run it locally

```sh
npm run setup   # builds the dashboard (web/)
npm run demo    # fake servers, no SSH needed
npm test
```

You need Node.js 24 or later.

## Where things are

| Path | What it does |
|---|---|
| `server.mjs` | Local web server, sign-in, approvals, setup API |
| `lib.mjs` | Config, SSH, collection, alert rules, database |
| `mcp.mjs` | The read-only tools agents get (MCP over stdio) |
| `agents.json`, `agent/prompt.md` | Agent definitions and their instructions |
| `web/src` | React dashboard |
| `desktop/` | Electron app for macOS and Windows |

## Rules for changes

- Agents must never get a way to run commands. New tools in `mcp.mjs` are read-only.
- Anything that changes a server goes through `propose` and the approval queue.
- Add a test in `ops.test.mjs` for new logic, especially input validation.
- No new runtime dependencies on the server side without a good reason.

## Reporting bugs

Open an issue with the steps to reproduce. For security problems, see [SECURITY.md](SECURITY.md).
