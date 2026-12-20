export const api = async (p, b) => { const r = await fetch(p, b === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status }); return j; };
export const ago = t => { if (!t) return 'never'; const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? s + 's ago' : s < 3600 ? Math.round(s / 60) + 'm ago' : s < 172800 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago'; };
export const RANK = { critical: 3, serious: 2, warning: 1 };
export const WORD = { critical: 'Critical', serious: 'Serious', warning: 'Warning', good: 'Healthy', off: 'No data' };
export const VERDICT = { healthy: ['good', 'Healthy'], attention: ['warning', 'Needs attention'], critical: ['critical', 'Critical'] };
export const METRIC = { load: ['CPU load', 'loadPct'], mem: ['Memory', 'memPct'], disk: ['Disk', 'diskPct'] };
export const worst = (st, id) => st.alerts.filter(a => a.server === id).reduce((w, a) => (RANK[a.level] || 0) > (RANK[w] || 0) ? a.level : w, 'good');
export const health = (st, s) => !s.data ? 'off' : Date.now() - s.data.ts > st.interval * 3000 && worst(st, s.id) === 'good' ? 'off' : worst(st, s.id);
export const shortName = n => n.replace(/\.\d+\.[a-z0-9]{25}$/, '').replace(/-[a-z0-9]{6}$/, m => /\d/.test(m) ? '' : m);
export const pct = v => v == null ? '' : `${Math.round(v)}%`;
export const gb = k => k / 1048576;
export const latest = a => a.reports.find(r => r.status === 'done');
export const active = a => a.reports.find(r => r.status === 'running' || r.status === 'queued');
export const pending = st => st.actions.filter(a => a.status === 'pending');
const q = (a, p) => { const i = (a.length - 1) * p, l = Math.floor(i); return a[l] + (a[Math.ceil(i)] - a[l]) * (i - l); };
export const box = v => { const a = [...v].sort((x, y) => x - y); return a.length < 5 ? null : { min: a[0], q1: q(a, .25), med: q(a, .5), q3: q(a, .75), max: a.at(-1) }; };
// Servers report a few milliseconds apart, so line them up on the collection interval.
export function timeline(st, k) {
  const step = Math.max(st.interval * 1000, 1), rows = new Map();
  for (const s of st.servers) for (const p of s.spark) { const t = Math.round(p.ts / step) * step; if (!rows.has(t)) rows.set(t, { t }); rows.get(t)[s.id] = p[k]; }
  return [...rows.values()].sort((a, b) => a.t - b.t);
}
// Readings further apart than this are a gap (Fleetwarden was closed or offline): break the line there.
export const gapMs = st => Math.max(st.interval * 1000 * 4, 15 * 60e3);
export function withGaps(rows, gap, key = 't') {
  const out = [];
  for (let i = 0; i < rows.length; i++) { if (i && rows[i][key] - rows[i - 1][key] > gap) out.push({ [key]: rows[i - 1][key] + 1, gap: true }); out.push(rows[i]); }
  return out;
}
// A short note when history is missing: when readings start, and the longest gap.
export function historyNote(times, gap, now = Date.now()) {
  if (!times.length) return '';
  const hm = t => new Date(t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  let big = null;
  for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] > gap && (!big || times[i] - times[i - 1] > big[1] - big[0])) big = [times[i - 1], times[i]];
  if (times[0] - (now - 864e5) > gap) return `Readings start at ${hm(times[0])}. Fleetwarden collects only while it is running.`;
  if (big) return `No readings from ${hm(big[0])} to ${hm(big[1])}. Fleetwarden collects only while it is running.`;
  return '';
}
export function fleetAvg(st, k) { return timeline(st, k).map(r => { const v = Object.entries(r).filter(([n]) => n !== 't').map(([, x]) => x); return { t: r.t, v: v.reduce((a, b) => a + b, 0) / v.length, n: v.length }; }).filter(r => r.n >= st.servers.length / 2); }
export const agentFor = a => /disk|inode/i.test(a.title) ? 'storage' : /^(crash|unhealthy|stopped)/i.test(a.title) ? 'containers' : /pod|node/i.test(a.title) ? 'control-plane' : a.server === 'sites' ? 'network' : 'containers';
