import http from 'node:http';
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync, unlinkSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import { ROOT, HOME, PRODUCT, config, saveConfig, agents, agentById, openDb, collectAll, collectOne, audit, claim, execute, expire, serverById, mask, scope, ssh, target } from './lib.mjs';
import { appendFileSync } from 'node:fs';

const db = openDb(), PORT = Number(process.env.OPS_PORT || config.port), HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
db.prepare("UPDATE action SET status='unknown',output='The dashboard stopped while this was running. Check the server before retrying.' WHERE status='running'").run();
const sessions = new Set(); let code = null, codeExp = 0;
const newCode = () => { code = randomBytes(24).toString('base64url'); codeExp = Date.now() + 120e3; return code; };
// In the desktop app (OPS_DESKTOP) the window opens the link and shows alerts; the server prints them as lines.
const DESKTOP = !!process.env.OPS_DESKTOP;
// Demo mode (npm run demo): made-up servers, so no SSH, no AI and approvals only pretend to run.
const DEMO = !!process.env.OPS_DEMO;
const OPENER = { darwin: 'open', win32: 'explorer' }[process.platform] || 'xdg-open';
const openBrowser = () => { const u = `http://127.0.0.1:${PORT}/#${newCode()}`; if (DESKTOP) return console.log(`LINK ${u}`); console.log(`Sign-in link (valid 2 minutes): ${u}`); spawn(OPENER, [u], { stdio: 'ignore' }).on('error', () => {}); };
if (DESKTOP) process.stdin.on('data', d => { if (String(d).includes('link')) openBrowser(); }).on('end', () => process.emit('SIGTERM'));
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

let collecting = null, lastRun = DEMO ? Date.now() : 0, lastError = '';
function collect() {
  if (DEMO) return Promise.resolve();
  return collecting ||= collectAll(db).then(f => { lastRun = Date.now(); lastError = ''; notify(f); }).catch(e => { lastError = e.message; console.error('collect', e.message); }).finally(() => { collecting = null; });
}
function notify(fresh) {
  const a = fresh.filter(x => x.level === 'critical' || x.level === 'serious');
  if (!config.notify || !a.length) return;
  if (DESKTOP) return console.log('NOTIFY ' + JSON.stringify(a.map(x => `${x.server}: ${x.title}`).join('\n').slice(0, 240)));
  if (process.platform !== 'darwin') return;
  spawn('/usr/bin/osascript', ['-e', 'on run argv', '-e', `display notification (item 1 of argv) with title "${PRODUCT}"`, '-e', 'end run', a.map(x => `${x.server}: ${x.title}`).join('\n').slice(0, 240)], { stdio: 'ignore' }).on('error', () => {});
}

