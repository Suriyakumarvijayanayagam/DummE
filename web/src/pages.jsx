import { useEffect, useRef, useState } from 'react';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DataGrid } from '@mui/x-data-grid';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { Area, Dial, HBars, Empty } from './charts.jsx';
import { Panel, Page, Status, Verdict, AlertRow, AgentCard, AgentAvatar, RunButton, Btn, Code, Md, Err } from './parts.jsx';
import { gridSx } from './Overview.jsx';
import { api, STATIC, DEMO_ONLY, ago, RANK, VERDICT, health, shortName, pct, latest, active, pending } from './util.js';
const ctLevel = c => c.state === 'restarting' ? 'critical' : /unhealthy/.test(c.status) ? 'warning' : c.state === 'running' ? 'good' : 'off';
const page = n => ({ initialState: { pagination: { paginationModel: { pageSize: n } } }, pageSizeOptions: [n, 50, 100], disableRowSelectionOnClick: true, sx: gridSx });
export function Server({ st, id, go, nonce }) {
  const s = st.servers.find(v => v.id === id); if (!s) return <Empty>Unknown server.</Empty>;
  const d = s.data || {}, al = st.alerts.filter(a => a.server === id), ag = st.agents.filter(a => a.servers.includes(id) && a.id !== 'lead');
  return <Page title={s.name} sub={[s.id, `${s.host}:${s.port}`, d.os, d.uptime && `up ${Math.floor(d.uptime / 86400)} days`, `updated ${ago(d.ts)}`].filter(Boolean).join(', ')} actions={<Status level={health(st, s)} />}>
    {d.error && <Alert severity="error">Cannot reach this server: {d.error}. Showing the last known data.</Alert>}
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 7 }}><Panel title="Right now" sub={d.cores ? `${d.cores} CPU cores, ${(d.memTotal / 1048576).toFixed(1)} GB memory, ${Math.round(d.diskFree / 1048576)} GB disk free` : ''}>{d.cores ? <Grid container spacing={1}><Grid size={4}><Dial label="CPU load" value={d.loadPct} warn={90} crit={150} /></Grid><Grid size={4}><Dial label="Memory" value={d.memPct} warn={85} crit={94} /></Grid><Grid size={4}><Dial label="Disk" value={d.diskPct} warn={80} crit={92} /></Grid></Grid> : <Empty>No data yet.</Empty>}</Panel></Grid>
      <Grid size={{ xs: 12, lg: 5 }}><Panel title="Alerts">{al.length ? al.map(a => <AlertRow key={a.key} a={a} st={st} go={go} compact />) : <Empty>No open alerts on this server.</Empty>}</Panel></Grid>
      {[['load', 'CPU load', 0], ['mem', 'Memory', 6], ['disk', 'Disk', 2]].map(([k, l, i]) => <Grid key={k} size={{ xs: 12, md: 4 }}><Panel title={l} sub="Last 24 hours"><Area points={s.spark} k={k} label={l} i={i} /></Panel></Grid>)}
      <Grid size={{ xs: 12, lg: 8 }}><Panel title="Containers" flush><DataGrid nonce={nonce} {...page(10)} rows={(d.containers || []).map((c, i) => ({ id: i, ...c, name: shortName(c.name), level: ctLevel(c) }))} columns={[{ field: 'name', headerName: 'Name', flex: 1.3, minWidth: 180 }, { field: 'status', headerName: 'State', flex: 1, minWidth: 200, renderCell: p => <Status level={p.row.level} label={p.value} /> }, { field: 'image', headerName: 'Image', flex: 1.2, minWidth: 160 }]} /></Panel></Grid>
      <Grid size={{ xs: 12, lg: 4 }}><Panel title="Agents on this server">{ag.map(a => <Stack key={a.id} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: .75 }}><AgentAvatar id={a.id} size={30} /><Typography variant="body2" sx={{ flexGrow: 1 }}>{a.name}</Typography><Button onClick={() => go('agent/' + a.id, `Check ${id} for anything in your area and tell me what matters.`)}>Ask</Button></Stack>)}</Panel></Grid>
    </Grid></Page>;
}
export function Alerts({ st, go, nonce }) {
  const l = [...st.alerts].sort((a, b) => !!a.acked - !!b.acked || RANK[b.level] - RANK[a.level]);
  return <Page title="Alerts" sub={`${l.length} open`}><Panel title="Open">{l.length ? l.map(a => <AlertRow key={a.key} a={a} st={st} go={go} />) : <Empty>Nothing is wrong right now.</Empty>}</Panel><Panel title="Recently resolved" flush><DataGrid nonce={nonce} {...page(10)} rows={st.recent.map(a => ({ id: a.key, ...a }))} columns={[{ field: 'title', headerName: 'Alert', flex: 2, minWidth: 220 }, { field: 'server', headerName: 'Server', flex: 1 }, { field: 'resolved', headerName: 'Resolved', flex: 1, valueFormatter: ago }]} /></Panel></Page>;
}
export function Kube({ st, go, nonce }) {
  const d = st.servers.find(s => s.data?.nodes?.length)?.data; if (!d) return <Page title="Kubernetes"><Empty>No cluster data yet.</Empty></Page>;
  const ns = Object.groupBy(d.pods, p => p.ns), bad = p => !['Running', 'Completed', 'Succeeded'].includes(p.status), rs = [...d.pods].filter(p => p.restarts).sort((a, b) => b.restarts - a.restarts).slice(0, 8);
  return <Page title="Kubernetes" sub={`${d.nodes.length} nodes, ${d.pods.length} pods, ${Object.keys(ns).length} namespaces`} actions={<Button variant="contained" onClick={() => go('agent/control-plane')}>Control plane agent</Button>}><Grid container spacing={2}>
    {d.nodes.map(n => <Grid key={n.name} size={{ xs: 12, md: 6 }}><Card sx={{ p: 2 }}><Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}><AgentAvatar id="control-plane" /><Box sx={{ flexGrow: 1, minWidth: 0 }}><Typography variant="subtitle2" noWrap>{n.name}</Typography><Typography variant="caption" color="textSecondary">{n.version}</Typography></Box><Status level={/^Ready(,|$)/.test(n.status) ? 'good' : 'critical'} label={n.status} /></Stack></Card></Grid>)}
    <Grid size={{ xs: 12, md: 6 }}><Panel title="Pods by namespace"><HBars label="Pods" rows={Object.entries(ns).map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1])} /></Panel></Grid>
    <Grid size={{ xs: 12, md: 6 }}><Panel title="Most restarts" sub="Since each pod was created">{rs.length ? <HBars label="Restarts" i={1} rows={rs.map(p => [p.name.length > 22 ? p.name.slice(0, 20) + '…' : p.name, p.restarts])} /> : <Empty>No restarts.</Empty>}</Panel></Grid>
    <Grid size={12}><Panel title="Pods" flush><DataGrid nonce={nonce} {...page(25)} showToolbar rows={d.pods.map((p, i) => ({ id: i, ...p }))} columns={[{ field: 'ns', headerName: 'Namespace', flex: 1 }, { field: 'name', headerName: 'Pod', flex: 2, minWidth: 220 }, { field: 'status', headerName: 'Status', width: 150, renderCell: p => <Status level={bad(p.row) ? 'critical' : p.value === 'Running' ? 'good' : 'off'} label={p.value} /> }, { field: 'ready', headerName: 'Ready', width: 100 }, { field: 'restarts', headerName: 'Restarts', type: 'number', width: 110 }]} /></Panel></Grid></Grid></Page>;
}
export function Agents({ st, go }) {
  return <Page title="Agents" sub="Each agent sees only its own servers and lookups. It reports and proposes; you approve. Runs use your Claude plan." actions={<Btn variant="contained" disabled={st.agents.some(active)} onClick={async () => { await api('/api/run', { agent: 'all' }); await st.reload(); }}>Run all reports</Btn>}><Grid container spacing={2}>{st.agents.map(a => <Grid key={a.id} size={{ xs: 12, sm: 6, lg: 4, xl: 3 }}><AgentCard a={a} st={st} go={go} /></Grid>)}</Grid></Page>;
}
const chats = {};
function Chat({ a, st, seed, clearSeed }) {
  const c = chats[a.id] ||= { session: null, msgs: [] }, [, tick] = useState(0), [q, setQ] = useState(''), end = useRef(null), bump = () => { tick(n => n + 1); requestAnimationFrame(() => end.current?.scrollTo(0, 1e9)); };
  const ask = async text => {
    if (c.busy || !text.trim()) return; c.busy = true; const m = { parts: [] }; c.msgs.push({ you: text }, m); bump();
    try {
      if (STATIC) throw new Error(DEMO_ONLY);
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ agent: a.id, text, session: c.session }) }); if (!r.ok) throw new Error((await r.json()).error);
      const rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); let raw = '';
      for (;;) { const { value, done } = await rd.read(); if (done) break; raw += value; let i; while ((i = raw.indexOf('\n\n')) >= 0) { const e = JSON.parse(raw.slice(6, i)); raw = raw.slice(i + 2); const l = m.parts.at(-1); if (e.type === 'text') { if (l?.text != null) l.text += e.text; else m.parts.push({ text: e.text }); } else if (e.type === 'tool') m.parts.push({ tool: [e.name.replaceAll('_', ' '), e.server, e.what].filter(Boolean).join(' ') }); else if (e.type === 'done') { c.session = e.session || c.session; if (e.error) m.parts.push({ error: e.error }); } bump(); } }
    } catch (e) { m.parts.push({ error: e.message }); }
    c.busy = false; bump(); st.reload();
  };
  useEffect(() => { if (seed) { clearSeed(); ask(seed); } }, [seed]);
  useEffect(() => { const t = setInterval(() => c.busy && tick(n => n + 1), 800); return () => clearInterval(t); }, []);
  return <Panel title={`Ask ${a.name}`} actions={c.msgs.length > 0 && <Button color="inherit" disabled={c.busy} onClick={() => { delete chats[a.id]; tick(n => n + 1); }}>Clear</Button>}><Stack spacing={1.5}>
    {c.msgs.length > 0 && <Stack ref={end} spacing={1.5} aria-live="polite" sx={{ maxHeight: 460, overflow: 'auto' }}>{c.msgs.map((m, i) => m.you ? <Box key={i} sx={{ alignSelf: 'flex-end', maxWidth: '88%', px: 1.5, py: 1, borderRadius: 2, bgcolor: 'primary.main', color: 'primary.contrastText' }}><Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.you}</Typography></Box> : <Stack key={i} spacing={1}>{m.parts.map((p, j) => p.tool ? <Typography key={j} variant="caption" color="textSecondary">{p.tool}</Typography> : p.error ? <Err key={j}>{p.error}</Err> : <Md key={j}>{p.text}</Md>)}</Stack>)}{c.busy && <LinearProgress aria-label="Working" />}</Stack>}
    <TextField multiline minRows={2} maxRows={8} size="small" value={q} onChange={e => setQ(e.target.value)} placeholder="Ask about its area, or ask for a fix" slotProps={{ htmlInput: { maxLength: 8000, 'aria-label': `Message ${a.name}` } }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !c.busy) { e.preventDefault(); setQ(''); ask(q); } }} /><Button variant="contained" disabled={c.busy || !q.trim()} onClick={() => { setQ(''); ask(q); }} sx={{ alignSelf: 'flex-end' }}>Send</Button></Stack></Panel>;
}
export function Agent({ st, id, go, seed, clearSeed }) {
  const a = st.agents.find(v => v.id === id), [pick, setPick] = useState(null); if (!a) return <Empty>Unknown agent.</Empty>;
  const done = a.reports.filter(r => r.status === 'done'), r = done.find(v => v.id === pick) || done[0], run = active(a), fail = a.reports[0]?.status === 'failed' && a.reports[0], mine = st.actions.filter(v => v.agent === id && v.status === 'pending');
  const LV = { critical: 'critical', warning: 'warning', info: 'info' };
  return <Page title={a.name} sub={`${a.area}. Covers ${a.servers.join(', ')}.`} actions={<><Button color="inherit" onClick={() => go('agents')}>All agents</Button><RunButton a={a} st={st} size="medium" /></>}>
    {fail && <Alert severity="warning">The last run did not finish. {fail.error}</Alert>}{mine.length > 0 && <Alert severity="info" action={<Button color="inherit" onClick={() => go('approvals')}>Review</Button>}>{mine.length} proposed by this agent, waiting for you.</Alert>}
    <Grid container spacing={2}><Grid size={{ xs: 12, lg: 8 }}><Stack spacing={2}>
      {run && <Panel title={run.status === 'queued' ? 'Waiting for its turn' : 'Working'} sx={{ height: 'auto' }}><LinearProgress aria-label="Progress" sx={{ mb: 1.5 }} /><Box sx={{ maxHeight: 180, overflow: 'auto' }}>{run.steps.map((s, i) => <Typography key={i} variant="caption" color="textSecondary" sx={{ display: 'block', py: .25 }}>{s}</Typography>)}</Box></Panel>}
      {r ? <Panel title="Report" sub={`Filed ${ago(r.finished)} in ${Math.round((r.finished - r.started) / 1000)}s`} actions={<Verdict r={r} />} sx={{ height: 'auto' }}><Typography variant="body1" sx={{ fontWeight: 550, mb: 2 }}>{r.headline}</Typography>
        {r.findings.length ? r.findings.map((f, i) => <Accordion key={r.id + i} variant="outlined" disableGutters defaultExpanded={i < 2}><AccordionSummary expandIcon={<ExpandMore />}><Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}><Status level={LV[f.severity]} label={f.severity[0].toUpperCase() + f.severity.slice(1)} /><Typography variant="body2" sx={{ fontWeight: 550 }}>{f.title}</Typography>{f.server && <Chip label={f.server} onClick={e => { e.stopPropagation(); go('server/' + f.server); }} />}</Stack></AccordionSummary><AccordionDetails><Stack spacing={1.5}><Md>{f.evidence}</Md>{f.next && <Alert severity="info" variant="outlined" icon={false}><b>Next:</b> {f.next}</Alert>}</Stack></AccordionDetails></Accordion>) : <Typography variant="body2">No problems found.</Typography>}
        {r.checked && <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 2 }}>Checked: {r.checked}</Typography>}</Panel> : !run && <Panel sx={{ height: 'auto' }}><Empty>No report yet. {a.brief}</Empty></Panel>}
      {done.length > 1 && <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>{done.map(v => <Chip key={v.id} variant={v.id === r.id ? 'filled' : 'outlined'} label={`${VERDICT[v.verdict]?.[1]}, ${ago(v.finished)}`} onClick={() => setPick(v.id)} />)}</Stack>}
    </Stack></Grid><Grid size={{ xs: 12, lg: 4 }}><Chat key={id} a={a} st={st} seed={seed} clearSeed={clearSeed} /></Grid></Grid></Page>;
}
function Action({ a, st }) {
  const [typed, setTyped] = useState(''), [err, setErr] = useState(''), live = a.status === 'pending', high = a.risk === 'high', act = (p, b) => async () => { try { await api(p, b); } catch (e) { setErr(e.message); } await st.reload(); };
  return <Card sx={{ p: 2.5 }}><Stack spacing={1.5}><Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Box sx={{ flexGrow: 1 }}><Typography variant="h6">{a.title}</Typography><Typography variant="caption" color="textSecondary">{[a.server, a.kind === 'note' ? 'server note' : 'runs as root', a.agent && 'from ' + (st.agents.find(v => v.id === a.agent)?.name || a.agent), live ? `expires in ${Math.max(0, Math.ceil((a.created + 18e5 - Date.now()) / 6e4))}m` : `${a.status} ${ago(a.finished || a.decided || a.created)}`].filter(Boolean).join(', ')}</Typography></Box><Status level={{ low: 'good', medium: 'warning', high: 'critical' }[a.risk]} label={`${a.risk[0].toUpperCase() + a.risk.slice(1)} risk`} /></Stack>
    <Code>{a.command}</Code>{a.reason && <Typography variant="body2"><b>Why:</b> {a.reason}</Typography>}{a.rollback && <Typography variant="body2"><b>Undo:</b> {a.rollback}</Typography>}{a.output != null && <Code>{(a.exit != null ? `exit ${a.exit}\n` : '') + (a.output || '(no output)')}</Code>}<Err>{err}</Err>
    {live && <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>{high && <TextField size="small" label={`Type ${a.server} to confirm`} value={typed} onChange={e => setTyped(e.target.value)} />}<Btn variant="contained" size="medium" color={high ? 'error' : 'primary'} disabled={high && typed !== a.server} onClick={act('/api/approve', { id: a.id, hash: a.hash, confirm: typed })}>{a.kind === 'note' ? 'Save note' : 'Approve and run'}</Btn><Btn color="inherit" size="medium" onClick={act('/api/reject', { id: a.id })}>Reject</Btn></Stack>}</Stack></Card>;
}
export function Approvals({ st }) { const [tab, setTab] = useState(0), p = pending(st), o = st.actions.filter(a => a.status !== 'pending'), l = tab ? o : p; return <Page title="Approvals" sub="Nothing changes on a server until you approve the exact command."><Tabs value={tab} onChange={(_, v) => setTab(v)}><Tab label={`Waiting (${p.length})`} /><Tab label={`History (${o.length})`} /></Tabs>{l.length ? l.map(a => <Action key={a.id} a={a} st={st} />) : <Panel><Empty>{tab ? 'No history yet.' : 'Nothing is waiting. Changes your agents propose appear here.'}</Empty></Panel>}</Page>; }
export const Activity = ({ st, nonce }) => <Page title="Activity" sub="Everything you and your agents did"><Panel flush><DataGrid nonce={nonce} {...page(25)} showToolbar rows={st.audit.map((a, i) => ({ id: i, ...a }))} columns={[{ field: 'ts', headerName: 'When', width: 110, valueFormatter: ago }, { field: 'who', headerName: 'Who', width: 130 }, { field: 'event', headerName: 'Event', width: 120 }, { field: 'server', headerName: 'Where', width: 140 }, { field: 'detail', headerName: 'Detail', flex: 1, minWidth: 260 }]} /></Panel></Page>;
