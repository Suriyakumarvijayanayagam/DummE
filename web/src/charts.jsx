import { useState } from 'react';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import { LineChart } from '@mui/x-charts/LineChart';
import { BarChart } from '@mui/x-charts/BarChart';
import { PieChart } from '@mui/x-charts/PieChart';
import { SparkLineChart } from '@mui/x-charts/SparkLineChart';
import { Gauge, gaugeClasses } from '@mui/x-charts/Gauge';
import { ChartsContainer } from '@mui/x-charts/ChartsContainer';
import { ChartsXAxis } from '@mui/x-charts/ChartsXAxis';
import { ChartsYAxis } from '@mui/x-charts/ChartsYAxis';
import { ChartsGrid } from '@mui/x-charts/ChartsGrid';
import { useXScale, useYScale } from '@mui/x-charts/hooks';
import { useColorScheme } from '@mui/material/styles';
import { LIGHT, DARK, STATUS } from './theme.js';
import { pct, gb, timeline, withGaps, gapMs, historyNote } from './util.js';
export function useDark() { const { mode, systemMode } = useColorScheme(); return (mode === 'system' ? systemMode : mode) === 'dark'; }
export const useSeries = () => useDark() ? DARK : LIGHT;
const hm = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const Empty = ({ children }) => <Box sx={{ py: 5, textAlign: 'center' }}><Typography variant="body2" color="textSecondary">{children}</Typography></Box>;
const ceil50 = (...v) => Math.max(100, Math.ceil(Math.max(...v) / 50) * 50);
export function FleetLines({ st, k, height = 300 }) {
  const raw = timeline(st, k), c = useSeries(), gap = gapMs(st), note = historyNote(raw.map(r => r.t), gap);
  if (raw.length < 2) return <Empty>{raw.length ? `First reading taken. The chart starts with the next one (every ${Math.round(st.interval / 60) || 1} min).` : 'Waiting for the first reading.'}</Empty>;
  const rows = withGaps(raw, gap), few = raw.length <= 30;
  return <>{note && <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mb: 1 }}>{note}</Typography>}<LineChart height={height} skipAnimation margin={{ left: 0, right: 16, top: 8, bottom: 0 }} grid={{ horizontal: true }} dataset={rows.map(r => ({ ...r, t: new Date(r.t) }))}
    xAxis={[{ dataKey: 't', scaleType: 'time', valueFormatter: hm, tickNumber: 7, disableLine: true, disableTicks: true }]} yAxis={[{ min: 0, max: ceil50(...rows.flatMap(r => st.servers.map(s => r[s.id] || 0))), valueFormatter: pct, width: 46, disableLine: true, disableTicks: true, tickNumber: 4 }]}
    series={st.servers.map((s, i) => ({ id: s.id, dataKey: s.id, label: s.id, color: c[i % 8], showMark: few, curve: 'monotoneX', connectNulls: false, valueFormatter: pct, highlightScope: { highlight: 'series', fade: 'global' } }))}
    slotProps={{ legend: { toggleVisibilityOnClick: true, direction: 'horizontal', position: { vertical: 'bottom', horizontal: 'start' } } }} /></>;
}
export function Area({ points: raw, k, label, i = 0, height = 190, gap = 15 * 60e3 }) {
  const c = useSeries()[i], id = `g-${k}`;
  if (raw.length < 2) return <Empty>{raw.length ? 'First reading taken. The chart starts with the next one.' : 'Waiting for the first reading.'}</Empty>;
  const points = withGaps(raw, gap, 'ts'), few = raw.length <= 30;
  return <LineChart height={height} skipAnimation hideLegend margin={{ left: 0, right: 12, top: 10, bottom: 0 }} grid={{ horizontal: true }} sx={{ '& .MuiLineChart-area, & .MuiAreaElement-root': { fill: `url(#${id})` } }}
    xAxis={[{ data: points.map(p => new Date(p.ts)), scaleType: 'time', valueFormatter: hm, tickNumber: 4, disableLine: true, disableTicks: true }]} yAxis={[{ min: 0, max: ceil50(...raw.map(p => p[k])), valueFormatter: pct, width: 46, tickNumber: 4, disableLine: true, disableTicks: true }]}
    series={[{ data: points.map(p => p.gap ? null : p[k]), label, area: true, showMark: few, connectNulls: false, curve: 'monotoneX', color: c, valueFormatter: pct }]}><defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={.28} /><stop offset="100%" stopColor={c} stopOpacity={0} /></linearGradient></defs></LineChart>;
}
export function Spark({ data, i = 0, height = 44, label }) { const c = useSeries()[i]; return data.length < 2 ? <Box sx={{ height }} /> : <SparkLineChart data={data} height={height} area curve="monotoneX" color={c} aria-label={label} yAxis={{ min: 0, max: Math.max(...data) * 1.25 || 1 }} sx={{ '& .MuiAreaElement-root, & .MuiLineChart-area': { opacity: .16 } }} />; }
export function Donut({ data, center, caption, height = 210 }) {
  return <Box sx={{ position: 'relative' }}><PieChart height={height} skipAnimation margin={0} series={[{ data: data.filter(d => d.value), innerRadius: '68%', outerRadius: '96%', paddingAngle: 2, cornerRadius: 4 }]} hideLegend />
    <Box sx={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}><Typography variant="h4">{center}</Typography><Typography variant="caption" color="textSecondary">{caption}</Typography></Box></Box>;
}
export function Dial({ value, label, warn, crit }) {
  const base = useSeries()[0], color = value >= crit ? STATUS.critical : value >= warn ? STATUS.warning : base;
  return <Box sx={{ textAlign: 'center' }}><Gauge value={Math.min(100, Math.round(value))} height={150} startAngle={-115} endAngle={115} innerRadius="76%" outerRadius="100%" cornerRadius="50%" skipAnimation text={pct(value)} aria-label={`${label} ${pct(value)}`} sx={{ [`& .${gaugeClasses.valueArc}`]: { fill: color }, [`& .${gaugeClasses.valueText}`]: { fontSize: 26, fontWeight: 650 } }} /><Typography variant="body2" color="textSecondary">{label}</Typography></Box>;
}
export function DiskBars({ st }) {
  const c = useSeries(), dark = useDark(), rows = st.servers.filter(s => s.data?.diskPct).map(s => { const free = gb(s.data.diskFree), total = free / (1 - s.data.diskPct / 100); return { id: s.id, used: total - free, free }; }).sort((a, b) => b.used + b.free - a.used - a.free);
  const f = v => `${Math.round(v)} GB`;
  return <BarChart layout="horizontal" height={rows.length * 34 + 70} skipAnimation dataset={rows} borderRadius={4} margin={{ left: 0, right: 34, top: 4, bottom: 0 }} grid={{ vertical: true }} yAxis={[{ scaleType: 'band', dataKey: 'id', width: 92, disableLine: true, disableTicks: true, categoryGapRatio: .45 }]} xAxis={[{ valueFormatter: f, disableLine: true, disableTicks: true, tickNumber: 5 }]} series={[{ dataKey: 'used', label: 'Used', stack: 'd', color: c[0], valueFormatter: f }, { dataKey: 'free', label: 'Free', stack: 'd', color: dark ? '#2f3741' : '#d9dee5', valueFormatter: f }]} slotProps={{ legend: { position: { vertical: 'bottom', horizontal: 'start' } } }} />;
}
export function HBars({ rows, label, i = 0 }) { const c = useSeries()[i]; return <BarChart layout="horizontal" height={Math.max(150, rows.length * 36 + 36)} skipAnimation hideLegend borderRadius={4} margin={{ left: 0, right: 24, top: 4, bottom: 0 }} grid={{ vertical: true }} yAxis={[{ scaleType: 'band', data: rows.map(r => r[0]), width: 170, disableLine: true, disableTicks: true, categoryGapRatio: .45 }]} xAxis={[{ min: 0, tickMinStep: 1, disableLine: true, disableTicks: true }]} series={[{ data: rows.map(r => r[1]), label, color: c }]} />; }
function Boxes({ rows, hover, setHover }) {
  const t = useTheme(), c = useSeries()[0], dark = useDark(), x = useXScale(), y = useYScale(), bw = y.bandwidth(), h = Math.min(18, bw * .6), fill = dark ? '#0d366b' : '#cde2fb';
  return rows.map(r => { const cy = y(r.id) + bw / 2, b = r.box; return <g key={r.id} onMouseEnter={() => setHover(r)} onMouseLeave={() => setHover(null)} role="img" aria-label={b ? `${r.id}: median ${pct(b.med)}, range ${pct(b.min)} to ${pct(b.max)}` : r.id}>
    <rect x={x(0)} y={y(r.id)} width={x(x.domain()[1]) - x(0)} height={bw} fill="transparent" />
    {b && <><line x1={x(b.min)} x2={x(b.max)} y1={cy} y2={cy} stroke={c} strokeWidth={2} />{[b.min, b.max].map((v, i) => <line key={i} x1={x(v)} x2={x(v)} y1={cy - h / 3} y2={cy + h / 3} stroke={c} strokeWidth={2} />)}<rect x={x(b.q1)} width={Math.max(4, x(b.q3) - x(b.q1))} y={cy - h / 2} height={h} rx={3} fill={fill} stroke={c} strokeWidth={hover?.id === r.id ? 2.5 : 1.5} /><line x1={x(b.med)} x2={x(b.med)} y1={cy - h / 2} y2={cy + h / 2} stroke={c} strokeWidth={3} /></>}
    {r.now != null && <circle cx={x(r.now)} cy={cy} r={4} fill={t.vars.palette.text.primary} stroke={t.vars.palette.background.paper} strokeWidth={2} />}</g>; });
}
export function BoxPlot({ rows }) {
  const [hover, setHover] = useState(null), max = ceil50(...rows.map(r => Math.max(r.box?.max || 0, r.now || 0)));
  return <Box sx={{ position: 'relative' }}><ChartsContainer height={rows.length * 34 + 36} margin={{ left: 0, right: 18, top: 6, bottom: 0 }} series={[]} skipAnimation xAxis={[{ scaleType: 'linear', min: 0, max, valueFormatter: pct, tickNumber: 5 }]} yAxis={[{ scaleType: 'band', data: rows.map(r => r.id), width: 92 }]}><ChartsGrid vertical /><Boxes rows={rows} hover={hover} setHover={setHover} /><ChartsXAxis disableLine disableTicks /><ChartsYAxis disableLine disableTicks /></ChartsContainer>
    {hover && <Paper elevation={4} sx={{ position: 'absolute', top: 0, right: 0, px: 1.5, py: .75, pointerEvents: 'none' }}><Typography variant="caption"><b>{hover.id}</b> now {pct(hover.now) || 'unknown'}{hover.box ? `, median ${pct(hover.box.med)}, middle half ${pct(hover.box.q1)} to ${pct(hover.box.q3)}, range ${pct(hover.box.min)} to ${pct(hover.box.max)}` : ', not enough history'}</Typography></Paper>}</Box>;
}
