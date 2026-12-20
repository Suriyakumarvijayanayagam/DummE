import { openDb, collectAll } from './lib.mjs';
const db = openDb(); const fresh = await collectAll(db);
for (const r of db.prepare('SELECT server,json FROM snapshot ORDER BY server').all()) { const d = JSON.parse(r.json); console.log(r.server.padEnd(12), d.error ? 'ERROR ' + d.error : d.sites ? d.sites.map(s => `${new URL(s.url).host}=${s.code || s.err}`).join(' ') : `load ${Math.round(d.loadPct)}% mem ${Math.round(d.memPct)}% disk ${d.diskPct}% containers ${d.containers.length} pods ${d.pods.length}`); }
console.log(`\n${fresh.length} new alerts`); for (const a of db.prepare('SELECT server,level,title,detail FROM alert WHERE resolved IS NULL').all()) console.log(`  [${a.level}] ${a.server}: ${a.title} ${a.detail}`);
