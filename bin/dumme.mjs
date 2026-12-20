#!/usr/bin/env node
// dumme: start the dashboard (default), the demo, or stop a running one.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const [cmd = 'start'] = process.argv.slice(2);
const home = process.env.OPS_HOME || path.join(homedir(), '.dumme');
const fail = m => { console.error(m); process.exit(1); };

if (['-v', '--version', 'version'].includes(cmd)) { console.log(version); process.exit(0); }
if (['-h', '--help', 'help'].includes(cmd) || !['start', 'demo', 'stop'].includes(cmd)) {
  console.log(`DummE ${version}: dashboard for your Linux servers, with AI agents that propose fixes you approve.

  dumme          start DummE and open it in your browser
  dumme demo     try it with made-up servers (no SSH needed)
  dumme stop     stop DummE

Data: ${home} (set OPS_HOME to change). Port: 4747 (set OPS_PORT).`);
  process.exit(cmd === 'help' || cmd.startsWith('-') ? 0 : 1);
}
if (Number(process.versions.node.split('.')[0]) < 24) fail(`DummE needs Node.js 24 or later; this is ${process.version}. Get it from https://nodejs.org`);
if (!existsSync(path.join(root, 'web/dist/index.html'))) fail('The dashboard is not built yet. Run: npm run setup');

// A server already running for this data folder only needs a new sign-in link.
const pidFile = path.join(home, 'data/pid'), pid = existsSync(pidFile) ? Number(readFileSync(pidFile, 'utf8')) : 0;
const alive = pid > 0 && (() => { try { process.kill(pid, 0); return true; } catch { return false; } })();
if (cmd === 'stop') { if (alive) { process.kill(pid, 'SIGTERM'); console.log('DummE stopped.'); } else console.log('DummE is not running.'); process.exit(0); }
if (cmd === 'start' && alive && process.platform !== 'win32') { process.kill(pid, 'SIGUSR1'); console.log('DummE is already running: opening a new sign-in link.'); process.exit(0); }

const script = cmd === 'demo' ? 'scripts/demo.mjs' : 'server.mjs';
const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(root, script)], { stdio: 'inherit' });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill(s));
child.on('exit', code => process.exit(code ?? 0));
