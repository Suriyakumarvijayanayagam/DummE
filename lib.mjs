import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, chmodSync, readdirSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const PRODUCT = 'Fleetwarden';
// ROOT holds the code; HOME holds the user's config, notes, known_hosts and data, never the code folder.
export const ROOT = path.dirname(fileURLToPath(import.meta.url));
export const HOME = process.env.OPS_HOME || path.join(homedir(), '.fleetwarden');
const SSH = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'OpenSSH', 'ssh.exe') : '/usr/bin/ssh';
const DEFAULTS = { port: 4747, intervalSeconds: 180, historyDays: 14, notify: true, model: '', reportModel: '', ignoreUnits: [], servers: [], sites: [] };
for (const d of [HOME, path.join(HOME, 'data'), path.join(HOME, 'notes')]) mkdirSync(d, { recursive: true, mode: 0o700 });
const CONFIG = path.join(HOME, 'config.json');
export const config = { ...DEFAULTS, ...(existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8')) : {}) };
export const saveConfig = () => writeFileSync(CONFIG, JSON.stringify(config, null, 2), { mode: 0o600 });
// Agents ship with the code; "servers": ["*"] means every server the user adds.
export const agents = JSON.parse(readFileSync(existsSync(path.join(HOME, 'agents.json')) ? path.join(HOME, 'agents.json') : path.join(ROOT, 'agents.json'), 'utf8'));
export const agentById = id => agents.find(a => a.id === id);
export const serverById = id => config.servers.find(s => s.id === id);
export const scope = agent => agent.servers.includes('*') ? config.servers.map(s => s.id) : agent.servers;
export const inScope = (agent, id) => scope(agent).includes(id);

export function openDb(file = process.env.OPS_DB || path.join(HOME, 'data', 'ops.db')) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS snapshot(server TEXT PRIMARY KEY, ts INTEGER, json TEXT);
  CREATE TABLE IF NOT EXISTS metric(ts INTEGER, server TEXT, load REAL, mem REAL, disk REAL);
  CREATE INDEX IF NOT EXISTS metric_i ON metric(server, ts);
  CREATE TABLE IF NOT EXISTS alert(key TEXT PRIMARY KEY, server TEXT, level TEXT, title TEXT, detail TEXT, opened INTEGER, seen INTEGER, resolved INTEGER, acked INTEGER);
  CREATE TABLE IF NOT EXISTS action(id TEXT PRIMARY KEY, kind TEXT, server TEXT, title TEXT, command TEXT, reason TEXT, rollback TEXT, risk TEXT, hash TEXT, status TEXT, created INTEGER, decided INTEGER, finished INTEGER, exit INTEGER, output TEXT);
  CREATE TABLE IF NOT EXISTS audit(ts INTEGER, who TEXT, event TEXT, server TEXT, detail TEXT);`);
  db.exec(`CREATE TABLE IF NOT EXISTS report(id TEXT PRIMARY KEY, agent TEXT, status TEXT, verdict TEXT, headline TEXT, findings TEXT, checked TEXT, steps TEXT, started INTEGER, finished INTEGER, error TEXT, cost REAL);
  CREATE INDEX IF NOT EXISTS report_i ON report(agent, started);`);
  try { db.exec('ALTER TABLE action ADD COLUMN agent TEXT'); } catch {}
  if (file !== ':memory:') chmodSync(file, 0o600);
  return db;
}
export const audit = (db, who, event, server, detail) =>
  db.prepare('INSERT INTO audit VALUES(?,?,?,?,?)').run(Date.now(), who, event, server || '', mask(String(detail || '')).slice(0, 2000));

export function mask(s) {
  return String(s)
    .replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[masked key]')
    .replace(/([a-z][a-z0-9+.-]*:\/\/[^\s:@\/]*):[^\s@\/]+@/gi, '$1:***@')
    .replace(/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g, '[masked token]')
    .replace(/\b(Bearer|Basic)\s+[\w.+\/=-]{8,}/gi, '$1 ***')
    .replace(/\b(sk|pk|ghp|gho|glpat|xox[abps]|AKIA)[-_]?[A-Za-z0-9_-]{16,}/g, '[masked token]')
    .replace(/(["']?[\w.-]*(?:passw(?:or)?d|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credential)[\w.-]*["']?\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;}&]+)/gi, '$1***');
}

export function ssh(server, script, { timeout = 60000, max = 400000 } = {}) {
  const s = typeof server === 'string' ? serverById(server) : server;
  if (!s) return Promise.resolve({ code: -1, out: '', err: 'unknown server' });
  return new Promise(resolve => {
    const p = spawn(SSH, ['-p', String(s.port), '-i', s.key || path.join(homedir(), '.ssh/id_ed25519'),
      '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes', '-o', 'PasswordAuthentication=no', '-o', 'KbdInteractiveAuthentication=no',
      '-o', 'ForwardAgent=no', '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=15', '-o', 'StrictHostKeyChecking=yes',
      '-o', `UserKnownHostsFile="${path.join(HOME, 'known_hosts')}"`, '-l', s.user || 'root', '--', s.host, 'bash -s'], { stdio: 'pipe' });
    let out = '', err = '', timedOut = false;
    const t = setTimeout(() => { timedOut = true; p.kill('SIGKILL'); }, timeout);
    p.stdout.on('data', d => { if (out.length < max) out += d; });
    p.stderr.on('data', d => { if (err.length < 20000) err += d; });
    p.on('error', e => { clearTimeout(t); resolve({ code: -1, out, err: e.message }); });
    p.on('close', code => { clearTimeout(t); resolve({ code: timedOut ? -2 : code, out, err: timedOut ? 'timed out; the command may still be running on the server' : err }); });
    p.stdin.on('error', () => {}); p.stdin.end(script + '\n');
  });
}

// Validates what the user typed for a new server before any SSH command sees it.
const HOST = /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$|^[0-9A-Fa-f:]{2,39}$/, USER = /^[A-Za-z_][A-Za-z0-9_.-]{0,31}$/;
export function target(b) {
  const host = String(b.host || '').trim(), port = b.port == null || b.port === '' ? 22 : Number(b.port), user = String(b.user || 'root').trim();
  if (!HOST.test(host)) throw new Error('Enter a host name or IP address.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port must be 1 to 65535.');
  if (!USER.test(user)) throw new Error('Enter a valid SSH user name.');
  const key = path.resolve(String(b.key || '~/.ssh/id_ed25519').trim().replace(/^~(?=$|[\\/])/, homedir()));
  if (!existsSync(key)) throw new Error(`No key file at ${key}. Use the private key whose public half is on the server.`);
  return { host, port, user, key };
}

const COLLECT = `
echo @sys; echo "cores=$(nproc)"; echo "load=$(cut -d' ' -f1 /proc/loadavg)"; echo "uptime=$(cut -d. -f1 /proc/uptime)"
awk '/^MemTotal|^MemAvailable|^SwapTotal|^SwapFree/{sub(":","",$1);print $1"="$2}' /proc/meminfo
df -P / | awk 'NR==2{print "disk="$5+0; print "diskFree="$4}'; df -Pi / | awk 'NR==2{print "inode="$5+0}'
. /etc/os-release; echo "os=$PRETTY_NAME"
echo @units; systemctl --failed --no-legend --plain 2>/dev/null | awk '{print $1}'
echo @docker; command -v docker >/dev/null && timeout 20 docker ps -a --format '{{.Names}}\\t{{.Image}}\\t{{.State}}\\t{{.Status}}'
`;
const COLLECT_K8S = `
echo @nodes; timeout 20 kubectl get nodes --no-headers 2>/dev/null | awk '{print $1"\\t"$2"\\t"$5}'
echo @pods; timeout 20 kubectl get pods -A --no-headers 2>/dev/null | awk '{print $1"\\t"$2"\\t"$3"\\t"$4"\\t"$5}'
`;
export function parseSnapshot(text) {
  const sec = {}; let cur = '';
  for (const l of text.split('\n')) { if (/^@\w+$/.test(l)) { cur = l.slice(1); sec[cur] = []; } else if (cur && l.trim()) sec[cur].push(l); }
  const kv = Object.fromEntries((sec.sys || []).map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }));
  const n = k => Number(kv[k]);
  if (!n('cores') || !n('MemTotal')) return null;
  return {
    os: kv.os, cores: n('cores'), uptime: n('uptime'), load: n('load'), loadPct: 100 * n('load') / n('cores'),
    memTotal: n('MemTotal'), memAvail: n('MemAvailable'), memPct: 100 * (1 - n('MemAvailable') / n('MemTotal')),
    swapPct: n('SwapTotal') ? 100 * (1 - n('SwapFree') / n('SwapTotal')) : 0,
    diskPct: n('disk'), diskFree: n('diskFree'), inodePct: n('inode'),
    failedUnits: sec.units || [],
    containers: (sec.docker || []).map(l => l.split('\t')).filter(a => a[0] && a.length === 4)
      .map(([name, image, state, status]) => ({ name, image, state, status, swarm: /\.\d+\.[a-z0-9]{25}$/.test(name) }))
      .filter(c => !(c.swarm && c.state !== 'running')),
    nodes: (sec.nodes || []).map(l => { const [name, status, version] = l.split('\t'); return { name, status, version }; }),
    pods: (sec.pods || []).map(l => { const [ns, name, ready, status, restarts] = l.split('\t'); return { ns, name, ready, status, restarts: Number(restarts) || 0 }; }),
  };
}
const certDays = host => new Promise(ok => {
  const c = tls.connect({ host, port: 443, servername: host, timeout: 8000, rejectUnauthorized: false }, () => { const v = Date.parse(c.getPeerCertificate()?.valid_to); c.destroy(); ok(v ? Math.floor((v - Date.now()) / 864e5) : null); });
  c.on('error', () => ok(null)); c.on('timeout', () => { c.destroy(); ok(null); });
});
async function checkSite(url) {
  const t = Date.now();
  try {
    const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(12000) });
    await r.body?.cancel();
    const ms = Date.now() - t; return { url, ok: r.status < 500, code: r.status, ms, certDays: await certDays(new URL(url).host) };
  } catch (e) { return { url, ok: false, code: 0, ms: Date.now() - t, err: e.cause?.code || e.name }; }
}
export function rules(server, d, ignore = config.ignoreUnits) {
  const a = [], add = (k, level, title, detail = '') => a.push({ key: `${server}:${k}`, server, level, title, detail });
  if (d.error) { add('down', 'critical', 'Cannot reach server', d.error); return a; }
  if (server === 'sites') { for (const s of d.sites) { if (!s.ok) add(s.url, 'critical', `Site down: ${new URL(s.url).host}`, s.code ? `HTTP ${s.code}` : s.err); if (s.certDays != null && s.certDays < 14) add('cert:' + s.url, s.certDays < 4 ? 'critical' : 'warning', `Certificate expires in ${s.certDays} days: ${new URL(s.url).host}`); } return a; }
  if (d.diskPct >= 92) add('disk', 'critical', `Disk ${d.diskPct}% full`); else if (d.diskPct >= 80) add('disk', 'warning', `Disk ${d.diskPct}% full`);
  if (d.inodePct >= 85) add('inode', 'warning', `Inodes ${d.inodePct}% used`);
  if (d.memPct >= 94) add('mem', 'critical', `Memory ${Math.round(d.memPct)}% used`); else if (d.memPct >= 85) add('mem', 'warning', `Memory ${Math.round(d.memPct)}% used`);
  if (d.loadPct >= 150) add('load', 'warning', `Load ${Math.round(d.loadPct)}% of CPU capacity`);
  for (const u of d.failedUnits) if (!ignore.includes(u)) add('unit:' + u, 'warning', `Failed service: ${u}`);
  for (const c of d.containers) {
    if (c.state === 'restarting') add('ct:' + c.name, 'serious', `Crash-looping: ${c.name}`, c.status);
    else if (/unhealthy/.test(c.status)) add('ct:' + c.name, 'warning', `Unhealthy: ${c.name}`, c.status);
    else if (c.state === 'exited' && !/^Exited \(0\)/.test(c.status)) add('ct:' + c.name, 'warning', `Stopped: ${c.name}`, c.status);
  }
  for (const n of d.nodes) if (!/^Ready(,|$)/.test(n.status)) add('node:' + n.name, 'critical', `Node ${n.status}: ${n.name}`);
  for (const p of d.pods) {
    if (!['Running', 'Completed', 'Succeeded'].includes(p.status)) add(`pod:${p.ns}/${p.name}`, 'serious', `Pod ${p.status}: ${p.ns}/${p.name}`);
    else if (p.status === 'Running') { const [x, y] = p.ready.split('/'); if (x !== y) add(`pod:${p.ns}/${p.name}`, 'warning', `Pod not ready: ${p.ns}/${p.name}`, p.ready); }
  }
  return a;
}
export function applyAlerts(db, server, list, now = Date.now()) {
  const fresh = [];
  for (const a of list) {
    const old = db.prepare('SELECT * FROM alert WHERE key=?').get(a.key);
    if (!old || old.resolved) { fresh.push(a); db.prepare('INSERT OR REPLACE INTO alert VALUES(?,?,?,?,?,?,?,NULL,NULL)').run(a.key, a.server, a.level, a.title, a.detail, now, now); }
    else db.prepare('UPDATE alert SET level=?,title=?,detail=?,seen=?,acked=CASE WHEN level<>? THEN NULL ELSE acked END WHERE key=?').run(a.level, a.title, a.detail, now, a.level, a.key);
  }
  const keys = new Set(list.map(a => a.key));
  for (const o of db.prepare('SELECT key FROM alert WHERE server=? AND resolved IS NULL').all(server)) if (!keys.has(o.key)) db.prepare('UPDATE alert SET resolved=? WHERE key=?').run(now, o.key);
  return fresh;
}
export async function collectOne(db, s) {
  const now = Date.now();
  let r = await ssh(s, COLLECT + (s.k8s ? COLLECT_K8S : ''), { timeout: 75000 });
  let d = r.code === 0 ? parseSnapshot(r.out) : null;
  if (!d) { await new Promise(f => setTimeout(f, 4000)); r = await ssh(s, COLLECT + (s.k8s ? COLLECT_K8S : ''), { timeout: 75000 }); d = r.code === 0 ? parseSnapshot(r.out) : null; }
  if (!d) d = { error: mask(r.err || `exit ${r.code}`).trim().slice(-200) || 'no data' };
  if (s.k8s && !d.error && !d.nodes.length) d.error = undefined, d.failedUnits.push('kubernetes-api-not-answering');
  const prev = db.prepare('SELECT json FROM snapshot WHERE server=?').get(s.id);
  const store = d.error && prev ? { ...JSON.parse(prev.json), error: d.error } : d;
  db.prepare('INSERT OR REPLACE INTO snapshot VALUES(?,?,?)').run(s.id, d.error && prev ? JSON.parse(prev.json).okTs || now : now, JSON.stringify(d.error ? store : { ...d, okTs: now }));
  if (!d.error) db.prepare('INSERT INTO metric VALUES(?,?,?,?,?)').run(now, s.id, d.loadPct, d.memPct, d.diskPct);
  // An unreachable server says nothing about its other alerts: keep them open.
  if (d.error) { const open = db.prepare("SELECT key,server,level,title,detail FROM alert WHERE server=? AND resolved IS NULL AND key<>?").all(s.id, s.id + ':down'); return applyAlerts(db, s.id, [...rules(s.id, d), ...open]); }
  return applyAlerts(db, s.id, rules(s.id, d));
}
export async function collectAll(db) {
  const fresh = (await Promise.all(config.servers.map(s => collectOne(db, s)))).flat();
  const sites = await Promise.all(config.sites.map(checkSite));
  db.prepare('INSERT OR REPLACE INTO snapshot VALUES(?,?,?)').run('sites', Date.now(), JSON.stringify({ sites }));
  fresh.push(...applyAlerts(db, 'sites', rules('sites', { sites })));
  db.prepare('DELETE FROM metric WHERE ts<?').run(Date.now() - config.historyDays * 864e5);
  return fresh;
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const need = (v, what) => { if (!NAME.test(v || '')) throw new Error(`invalid ${what}`); return v; };
const lines = n => Math.min(Math.max(parseInt(n, 10) || 100, 1), 400);
// The complete list of things the agent can look at. Nothing here changes a server.
export const READS = {
  overview: () => 'uptime; free -h; df -hT -x tmpfs -x devtmpfs -x overlay; systemctl --failed --no-legend --plain',
  disk_usage: () => 'df -h /; timeout 40 nice -n19 du -xh --max-depth=1 /var /root /opt /home 2>/dev/null | sort -rh | head -25; find /var/lib/docker/containers /var/log -xdev -type f -size +200M -printf "%s %p\\n" 2>/dev/null | sort -rn | head -8',
  docker_disk: () => 'timeout 45 nice -n19 docker system df',
  processes: () => 'ps -eo pid,pcpu,pmem,etime,comm --sort=-pcpu | head -20',
  ports: () => "ss -tlnpH | awk '{print $4, $6}' | sort -u | head -80",
  containers: () => "docker ps -a --format '{{.Names}} | {{.Image}} | {{.Status}} | {{.Ports}}'",
  container_stats: () => "timeout 30 docker stats --no-stream --format '{{.Name}} cpu={{.CPUPerc}} mem={{.MemUsage}}'",
  container_state: a => `docker inspect ${need(a.name, 'name')} --format 'status={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} restarts={{.RestartCount}} started={{.State.StartedAt}} error={{.State.Error}} policy={{.HostConfig.RestartPolicy.Name}} compose={{index .Config.Labels "com.docker.compose.project.config_files"}}'`,
  container_logs: a => `docker logs --tail ${lines(a.lines)} ${need(a.name, 'name')} 2>&1 | cut -c1-600`,
  compose_projects: () => 'docker compose ls -a',
  service_status: a => `systemctl show ${need(a.name, 'name')} -p Id,ActiveState,SubState,Result,ExecMainStatus,ActiveEnterTimestamp`,
  service_logs: a => `journalctl -u ${need(a.name, 'name')} -n ${lines(a.lines)} --no-pager | cut -c1-600`,
  pg_ready: a => `docker exec ${need(a.name, 'name')} pg_isready 2>&1`,
  ssh_settings: () => "sshd -T 2>/dev/null | grep -E '^(port|permitrootlogin|passwordauthentication|pubkeyauthentication|maxauthtries) '",
  login_summary: () => "echo failed_today=$(journalctl -u ssh -u sshd --since today --no-pager 2>/dev/null | grep -ac 'Failed password'); echo accepted_7d:; journalctl -u ssh -u sshd --since '-7 days' --no-pager 2>/dev/null | grep -aoE 'Accepted (password|publickey) for [a-z0-9_-]+ from [0-9a-f.:]+' | sort | uniq -c | sort -rn | head -12",
  firewall: () => "for u in firewalld ufw fail2ban nftables; do echo $u=$(systemctl is-active $u 2>/dev/null); done; fail2ban-client status 2>/dev/null | tail -2",
  reboots: () => 'last -x reboot | head -6',
  k8s_nodes: () => 'kubectl get nodes -o wide; timeout 15 kubectl top nodes',
  k8s_pods: () => 'kubectl get pods -A -o wide',
  k8s_events: () => 'kubectl get events -A --sort-by=.lastTimestamp | tail -40',
  k8s_services: () => 'kubectl get svc,ingress -A',
  k8s_logs: a => `kubectl logs -n ${need(a.namespace, 'namespace')} ${need(a.name, 'name')} --tail=${lines(a.lines)} 2>&1 | cut -c1-600`,
};
export async function readServer(db, a, agent) {
  const s = serverById(a.server); if (!s) throw new Error('unknown server');
  if (agent && !inScope(agent, s.id)) throw new Error(`${s.id} is outside this agent's scope`);
  if (agent && !agent.reads.includes(a.what)) throw new Error(`${a.what} is outside this agent's scope`);
  if (!Object.hasOwn(READS, a.what)) throw new Error('unknown read');
  if (a.what.startsWith('k8s_') && !s.k8s) throw new Error('Kubernetes lookups only run on servers marked as Kubernetes');
  const cmd = READS[a.what](a);
  audit(db, agent?.id || 'agent', 'read', s.id, `${a.what} ${a.name || ''}`);
  const r = await ssh(s, cmd, { timeout: 70000, max: 60000 });
  return mask(r.out + (r.err ? `\n[stderr] ${r.err.slice(0, 1500)}` : '')).slice(0, 30000) || '(no output)';
}

const clip = (v, n) => mask(String(v ?? '')).slice(0, n);
export function saveReport(db, id, agent, r) {
  if (!['healthy', 'attention', 'critical'].includes(r.verdict)) throw new Error('verdict must be healthy, attention or critical');
  const findings = (Array.isArray(r.findings) ? r.findings : []).slice(0, 15).map(f => ({ severity: ['critical', 'warning', 'info'].includes(f.severity) ? f.severity : 'info', server: inScope(agent, f.server) ? f.server : '', title: clip(f.title, 160), evidence: clip(f.evidence, 900), next: clip(f.next, 500) }));
  const n = db.prepare("UPDATE report SET verdict=?,headline=?,findings=?,checked=? WHERE id=? AND agent=? AND status='running'").run(r.verdict, clip(r.headline, 240), JSON.stringify(findings), clip(r.checked, 600), id, agent.id);
  if (n.changes !== 1) throw new Error('this report is closed');
}
export function latestReports(db) {
  return agents.map(a => db.prepare("SELECT agent,verdict,headline,findings,finished FROM report WHERE agent=? AND status='done' ORDER BY finished DESC LIMIT 1").get(a.id) || { agent: a.id, verdict: 'no report yet' });
}

const DANGER = /\brm\b|\brmdir\b|\bunlink\b|prune|\brmi\b|\bdrop\b|\btruncate\b|\bdelete\b|\bmkfs|\bdd\b|\bshutdown\b|\breboot\b|\bpoweroff\b|\bhalt\b|down\b.*(-v|--volumes)|volume\s+rm|reset\s+--hard|push\s+.*(-f|--force)|iptables|nft\b|firewall|ufw|sshd|authorized_keys|passwd|useradd|userdel|usermod|chown\s+-R|chmod\s+-R|drain|cordon|\bcurl\b|\bwget\b|base64|\beval\b|\bpython|\bperl\b|\bnode\b|\|\s*(ba|z)?sh\b|\.env\b|secret|id_rsa|id_ed25519|>\s*\/|>>|\btee\b|sed\s+-i|\bkill|pkill|dnf|yum|apt|crontab|systemctl\s+(stop|disable|mask)|compose\s+(down|rm)|docker\s+(stop|rm|kill)|\$\(|`/i;
const SIMPLE = /^(docker\s+(restart|start)\s+[\w.-]+|systemctl\s+(restart|reload|start)\s+[\w.@-]+|kubectl\s+rollout\s+(restart|status)\s+[\w./ -]+)$/;
export const riskOf = cmd => SIMPLE.test(cmd.trim()) ? 'low' : DANGER.test(cmd) ? 'high' : 'medium';
export const hashOf = a => createHash('sha256').update(JSON.stringify([a.id, a.kind, a.server, a.command])).digest('hex');

export function propose(db, { kind = 'command', server, title, command, reason = '', rollback = '' }, agent) {
  if (!serverById(server)) throw new Error('unknown server');
  if (agent && !inScope(agent, server)) throw new Error(`${server} is outside this agent's scope`);
  if (db.prepare("SELECT 1 FROM action WHERE status='pending' AND server=? AND command=?").get(server, command)) throw new Error('already queued');
  if (!['command', 'note'].includes(kind)) throw new Error('bad kind');
  if (!command || command.length > 3000) throw new Error('command must be 1-3000 characters');
  // Characters that could make the displayed text differ from what runs.
  if (/[\x00-\x08\x0b-\x1f\x7f-\x9f]|\p{Cf}|\p{Zl}|\p{Zp}/u.test(command)) throw new Error('hidden or control characters are not allowed');
  if (kind === 'command' && mask(command) !== command) throw new Error('command appears to contain a credential; the user must enter those themselves');
  if (db.prepare("SELECT count(*) c FROM action WHERE status='pending'").get().c >= 20) throw new Error('too many pending actions');
  const a = { id: randomUUID(), kind, server, title: String(title || 'Action').slice(0, 140), command, reason: String(reason).slice(0, 1500), rollback: String(rollback).slice(0, 1500) };
  a.risk = kind === 'note' ? 'low' : riskOf(command); a.hash = hashOf(a);
  db.prepare('INSERT INTO action(id,kind,server,title,command,reason,rollback,risk,hash,status,created,agent) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(a.id, a.kind, a.server, a.title, a.command, a.reason, a.rollback, a.risk, a.hash, 'pending', Date.now(), agent?.id || null);
  audit(db, agent?.id || 'agent', 'propose', server, `${a.title}: ${command}`);
  return a;
}
export const EXPIRY = 30 * 60e3;
export function expire(db) { db.prepare("UPDATE action SET status='expired' WHERE status='pending' AND created<?").run(Date.now() - EXPIRY); }
// Claims a pending action exactly once, only if the text is what the user saw.
export function claim(db, id, hash, confirm) {
  expire(db);
  const a = db.prepare('SELECT * FROM action WHERE id=?').get(id);
  if (!a || a.status !== 'pending') throw new Error('This action is no longer pending.');
  if (a.hash !== hash || hashOf(a) !== hash) throw new Error('The action changed since you saw it.');
  if (a.risk === 'high' && confirm !== a.server) throw new Error(`Type "${a.server}" to confirm a high-risk action.`);
  const r = db.prepare("UPDATE action SET status='running',decided=? WHERE id=? AND status='pending'").run(Date.now(), id);
  if (r.changes !== 1) throw new Error('This action is no longer pending.');
  audit(db, 'you', 'approve', a.server, `${a.title}: ${a.command}`);
  return a;
}
export async function execute(db, a) {
  let code = 0, out = '';
  if (a.kind === 'note') { const f = noteFile(a.server); appendFileSync(f, `\n- ${new Date().toISOString().slice(0, 10)}: ${a.command.replace(/\s+/g, ' ')}\n`); out = 'Saved to server notes.'; }
  else { const r = await ssh(a.server, a.command, { timeout: 300000, max: 60000 }); code = r.code; out = mask(r.out + (r.err ? `\n[stderr] ${r.err}` : '')); }
  db.prepare('UPDATE action SET status=?,finished=?,exit=?,output=? WHERE id=?').run(code === 0 ? 'done' : 'failed', Date.now(), code, out.slice(0, 30000), a.id);
  audit(db, 'system', code === 0 ? 'done' : 'failed', a.server, `${a.title} (exit ${code})`);
  if (a.kind === 'command') await collectOne(db, serverById(a.server));
}
const noteFile = id => path.join(HOME, 'notes', `server-${id}.md`);
export function notes(id) {
  const out = []; const want = id ? [path.basename(noteFile(id))] : readdirSync(path.join(HOME, 'notes'));
  for (const f of want) try { out.push(`## ${f}\n` + readFileSync(path.join(HOME, 'notes', f), 'utf8')); } catch {}
  return mask(out.join('\n\n'));
}
