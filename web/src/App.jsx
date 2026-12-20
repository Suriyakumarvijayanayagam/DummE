import { useCallback, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import AppBar from '@mui/material/AppBar';
import Autocomplete from '@mui/material/Autocomplete';
import Avatar from '@mui/material/Avatar';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useColorScheme } from '@mui/material/styles';
import Dashboard from '@mui/icons-material/DashboardOutlined';
import Bell from '@mui/icons-material/NotificationsNoneOutlined';
import Hub from '@mui/icons-material/HubOutlined';
import TaskAlt from '@mui/icons-material/TaskAltOutlined';
import Timeline from '@mui/icons-material/TimelineOutlined';
import SmartToy from '@mui/icons-material/SmartToyOutlined';
import Search from '@mui/icons-material/Search';
import Refresh from '@mui/icons-material/Refresh';
import DarkMode from '@mui/icons-material/DarkModeOutlined';
import LightMode from '@mui/icons-material/LightModeOutlined';
import MenuIcon from '@mui/icons-material/Menu';
import Settings from '@mui/icons-material/SettingsOutlined';
import Setup from './Setup.jsx';
import Overview from './Overview.jsx';
import { Server, Alerts, Kube, Agents, Agent, Approvals, Activity } from './pages.jsx';
import { AGENT_ICON, Dot } from './parts.jsx';
import { useDark } from './charts.jsx';
import { api, ago, RANK, WORD, VERDICT, latest, active, pending, health } from './util.js';
const W = 250, NAV = [['', 'Dashboard', Dashboard], ['alerts', 'Alerts', Bell], ['kubernetes', 'Kubernetes', Hub], ['approvals', 'Approvals', TaskAlt], ['activity', 'Activity', Timeline], ['setup', 'Setup', Settings]];
const route = () => location.hash.startsWith('#/') ? location.hash.slice(2) : '';
export default function App({ loginError, nonce }) {
  const [st, setSt] = useState(null), [err, setErr] = useState(loginError), [view, setView] = useState(route), [seed, setSeed] = useState(''), [open, setOpen] = useState(false), [bell, setBell] = useState(null);
  const wide = useMediaQuery('(min-width:1100px)'), dark = useDark(), { setMode } = useColorScheme();
  const load = useCallback(async () => { try { setSt({ ...(await api('/api/state')), reload: load }); setErr(''); } catch (e) { setErr(e.status === 401 ? loginError || e.message : 'Cannot reach DummE. Start it again with: npx dumme. The data below may be old.'); } }, [loginError]);
  const fast = !!st?.agents.some(active);
  useEffect(() => { load(); const t = setInterval(load, fast ? 2000 : 5000); return () => clearInterval(t); }, [fast, load]);
  useEffect(() => { const f = () => /^#[\w-]{20,}$/.test(location.hash) ? location.reload() : setView(route()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { scrollTo(0, 0); setOpen(false); }, [view]);
  const go = (v, s = '') => { setSeed(s); location.hash = '#/' + v; setView(v); };
  if (!st) return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>{err ? <Alert severity="warning">{err}</Alert> : <CircularProgress aria-label="Loading" />}</Box>;
  const [kind, id] = view.split('/'), al = st.alerts.filter(a => !a.acked), n = { alerts: al.length, approvals: pending(st).length }, busy = st.agents.filter(active).length;
  const item = (v, label, I, end) => <ListItemButton key={v} selected={view === v} onClick={() => go(v)} sx={{ py: .6, mb: .25 }}><ListItemIcon sx={{ minWidth: 34, color: view === v ? 'primary.main' : 'text.secondary' }}><I fontSize="small" /></ListItemIcon><ListItemText primary={label} slotProps={{ primary: { variant: 'body2', sx: { fontWeight: view === v ? 600 : 450 } } }} />{end}</ListItemButton>;
  const side = <Stack sx={{ height: '100%' }}><Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', px: 2.5, height: 64, flexShrink: 0 }}><Avatar src="logo.png" alt="" sx={{ width: 36, height: 36, bgcolor: '#000' }} /><Box><Typography variant="subtitle2" sx={{ lineHeight: 1.2 }}>DummE</Typography><Typography variant="caption" color="textSecondary">AI ops for your servers</Typography></Box></Stack>
    <Box component="nav" sx={{ flexGrow: 1, overflow: 'auto', px: 1.5 }}><List dense disablePadding>{NAV.map(([v, l, I]) => item(v, l, I, n[v] ? <Chip color={v === 'approvals' ? 'primary' : 'warning'} label={n[v]} /> : null))}</List>
      <List dense disablePadding subheader={<ListSubheader disableSticky sx={{ bgcolor: 'transparent', lineHeight: '36px' }}>Agents</ListSubheader>}>{item('agents', 'All agents', SmartToy, busy ? <Chip color="primary" label={`${busy} running`} /> : null)}{st.agents.map(a => item('agent/' + a.id, a.name, AGENT_ICON[a.id] || SmartToy, <Dot level={VERDICT[latest(a)?.verdict]?.[0]} pulse={!!active(a)} />))}</List>
      <List dense disablePadding subheader={<ListSubheader disableSticky sx={{ bgcolor: 'transparent', lineHeight: '36px' }}>Servers</ListSubheader>}>{st.servers.map(s => <ListItemButton key={s.id} selected={view === 'server/' + s.id} onClick={() => go('server/' + s.id)} sx={{ py: .4 }}><ListItemText primary={s.id} slotProps={{ primary: { variant: 'body2' } }} sx={{ pl: .5 }} /><Dot level={health(st, s)} /></ListItemButton>)}</List></Box></Stack>;
  const opts = [...NAV.map(([v, l]) => ({ v, l, g: 'Pages' })), ...st.agents.map(a => ({ v: 'agent/' + a.id, l: a.name, g: 'Agents' })), ...st.servers.map(s => ({ v: 'server/' + s.id, l: `${s.name} (${s.id}, ${s.host})`, g: 'Servers' })), ...st.servers.flatMap(s => (s.data?.containers || []).filter(c => !c.swarm).map(c => ({ v: 'server/' + s.id, l: `${c.name} on ${s.id}`, g: 'Containers', k: s.id + c.name })))];
  const name = kind === 'server' ? st.servers.find(s => s.id === id)?.name : kind === 'agent' ? st.agents.find(a => a.id === id)?.name : null;
  const p = { st, go, nonce, id };
  return <Box sx={{ display: 'flex', minHeight: '100vh' }}>
    <Drawer variant={wide ? 'permanent' : 'temporary'} open={wide || open} onClose={() => setOpen(false)} sx={{ width: wide ? W : 0, flexShrink: 0, '& .MuiDrawer-paper': { width: W, boxSizing: 'border-box' } }}>{side}</Drawer>
    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
      <AppBar position="sticky" color="inherit" elevation={0} sx={{ bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}><Toolbar sx={{ gap: 1.5 }}>{!wide && <IconButton aria-label="Menu" onClick={() => setOpen(true)}><MenuIcon /></IconButton>}
        <Breadcrumbs sx={{ display: { xs: 'none', md: 'block' } }}><Link component="button" underline="hover" color="inherit" variant="body2" onClick={() => go('')}>DummE</Link>{kind === 'agent' && <Link component="button" underline="hover" color="inherit" variant="body2" onClick={() => go('agents')}>Agents</Link>}<Typography variant="body2" color="textPrimary">{name || NAV.find(v => v[0] === view)?.[1] || (view === 'agents' ? 'Agents' : '')}</Typography></Breadcrumbs><Box sx={{ flexGrow: 1 }} />
        <Autocomplete size="small" sx={{ width: 300, maxWidth: '45%' }} options={opts} groupBy={o => o.g} getOptionLabel={o => o.l} getOptionKey={o => o.k || o.v} value={null} blurOnSelect clearOnBlur onChange={(_, o) => o && go(o.v)} renderInput={q => <TextField {...q} placeholder="Search servers, agents, containers" slotProps={{ ...q.slotProps, input: { ...q.slotProps.input, startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }, htmlInput: { ...q.slotProps.htmlInput, 'aria-label': 'Search' } }} />} />
        <Chip variant="outlined" sx={{ display: { xs: 'none', sm: 'flex' } }} color={st.lastError ? 'error' : 'default'} label={st.collecting ? 'Collecting' : st.lastError ? 'Collection failed' : `Updated ${ago(st.lastRun)}`} />
        <Tooltip title="Refresh now"><span><IconButton aria-label="Refresh now" disabled={st.collecting} onClick={() => api('/api/refresh', {}).then(load).catch(() => {})}><Refresh fontSize="small" /></IconButton></span></Tooltip>
        <Tooltip title={dark ? 'Light mode' : 'Dark mode'}><IconButton aria-label={dark ? 'Light mode' : 'Dark mode'} onClick={() => setMode(dark ? 'light' : 'dark')}>{dark ? <LightMode fontSize="small" /> : <DarkMode fontSize="small" />}</IconButton></Tooltip>
        <Tooltip title="Alerts"><IconButton aria-label={`${al.length} alerts`} onClick={e => setBell(e.currentTarget)}><Badge badgeContent={al.length} color="error"><Bell fontSize="small" /></Badge></IconButton></Tooltip>
        <Menu anchorEl={bell} open={!!bell} onClose={() => setBell(null)} slotProps={{ paper: { sx: { width: 360 } } }}>{[...al].sort((a, b) => RANK[b.level] - RANK[a.level]).slice(0, 6).map(a => <MenuItem key={a.key} onClick={() => { setBell(null); go(a.server === 'sites' ? 'alerts' : 'server/' + a.server); }}><ListItemIcon><Dot level={a.level} /></ListItemIcon><ListItemText primary={a.title} secondary={`${WORD[a.level]}, ${a.server}, ${ago(a.opened)}`} slotProps={{ primary: { variant: 'body2', noWrap: true } }} /></MenuItem>)}<MenuItem onClick={() => { setBell(null); go('alerts'); }}><Typography variant="body2" color="primary">{al.length ? 'View all alerts' : 'No open alerts'}</Typography></MenuItem></Menu>
      </Toolbar></AppBar>
      <Box component="main" sx={{ p: { xs: 2, md: 3 }, maxWidth: 1760, mx: 'auto' }}>{err && <Alert severity="warning" sx={{ mb: 2 }}>{err}</Alert>}{st.demo && <Alert severity="info" sx={{ mb: 2 }}>Demo mode: these servers are made up. To watch your own, run <b>npx dumme</b>. Agents, setup and chat are off here.</Alert>}
        {kind === 'server' ? <Server key={id} {...p} /> : kind === 'agent' ? <Agent key={id} {...p} seed={seed} clearSeed={() => setSeed('')} /> : kind === 'alerts' ? <Alerts {...p} /> : kind === 'kubernetes' ? <Kube {...p} /> : kind === 'agents' ? <Agents {...p} /> : kind === 'approvals' ? <Approvals {...p} /> : kind === 'activity' ? <Activity {...p} /> : kind === 'setup' ? <Setup {...p} /> : !st.servers.length ? <Setup {...p} /> : <Overview {...p} />}</Box>
    </Box></Box>;
}