const csp = n => `default-src 'none'; script-src 'self'; style-src 'self' 'nonce-${n}'; font-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
// Only files that exist in the build at startup can be served.
const DIST = path.join(ROOT, 'web/dist'), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
const FILES = new Map(existsSync(DIST) ? readdirSync(DIST, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && TYPES[path.extname(f.name)]).map(f => { const full = path.join(f.parentPath, f.name); return ['/' + path.relative(DIST, full), full]; }) : []);
if (!FILES.has('/index.html')) console.error('Build the interface first: cd web && npm run build');
const json = (res, c, o) => { res.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
const body = req => new Promise((ok, no) => { let s = ''; req.on('data', d => { s += d; if (s.length > 50000) { no(new Error('too large')); req.destroy(); } }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { no(new Error('bad json')); } }); });
const authed = req => { const m = /(?:^|;\s*)ops=([\w-]+)/.exec(req.headers.cookie || ''); return !!m && sessions.has(m[1]); };

function state() {
  expire(db);
  const snaps = Object.fromEntries(db.prepare('SELECT * FROM snapshot').all().map(r => [r.server, { ts: r.ts, ...JSON.parse(r.json) }]));
  return {
    now: Date.now(), lastRun, lastError, collecting: !!collecting, interval: config.intervalSeconds, sites: snaps.sites || null,
    servers: config.servers.map(s => ({ ...s, data: snaps[s.id] || null, spark: db.prepare('SELECT ts,load,mem,disk FROM metric WHERE server=? AND ts>? ORDER BY ts').all(s.id, Date.now() - 864e5).filter((_, i, a) => a.length < 160 || i % Math.ceil(a.length / 160) === 0 || i === a.length - 1) })),
    alerts: db.prepare('SELECT * FROM alert WHERE resolved IS NULL ORDER BY opened DESC').all(),
    recent: db.prepare('SELECT * FROM alert WHERE resolved IS NOT NULL ORDER BY resolved DESC LIMIT 15').all(),
    actions: db.prepare('SELECT * FROM action ORDER BY created DESC LIMIT 40').all(),
    agents: agents.map(({ brief, reads, ...a }) => ({ ...a, servers: scope(a), brief, reports: db.prepare('SELECT * FROM report WHERE agent=? ORDER BY started DESC LIMIT 6').all(a.id).map(r => ({ ...r, findings: JSON.parse(r.findings || '[]'), steps: JSON.parse(r.steps || '[]') })) })),
    audit: db.prepare('SELECT * FROM audit ORDER BY ts DESC LIMIT 80').all(),
    demo: DEMO, setup: { home: HOME.startsWith(homedir()) ? '~' + HOME.slice(homedir().length) : HOME, apiKey: !!secrets().anthropicKey, claude: existsSync(CLAUDE), siteList: config.sites },
  };
}

// --- Setup: servers, sites and the AI key, all added from the dashboard ---
const KNOWN = path.join(HOME, 'known_hosts'), SECRETS = path.join(HOME, 'secrets.json');
const secrets = () => { try { return JSON.parse(readFileSync(SECRETS, 'utf8')); } catch { return {}; } };
const run = (cmd, args, input = '') => new Promise(ok => { const p = spawn(cmd, args, { stdio: 'pipe' }); let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.on('error', e => ok({ code: -1, out, err: e.message })); p.on('close', code => ok({ code, out, err })); p.stdin.on('error', () => {}); p.stdin.end(input); });
// Host keys are trusted only after the user confirms the fingerprint we show them.
const scans = new Map();
async function scanHost(b) {
  const t = target(b), r = await run('ssh-keyscan', ['-p', String(t.port), '-T', '8', t.host]);
  const lines = r.out.split('\n').filter(l => l && !l.startsWith('#'));
  if (!lines.length) throw new Error(`No SSH answer from ${t.host}:${t.port}. Check the address, port and firewall.`);
  const fps = (await run('ssh-keygen', ['-lf', '-'], lines.join('\n') + '\n')).out.trim().split('\n').filter(Boolean);
  const token = randomUUID(); scans.set(token, { ...t, lines, exp: Date.now() + 10 * 60e3 });
  return { token, fingerprints: fps };
}
async function addServer(b) {
  const sc = scans.get(String(b.token)); scans.delete(String(b.token));
  if (!sc || sc.exp < Date.now()) throw new Error('Scan the server again, then confirm its fingerprint.');
  const t = target(b);
  if (t.host !== sc.host || t.port !== sc.port) throw new Error('The address changed after the scan. Scan again.');
  const name = String(b.name || t.host).trim().slice(0, 60) || t.host;
  let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'server';
  for (let i = 2; serverById(id); i++) id = `${id.replace(/-\d+$/, '')}-${i}`;
  const have = existsSync(KNOWN) ? readFileSync(KNOWN, 'utf8') : '';
  appendFileSync(KNOWN, sc.lines.filter(l => !have.includes(l)).map(l => l + '\n').join(''), { mode: 0o600 });
  const s = { id, name, ...t, k8s: !!b.k8s };
  const r = await ssh(s, 'echo ok', { timeout: 20000 });
  if (r.code !== 0 || !r.out.includes('ok')) throw new Error(`Connected, but SSH sign-in failed: ${mask(r.err).trim().slice(-300) || 'exit ' + r.code}. Check the user and that the key is in ~/.ssh/authorized_keys on the server.`);
  config.servers.push(s); saveConfig(); audit(db, 'you', 'add server', id, `${t.user}@${t.host}:${t.port}`);
  collectOne(db, s).catch(() => {});
  return s;
}
function removeServer(id) {
  const i = config.servers.findIndex(s => s.id === id); if (i < 0) throw new Error('unknown server');
  config.servers.splice(i, 1); saveConfig();
  db.prepare('DELETE FROM snapshot WHERE server=?').run(id); db.prepare('UPDATE alert SET resolved=? WHERE server=? AND resolved IS NULL').run(Date.now(), id);
  audit(db, 'you', 'remove server', id, '');
}
function setSites(urls) {
  const list = [...new Set(urls.map(u => String(u).trim()).filter(Boolean))];
  for (const u of list) { let x; try { x = new URL(u); } catch { throw new Error(`Not a URL: ${u}`); } if (!/^https?:$/.test(x.protocol)) throw new Error(`Use http or https: ${u}`); }
  config.sites = list.slice(0, 50); saveConfig(); audit(db, 'you', 'set sites', '', String(config.sites.length));
}
function setKey(key) {
  key = String(key || '').trim();
  // shortcut: plain file readable only by this user; move to the OS keychain in the desktop app.
  if (key && !/^sk-ant-[\w-]{20,}$/.test(key)) throw new Error('That does not look like an Anthropic API key (it starts with sk-ant-).');
  writeFileSync(SECRETS, JSON.stringify({ ...secrets(), anthropicKey: key || undefined }), { mode: 0o600 });
  audit(db, 'you', key ? 'set API key' : 'remove API key', '', '');
}

// --- Agents: Claude Code headless, no shell, no files, only the ops MCP tools ---
const workdir = mkdtempSync(path.join(tmpdir(), 'ops-agent-'));
// The Claude Code CLI runs the agents: OPS_CLAUDE, else `claude` on PATH.
const CLAUDE = process.env.OPS_CLAUDE || (process.env.PATH || '').split(path.delimiter).map(d => path.join(d, process.platform === 'win32' ? 'claude.exe' : 'claude')).find(existsSync) || 'claude';
const BASE = readFileSync(path.join(ROOT, 'agent/prompt.md'), 'utf8');
function runClaude({ agent, report = '', text, sessionArgs, onEvent, minutes = 6 }) {
  const mcpFile = path.join(workdir, randomUUID() + '.json');
  writeFileSync(mcpFile, JSON.stringify({ mcpServers: { ops: { command: process.execPath, args: ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'mcp.mjs')], env: { OPS_AGENT: agent.id, OPS_REPORT: report, OPS_HOME: HOME, ...(process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}) } } } }), { mode: 0o600 });
  const system = `${BASE}\nYou are the "${agent.name}" agent. Servers in scope: ${scope(agent).join(', ') || 'none yet'}. Focus: ${agent.brief}${report ? '\nThis is a report run. Be efficient: about 12 lookups at most. Queue a fix only if it is safe, small and well evidenced. Finish by calling submit_report once. Say nothing else.' : ''}`;
  const model = report ? (config.reportModel || config.model) : config.model;
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--restricted', '--tools', '', '--strict-mcp-config', '--mcp-config', mcpFile,
    '--allowedTools', 'mcp__ops', '--permission-mode', 'dontAsk', '--permission-prompts', 'none', '--disable-slash-commands', '--system-prompt', system, ...sessionArgs, ...(model ? ['--model', model] : [])];
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE$|CLAUDE_CODE_)/.test(k)));
  if (secrets().anthropicKey) env.ANTHROPIC_API_KEY = secrets().anthropicKey;
  const p = spawn(CLAUDE, args, { cwd: workdir, env, stdio: 'pipe' });
  const timer = setTimeout(() => p.kill('SIGTERM'), minutes * 60e3);
  let buf = '', err = '', result = null, closed = false;
  p.stdout.on('data', d => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; }
      if (m.type === 'stream_event' && m.event?.delta?.type === 'text_delta') onEvent('text', { text: m.event.delta.text });
      else if (m.type === 'assistant') { for (const b of m.message?.content || []) if (b.type === 'tool_use') onEvent('tool', { name: b.name.replace('mcp__ops__', ''), server: b.input?.server || '', what: [b.input?.what || b.input?.title, b.input?.name].filter(Boolean).join(' ') }); }
      else if (m.type === 'result') result = m;
    }
  });
  p.stderr.on('data', d => { if (err.length < 4000) err += d; });
  p.on('error', e => { err = e.message; });
  const end = c => { if (closed) return; closed = true; clearTimeout(timer); try { unlinkSync(mcpFile); } catch {} onEvent('end', { ok: !!result && !result.is_error, cost: result?.total_cost_usd || 0, error: result?.is_error ? mask(String(result.result || result.subtype)).slice(0, 400) : result ? '' : mask(err).trim().slice(-400) || (p.killed ? 'Stopped.' : `The agent stopped (exit ${c}).`) }); };
  p.on('close', end); p.on('error', () => end(-1));
  p.stdin.on('error', () => {}); p.stdin.end(text);
  return p;
}

// Follow-up chat with one agent
const chats = new Map(); const chatBusy = new Set();
function chat(res, agent, text, session) {
  const resume = session && chats.get(session) === agent.id, id = resume ? session : randomUUID();
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
  const emit = (type, o = {}) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify({ type, ...o })}\n\n`); };
  audit(db, 'you', 'ask', agent.id, text); chatBusy.add(agent.id);
  const last = resume ? null : db.prepare("SELECT verdict,headline,findings,finished FROM report WHERE agent=? AND status='done' ORDER BY finished DESC LIMIT 1").get(agent.id);
  const p = runClaude({ agent, text: last ? `Your latest report, for context (filed ${new Date(last.finished).toISOString()}):\n${JSON.stringify(last)}\n\nUser message:\n${text}` : text, sessionArgs: resume ? ['--resume', id] : ['--session-id', id], onEvent: (t, o) => {
    if (t !== 'end') return emit(t, o);
    chatBusy.delete(agent.id); if (o.ok) chats.set(id, agent.id); emit('done', { session: o.ok || resume ? id : null, error: o.error }); res.end();
  } });
  res.on('close', () => { if (p.exitCode === null) p.kill('SIGTERM'); });
}

