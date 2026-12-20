// Builds the online demo into site/: the dashboard plus one saved state from `npm run demo`.
// It needs no server: open site/index.html from any static web host.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'site');
const home = mkdtempSync(path.join(tmpdir(), 'dumme-site-')), port = String(40000 + Math.floor(Math.random() * 20000));
const env = { ...process.env, OPS_HOME: home, OPS_PORT: port, OPS_TEST: '1', OPS_DEMO: '1' }, node = [process.execPath, '--disable-warning=ExperimentalWarning'];
execFileSync(node[0], [node[1], path.join(root, 'scripts/demo.mjs'), '--seed-only'], { env, stdio: 'inherit' });
const demo = spawn(node[0], [node[1], path.join(root, 'server.mjs')], { env, stdio: ['ignore', 'pipe', 'inherit'] });
try {
  const link = await new Promise((ok, no) => { let buf = ''; demo.stdout.on('data', d => { buf += d; const m = buf.match(/test link (http\S+)/); if (m) ok(m[1]); }); demo.on('exit', () => no(new Error('demo server stopped'))); setTimeout(() => no(new Error('no link from the demo server')), 20000); });
  const base = link.split('#')[0], code = link.split('#')[1];
  const login = await fetch(base + 'api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: base.slice(0, -1) }, body: JSON.stringify({ code }) });
  if (!login.ok) throw new Error('demo sign-in failed');
  const cookie = login.headers.get('set-cookie').split(';')[0];
  await new Promise(r => setTimeout(r, 1500)); // let alerts settle
  const state = await (await fetch(base + 'api/state', { headers: { cookie } })).json();
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', out, '--emptyOutDir'], { cwd: path.join(root, 'web'), stdio: 'inherit', env: { ...process.env, VITE_STATIC: '1' }, shell: process.platform === 'win32' });
  writeFileSync(path.join(out, 'state.json'), JSON.stringify(state));
  console.log(`Online demo built in ${out} (${state.servers.length} servers, ${state.actions.length} actions)`);
} finally { demo.kill(); setTimeout(() => rmSync(home, { recursive: true, force: true }), 500); }
