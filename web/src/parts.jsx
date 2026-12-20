import { Fragment, useState } from 'react';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import CheckCircle from '@mui/icons-material/CheckCircleOutlined';
import ErrorIcon from '@mui/icons-material/ErrorOutlined';
import Warning from '@mui/icons-material/WarningAmberOutlined';
import Report from '@mui/icons-material/ReportGmailerrorredOutlined';
import Help from '@mui/icons-material/HelpOutlineOutlined';
import Info from '@mui/icons-material/InfoOutlined';
import Psychology from '@mui/icons-material/PsychologyOutlined';
import Hub from '@mui/icons-material/HubOutlined';
import Storage from '@mui/icons-material/StorageOutlined';
import Inventory from '@mui/icons-material/Inventory2Outlined';
import Save from '@mui/icons-material/SaveOutlined';
import Lan from '@mui/icons-material/LanOutlined';
import Shield from '@mui/icons-material/ShieldOutlined';
import Mail from '@mui/icons-material/MailOutlined';
import AccountTree from '@mui/icons-material/AccountTreeOutlined';
import Apps from '@mui/icons-material/AppsOutlined';
import { STATUS } from './theme.js';
import { api, ago, WORD, VERDICT, active, latest, agentFor } from './util.js';
export const AGENT_ICON = { lead: Psychology, 'control-plane': Hub, databases: Storage, containers: Inventory, storage: Save, network: Lan, security: Shield };
const ICON = { good: CheckCircle, warning: Warning, serious: Report, critical: ErrorIcon, off: Help, info: Info };
const CHIP = { good: 'success', warning: 'warning', serious: 'error', critical: 'error', off: 'default', info: 'info' };
export const Status = ({ level, label, filled }) => { const I = ICON[level] || Help; return <Chip color={CHIP[level] || 'default'} variant={filled || level === 'critical' ? 'filled' : 'outlined'} icon={<I />} label={label || WORD[level] || level} />; };
export const Verdict = ({ r }) => VERDICT[r?.verdict] ? <Status level={VERDICT[r.verdict][0]} label={VERDICT[r.verdict][1]} /> : <Chip variant="outlined" label="No report" />;
export const Dot = ({ level, pulse }) => <Box component="span" sx={{ width: 9, height: 9, borderRadius: '50%', flexShrink: 0, bgcolor: pulse ? 'primary.main' : STATUS[level] || 'text.disabled', ...(pulse && { '@keyframes p': { '50%': { opacity: .25 } }, animation: 'p 1.2s infinite', '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }) }} />;
export const Panel = ({ title, sub, actions, children, sx, flush }) => <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column', ...sx }}>{title && <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', px: 2.5, pt: 2, pb: 1 }}><Box sx={{ flexGrow: 1, minWidth: 0 }}><Typography variant="h6">{title}</Typography>{sub && <Typography variant="caption" color="textSecondary">{sub}</Typography>}</Box>{actions}</Stack>}<CardContent sx={{ flexGrow: 1, minWidth: 0, pt: title ? 1 : 2.5, px: flush ? 0 : 2.5, pb: flush ? '0 !important' : '20px !important' }}>{children}</CardContent></Card>;
export const Page = ({ title, sub, actions, children }) => <Stack spacing={2.5}><Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}><Box sx={{ flexGrow: 1 }}><Typography variant="h4" component="h1">{title}</Typography>{sub && <Typography variant="body2" color="textSecondary" sx={{ mt: .25 }}>{sub}</Typography>}</Box>{actions}</Stack>{children}</Stack>;
export function Bar({ v, warn, crit }) { const c = v >= crit ? 'error' : v >= warn ? 'warning' : 'primary'; return <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: '100%', height: '100%' }}><LinearProgress variant="determinate" value={Math.min(100, v)} color={c} aria-label={`${Math.round(v)}%`} sx={{ flexGrow: 1, height: 6, borderRadius: 3 }} /><Typography variant="caption" sx={{ width: 34, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{Math.round(v)}%</Typography></Stack>; }
export const AgentAvatar = ({ id, size = 38 }) => { const I = AGENT_ICON[id] || Psychology; return <Avatar variant="rounded" sx={{ width: size, height: size, bgcolor: 'action.hover', color: 'primary.main' }}><I fontSize="small" /></Avatar>; };
export const Code = ({ children }) => <Box component="pre" sx={{ m: 0, p: 1.5, borderRadius: 1.5, bgcolor: 'action.hover', font: '12px/1.6 ui-monospace, Menlo, monospace', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 320, overflow: 'auto' }}>{children}</Box>;
export function Btn({ onClick, onError, children, ...p }) { const [b, setB] = useState(false); return <Button loading={b} {...p} onClick={async () => { setB(true); try { await onClick(); } catch (e) { onError?.(e.message); } setB(false); }}>{children}</Button>; }
export function RunButton({ a, st, ...p }) { const r = active(a); return r ? <Btn color="inherit" variant="outlined" {...p} onClick={async () => { await api('/api/cancel', { agent: a.id }); await st.reload(); }}>{r.status === 'queued' ? 'Cancel' : 'Stop'}</Btn> : <Btn variant="contained" {...p} onClick={async () => { await api('/api/run', { agent: a.id }); await st.reload(); }}>Run report</Btn>; }
export function AlertRow({ a, st, go, compact }) {
  const ag = agentFor(a), I = ICON[a.level] || Help;
  return <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', py: 1.25, flexWrap: compact ? 'nowrap' : 'wrap', opacity: a.acked ? .55 : 1, borderTop: 1, borderColor: 'divider', '&:first-of-type': { borderTop: 0 } }}><Box sx={{ color: STATUS[a.level], display: 'flex' }}><I titleAccess={WORD[a.level]} /></Box><Box sx={{ flexGrow: 1, minWidth: 0 }}><Typography variant="body2" sx={{ fontWeight: 550, overflowWrap: 'anywhere' }}>{a.title}</Typography><Typography variant="caption" color="textSecondary">{[WORD[a.level], a.server, !compact && a.detail, 'since ' + ago(a.opened)].filter(Boolean).join(', ')}</Typography></Box>
    <Button sx={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => go('agent/' + ag, `Investigate this alert on ${a.server}: "${a.title}". Find the cause and queue a fix if there is a safe one.`)}>{compact ? 'Ask' : `Ask ${st.agents.find(v => v.id === ag).name}`}</Button>{!compact && <Btn color="inherit" onClick={async () => { await api('/api/ack', { key: a.key, on: !a.acked }); await st.reload(); }}>{a.acked ? 'Unacknowledge' : 'Acknowledge'}</Btn>}</Stack>;
}
export function AgentCard({ a, st, go }) {
  const r = latest(a), run = active(a);
  return <Card sx={{ height: '100%' }}><Stack sx={{ p: 2.25, height: '100%' }} spacing={1.5}><Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}><AgentAvatar id={a.id} /><Box sx={{ flexGrow: 1, minWidth: 0 }}><Typography variant="subtitle2">{a.name}</Typography><Typography variant="caption" color="textSecondary">{a.area}</Typography></Box><Verdict r={r} /></Stack>
    {run && <LinearProgress variant={run.status === 'running' ? 'indeterminate' : 'determinate'} value={0} aria-label="Progress" sx={{ borderRadius: 2 }} />}
    <Typography variant="body2" sx={{ flexGrow: 1, color: r || run ? 'text.primary' : 'text.secondary', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{run?.status === 'running' ? `Working: ${run.steps.at(-1) || 'starting'}` : run ? 'Waiting for its turn' : r ? r.headline : a.reports[0]?.error || a.brief}</Typography>
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><RunButton a={a} st={st} /><Button color="inherit" onClick={() => go('agent/' + a.id)}>Open</Button><Box sx={{ flexGrow: 1 }} /><Typography variant="caption" color="textSecondary">{r ? `${r.findings.length} findings, ${ago(r.finished)}` : `${a.servers.length} ${a.servers.length === 1 ? 'server' : 'servers'}`}</Typography></Stack></Stack></Card>;
}
// Small Markdown renderer: text nodes only, so nothing an agent quotes from a log can become HTML, a link or an image.
const inline = s => s.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((t, i) => t.startsWith('`') && t.length > 2 ? <Box key={i} component="code" sx={{ px: .5, borderRadius: .75, bgcolor: 'action.hover', font: '12px ui-monospace, Menlo, monospace', overflowWrap: 'anywhere' }}>{t.slice(1, -1)}</Box> : t.startsWith('**') && t.length > 4 ? <b key={i}>{t.slice(2, -2)}</b> : <Fragment key={i}>{t}</Fragment>);
export function Md({ children, variant = 'body2' }) {
  const out = [], L = String(children || '').split('\n'); let i = 0;
  while (i < L.length) { const l = L[i], key = i;
    if (l.startsWith('```')) { const b = []; while (++i < L.length && !L[i].startsWith('```')) b.push(L[i]); i++; out.push(<Code key={key}>{b.join('\n')}</Code>); }
    else if (/^\s*\|.*\|/.test(l) && /^\s*\|[\s:|-]+\|/.test(L[i + 1] || '')) { const c = x => x.trim().replace(/^\||\|$/g, '').split('|').map(y => y.trim()), head = c(l), rows = []; i += 2; while (i < L.length && /^\s*\|/.test(L[i])) rows.push(c(L[i++])); out.push(<Box key={key} sx={{ overflowX: 'auto' }}><Table size="small"><TableHead><TableRow>{head.map((h, j) => <TableCell key={j}>{inline(h)}</TableCell>)}</TableRow></TableHead><TableBody>{rows.map((r, j) => <TableRow key={j}>{r.map((v, n) => <TableCell key={n}>{inline(v)}</TableCell>)}</TableRow>)}</TableBody></Table></Box>); }
    else if (/^\s*([-*]|\d+\.)\s/.test(l)) { const it = [], ol = /^\s*\d/.test(l); while (i < L.length && /^\s*([-*]|\d+\.)\s/.test(L[i])) it.push(L[i++].replace(/^\s*([-*]|\d+\.)\s/, '')); out.push(<Box key={key} component={ol ? 'ol' : 'ul'} sx={{ m: 0, pl: 2.5 }}>{it.map((t, j) => <Typography key={j} component="li" variant={variant}>{inline(t)}</Typography>)}</Box>); }
    else { if (l.trim()) out.push(<Typography key={key} variant={/^#+\s/.test(l) ? 'subtitle2' : variant} sx={{ overflowWrap: 'anywhere' }}>{inline(l.replace(/^#+\s/, ''))}</Typography>); i++; } }
  return <Stack spacing={1}>{out}</Stack>;
}
export const Err = ({ children }) => children ? <Alert severity="error">{children}</Alert> : null;