// Report runs: a small queue, two at a time
db.prepare("UPDATE report SET status='failed',error='The dashboard stopped during this run.',finished=? WHERE status IN ('running','queued')").run(Date.now());
const live = new Map();
function enqueue(agent) {
  if (db.prepare("SELECT 1 FROM report WHERE agent=? AND status IN ('queued','running')").get(agent.id)) return false;
  db.prepare("INSERT INTO report(id,agent,status,steps,started) VALUES(?,?,'queued','[]',?)").run(randomUUID(), agent.id, Date.now());
  audit(db, 'you', 'run report', agent.id, ''); pump(); return true;
}
function pump() {
  while (live.size < 2) {
    // The lead summarises the others, so it waits for them.
    const q = db.prepare("SELECT * FROM report WHERE status='queued' ORDER BY started").all();
    const next = q.find(r => r.agent !== 'lead') || (live.size === 0 ? q[0] : null);
    if (!next) return;
    const agent = agentById(next.agent), steps = [];
    if (!agent) { db.prepare("UPDATE report SET status='failed',error='Unknown agent',finished=? WHERE id=?").run(Date.now(), next.id); continue; }
    db.prepare("UPDATE report SET status='running',started=? WHERE id=?").run(Date.now(), next.id);
    live.set(next.id, runClaude({ agent, report: next.id, text: 'Investigate your area now and file your report.', sessionArgs: ['--no-session-persistence'], onEvent: (t, o) => {
      if (t === 'tool') { steps.push([o.name.replaceAll('_', ' '), o.server, o.what].filter(Boolean).join(' ').slice(0, 120)); db.prepare('UPDATE report SET steps=? WHERE id=?').run(JSON.stringify(steps), next.id); }
      if (t !== 'end') return;
      const filed = !!db.prepare('SELECT verdict FROM report WHERE id=?').get(next.id)?.verdict;
      db.prepare("UPDATE report SET status=?,finished=?,error=?,cost=? WHERE id=? AND status='running'").run(filed ? 'done' : 'failed', Date.now(), filed ? '' : o.error || 'It finished without filing a report.', o.cost, next.id);
      live.delete(next.id); pump();
    } }));
  }
}

