// Demo mode: a made-up fleet so you can try Heimdall (and take screenshots) without any servers.
// Fills ~/.heimdall-demo with 24 hours of readings, alerts, agent reports and queued fixes,
// then starts the dashboard with SSH collection and AI agents switched off.
import { rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const home = process.env.OPS_HOME || path.join(homedir(), '.heimdall-demo');
rmSync(home, { recursive: true, force: true }); mkdirSync(home, { recursive: true });
// Documentation-only addresses (RFC 5737), so nothing here points at a real machine.
const servers = [
  { id: 'web-1', name: 'Web frontend', host: '192.0.2.10', port: 22, user: 'deploy' },
  { id: 'api-1', name: 'API server', host: '192.0.2.11', port: 22, user: 'deploy' },
  { id: 'db-1', name: 'Database', host: '192.0.2.20', port: 22, user: 'root' },
  { id: 'k8s-1', name: 'Kubernetes control plane', host: '198.51.100.5', port: 22, user: 'root', k8s: true },
  { id: 'edge-1', name: 'Edge proxy', host: '198.51.100.9', port: 2222, user: 'root' },
];
writeFileSync(path.join(home, 'config.json'), JSON.stringify({ servers, sites: ['https://shop.example.com', 'https://api.example.com', 'https://status.example.com'] }, null, 2));
process.env.OPS_HOME = home;
const { openDb, rules, applyAlerts, propose, agents } = await import('../lib.mjs');
const db = openDb(), now = Date.now(), H = 36e5;

const ct = (name, image, state = 'running', status = 'Up 3 days') => ({ name, image, state, status, swarm: false });
const base = { os: 'Ubuntu 24.04.1 LTS', uptime: 41 * 86400, swapPct: 2, inodePct: 9, failedUnits: [], nodes: [], pods: [] };
const shape = {
  'web-1': { cores: 4, memGb: 8, cpu: [28, 12], mem: [52, 6], disk: 47, containers: [ct('nginx', 'nginx:1.27'), ct('shop-web', 'ghcr.io/example/shop:2.4.1'), ct('shop-worker', 'ghcr.io/example/shop:2.4.1', 'restarting', 'Restarting (1) 12 seconds ago')] },
  'api-1': { cores: 8, memGb: 16, cpu: [41, 18], mem: [71, 8], disk: 63, containers: [ct('api', 'ghcr.io/example/api:5.0.3'), ct('redis', 'redis:7-alpine', 'running', 'Up 3 days (healthy)'), ct('queue', 'rabbitmq:3.13', 'running', 'Up 2 hours (unhealthy)')] },
  'db-1': { cores: 8, memGb: 32, cpu: [22, 9], mem: [83, 4], disk: 88, containers: [ct('postgres', 'postgres:16', 'running', 'Up 9 days (healthy)'), ct('pgbackrest', 'pgbackrest:2.53', 'exited', 'Exited (1) 6 hours ago')] },
  'k8s-1': { cores: 4, memGb: 8, cpu: [35, 15], mem: [64, 7], disk: 55, containers: [], k8s: true },
  'edge-1': { cores: 2, memGb: 2, cpu: [12, 6], mem: [44, 5], disk: 31, containers: [ct('traefik', 'traefik:v3.2'), ct('crowdsec', 'crowdsecurity/crowdsec:v1.6')] },
};
const wave = (t, [mid, amp], phase) => Math.max(2, Math.min(99, mid + amp * Math.sin(t / (3 * H) + phase) + amp * .35 * Math.sin(t / (37 * 6e4) + phase * 3)));
servers.forEach((s, i) => {
  const x = shape[s.id];
  for (let t = now - 24 * H; t <= now; t += 3 * 6e4) db.prepare('INSERT INTO metric VALUES(?,?,?,?,?)').run(t, s.id, wave(t, x.cpu, i), wave(t, x.mem, i + 1), x.disk + (t - now) / (24 * H) * (s.id === 'db-1' ? 3 : .4));
  const d = { ...base, cores: x.cores, load: x.cpu[0] * x.cores / 100, loadPct: wave(now, x.cpu, i), memTotal: x.memGb * 1048576, memPct: wave(now, x.mem, i + 1), diskPct: x.disk, diskFree: Math.round((100 - x.disk) * 2.4 * 1048576), containers: x.containers, okTs: now };
  d.memAvail = d.memTotal * (1 - d.memPct / 100);
  if (s.id === 'api-1') d.failedUnits = ['certbot-renew.service'];
  if (x.k8s) {
    d.nodes = [{ name: 'k8s-1', status: 'Ready', version: 'v1.31.4' }, { name: 'k8s-2', status: 'Ready', version: 'v1.31.4' }];
    d.pods = [['kube-system', 'coredns-7c65d6cfc9-x2k8v', '1/1', 'Running', 0], ['kube-system', 'metrics-server-6f4c6b9f5d-9qz7m', '1/1', 'Running', 1], ['shop', 'checkout-6d9f7b8c4-hx2lp', '1/1', 'Running', 0], ['shop', 'checkout-6d9f7b8c4-p8w4n', '0/1', 'CrashLoopBackOff', 14], ['shop', 'search-5b7c9d6f8-l4kq2', '1/1', 'Running', 2]].map(([ns, name, ready, status, restarts]) => ({ ns, name, ready, status, restarts }));
  }
  db.prepare('INSERT OR REPLACE INTO snapshot VALUES(?,?,?)').run(s.id, now, JSON.stringify(d));
  applyAlerts(db, s.id, rules(s.id, d), now - (i + 1) * 17 * 6e4);
});
const sites = [{ url: 'https://shop.example.com', ok: true, code: 200, ms: 182, certDays: 64 }, { url: 'https://api.example.com', ok: true, code: 200, ms: 95, certDays: 9 }, { url: 'https://status.example.com', ok: true, code: 200, ms: 240, certDays: 81 }];
db.prepare('INSERT OR REPLACE INTO snapshot VALUES(?,?,?)').run('sites', now, JSON.stringify({ sites }));
applyAlerts(db, 'sites', rules('sites', { sites }), now - 40 * 6e4);

const report = (agent, verdict, headline, findings, ago) => db.prepare("INSERT INTO report(id,agent,status,verdict,headline,findings,checked,steps,started,finished,cost) VALUES(?,?,'done',?,?,?,?,?,?,?,?)")
  .run(`demo-${agent}`, agent, verdict, headline, JSON.stringify(findings), 'Fleet status, container logs, disk usage and SSH settings on every server.', JSON.stringify(['fleet status', 'inspect containers', 'inspect container logs']), now - ago - 9e4, now - ago, .04);
const f = (severity, server, title, evidence, next) => ({ severity, server, title, evidence, next });
report('lead', 'attention', 'Two things need you today: the database disk fills in about 4 days, and shop-worker is crash-looping after the 2.4.1 deploy.', [
  f('critical', 'db-1', 'Database disk 88% full and growing 3% a day', 'Postgres WAL directory is 41 GB; backups to pgbackrest stopped 6 hours ago.', 'Fix the backup job first, then WAL is recycled.'),
  f('warning', 'web-1', 'shop-worker crash-loops since the 2.4.1 deploy', 'Logs: "REDIS_URL is not set". The 2.4.0 image did not need it.', 'Approve the queued restart after adding REDIS_URL.'),
  f('warning', 'sites', 'Certificate for api.example.com expires in 9 days', 'certbot-renew.service failed on api-1.', 'Check the queued renewal.')], 12 * 6e4);
report('containers', 'attention', 'One crash loop and one unhealthy queue; everything else is up.', [f('warning', 'web-1', 'shop-worker restarting every 12 seconds', 'KeyError: REDIS_URL at startup.', 'Add REDIS_URL to the compose file.'), f('info', 'api-1', 'rabbitmq health check flapping', '3 failed checks in 2 hours, memory 61%.', 'Watch; no action yet.')], 15 * 6e4);
report('storage', 'critical', 'db-1 runs out of disk in about 4 days at the current rate.', [f('critical', 'db-1', 'pg_wal is 41 GB', 'du -sh /var/lib/postgresql/16/main/pg_wal', 'Repair pgbackrest so WAL can be archived and recycled.')], 18 * 6e4);
report('security', 'healthy', 'SSH is key-only everywhere and no admin ports are open to the internet.', [f('info', 'edge-1', '1,204 failed SSH logins today', 'All blocked by CrowdSec.', 'Nothing to do.')], 25 * 6e4);
report('network', 'attention', 'All sites answer; one certificate needs renewing.', [f('warning', 'api-1', 'certbot renew failing', 'Challenge on port 80 blocked by a firewall rule.', 'Approve the queued renewal after opening port 80.')], 22 * 6e4);

const agent = id => agents.find(a => a.id === id);
propose(db, { server: 'web-1', title: 'Restart shop-worker', command: 'docker restart shop-worker', reason: 'Crash-looping since the 2.4.1 deploy. Restart after REDIS_URL is added. About 5 seconds of downtime for background jobs.', rollback: 'docker restart shop-worker again; or redeploy 2.4.0.' }, agent('containers'));
propose(db, { server: 'api-1', title: 'Renew the TLS certificate', command: 'systemctl start certbot-renew.service', reason: 'api.example.com expires in 9 days; the timer run failed.', rollback: 'Nothing to undo; the old certificate stays in place if renewal fails.' }, agent('network'));
propose(db, { server: 'db-1', title: 'Remove old Docker images', command: 'docker image prune -a --filter until=720h -f', reason: 'Frees about 6 GB on the fullest disk while the backup job is fixed.', rollback: 'Cannot be undone; images would be pulled again when needed.' }, agent('storage'));
for (const [ago, who, event, server, detail] of [[3, 'you', 'run report', 'all', ''], [12, 'lead', 'read', 'db-1', 'disk_usage'], [14, 'containers', 'propose', 'web-1', 'Restart shop-worker'], [20, 'network', 'propose', 'api-1', 'Renew the TLS certificate'], [55, 'you', 'approve', 'edge-1', 'Reload Traefik: systemctl reload traefik'], [56, 'system', 'done', 'edge-1', 'Reload Traefik (exit 0)']])
  db.prepare('INSERT INTO audit VALUES(?,?,?,?,?)').run(now - ago * 6e4, who, event, server, detail);

console.log(`Demo data written to ${home}`);
if (!process.argv.includes('--seed-only')) {
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(root, 'server.mjs')], { stdio: 'inherit', env: { ...process.env, OPS_HOME: home, OPS_DEMO: '1' } });
}
