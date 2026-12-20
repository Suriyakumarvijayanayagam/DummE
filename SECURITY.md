# Security

DummE holds SSH access to your servers, so we take reports seriously.

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private
[security advisory form](../../security/advisories/new) instead.
You will get a reply within 3 working days.

Useful details: the version, what an attacker can do, and steps to reproduce.

## What counts

- Anything that lets an agent, a web page or server output run a command without your approval
- Bypassing the one-time sign-in link, the session cookie or the localhost-only binding
- Secrets (keys, tokens, passwords) shown in the UI, logs or agent prompts
- Accepting a changed SSH host key

## Design notes

- The dashboard listens on 127.0.0.1 only and needs a one-time sign-in link.
- Agents run with no shell. They get read-only lookups and can only propose commands.
- Each approval is bound to a hash of the exact command and expires after 30 minutes.
- SSH runs with `BatchMode=yes` and `StrictHostKeyChecking=yes`.

## Supported versions

Only the latest release gets security fixes.