http.createServer(async (req, res) => {
  try {
    const nonce = randomBytes(16).toString('base64'); res.setHeader('content-security-policy', csp(nonce)); res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer');
    if (!HOSTS.has(req.headers.host)) return json(res, 421, { error: 'bad host' });
    const url = new URL(req.url, `http://${req.headers.host}`), p = url.pathname;
    const file = req.method === 'GET' && FILES.get(p === '/' ? '/index.html' : p);
    if (file) { const ext = path.extname(file); res.writeHead(200, { 'content-type': TYPES[ext], 'cache-control': p.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-store' }); return res.end(ext === '.html' ? readFileSync(file, 'utf8').replaceAll('__NONCE__', nonce) : readFileSync(file)); }
    if (req.method === 'POST') { if (req.headers.origin !== `http://${req.headers.host}`) return json(res, 403, { error: 'bad origin' }); if (!/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'json only' }); }
    if (req.method === 'POST' && p === '/api/login') {
      const b = await body(req);
      if (!code || Date.now() > codeExp || !same(b.code || '', code)) { console.log('sign-in rejected'); return json(res, 401, { error: 'This sign-in link expired. Run dumme again for a new one.' }); }
      code = null; console.log('signed in'); const t = randomBytes(32).toString('base64url'); sessions.add(t);
      res.setHeader('set-cookie', `ops=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800`); return json(res, 200, { ok: true });
    }
    if (!authed(req)) return json(res, 401, { error: 'Not signed in. Run dumme (or npx dumme) for a sign-in link.' });
    if (req.method === 'GET' && p === '/api/state') return json(res, 200, state());
    if (req.method !== 'POST') return json(res, 404, { error: 'not found' });
    const b = await body(req);
    if (p === '/api/refresh') { collect(); return json(res, 200, { ok: true }); }
    if (p === '/api/ack') { db.prepare('UPDATE alert SET acked=? WHERE key=?').run(b.on ? Date.now() : null, String(b.key)); return json(res, 200, { ok: true }); }
    if (p === '/api/approve') { const a = claim(db, String(b.id), String(b.hash), b.confirm); json(res, 200, { ok: true });
      if (DEMO) { db.prepare("UPDATE action SET status='done',finished=?,exit=0,output='Demo mode: nothing ran.' WHERE id=?").run(Date.now(), a.id); return; } execute(db, a).catch(e => { db.prepare("UPDATE action SET status='unknown',output=? WHERE id=? AND status='running'").run(mask(e.message), a.id); console.error('execute', e.message); }); return; }
    if (p === '/api/reject') { const r = db.prepare("UPDATE action SET status='rejected',decided=? WHERE id=? AND status='pending'").run(Date.now(), String(b.id)); if (r.changes) audit(db, 'you', 'reject', '', b.id); return json(res, 200, { ok: !!r.changes }); }
    if (DEMO && /^\/api\/(run|chat|setup\/)/.test(p)) return json(res, 400, { error: 'Demo mode: agents and setup are off. To use your own servers, run npx dumme.' });
    if (p === '/api/run') { const list = b.agent === 'all' ? agents : [agentById(String(b.agent))]; if (!list[0]) return json(res, 400, { error: 'unknown agent' }); return json(res, 200, { queued: list.filter(enqueue).length }); }
    if (p === '/api/cancel') { const r = db.prepare("SELECT id,status FROM report WHERE agent=? AND status IN ('queued','running')").get(String(b.agent)); if (r?.status === 'queued') db.prepare("UPDATE report SET status='failed',error='Cancelled.',finished=? WHERE id=?").run(Date.now(), r.id); else if (r) live.get(r.id)?.kill('SIGTERM'); return json(res, 200, { ok: true }); }
    if (p === '/api/chat') { const agent = agentById(String(b.agent)); if (!agent) return json(res, 400, { error: 'unknown agent' }); if (chatBusy.has(agent.id) || chatBusy.size >= 2) return json(res, 409, { error: 'An agent is still answering. Wait for it to finish.' }); const t = String(b.text || '').trim(); if (!t || t.length > 8000) return json(res, 400, { error: 'Enter a message under 8,000 characters.' }); return chat(res, agent, t, b.session); }
    if (p === '/api/setup/scan') return json(res, 200, await scanHost(b));
    if (p === '/api/setup/add') { const s = await addServer(b); return json(res, 200, { ok: true, id: s.id }); }
    if (p === '/api/setup/remove') { removeServer(String(b.id)); return json(res, 200, { ok: true }); }
    if (p === '/api/setup/sites') { setSites(Array.isArray(b.sites) ? b.sites : []); return json(res, 200, { ok: true }); }
    if (p === '/api/setup/key') { setKey(b.key); return json(res, 200, { ok: true }); }
    json(res, 404, { error: 'not found' });
  } catch (e) { if (!res.headersSent) json(res, 400, { error: e.message }); else res.end(); }
}).on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use. ${PRODUCT} may already be running: run dumme to sign in.` : e.message); process.exit(1); })
  .listen(PORT, '127.0.0.1', () => { console.log(`${PRODUCT} on http://127.0.0.1:${PORT} (this computer only)`); if (process.env.OPS_TEST) console.log(`test link http://127.0.0.1:${PORT}/#${newCode()}`); else { writeFileSync(path.join(HOME, 'data/pid'), String(process.pid)); if (!process.env.OPS_NO_OPEN) openBrowser(); } collect(); });
setInterval(collect, config.intervalSeconds * 1000);
// dumme (and ./open.sh) send SIGUSR1 to get a fresh one-time sign-in link.
if (process.platform !== 'win32') process.on('SIGUSR1', openBrowser); for (const g of ['SIGTERM', 'SIGINT']) process.on(g, () => { for (const p of live.values()) p.kill('SIGTERM'); process.exit(0); });
