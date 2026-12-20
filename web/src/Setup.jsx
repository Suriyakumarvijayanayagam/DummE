import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { Panel, Page, Btn, Code, Err, Dot } from './parts.jsx';
import { api, health } from './util.js';

const BLANK = { name: '', host: '', port: '22', user: 'root', key: '~/.ssh/id_ed25519', k8s: false };

function AddServer({ st }) {
  const [f, setF] = useState(BLANK), [scan, setScan] = useState(null), [err, setErr] = useState(''), [done, setDone] = useState('');
  const set = k => e => { setF({ ...f, [k]: k === 'k8s' ? e.target.checked : e.target.value }); setScan(null); };
  const field = (k, label, p = {}) => <TextField size="small" label={label} value={f[k]} onChange={set(k)} disabled={!!scan} {...p} />;
  return <Panel title="Add a server" sub="Uses SSH with your key. Your password is never asked for or stored.">
    <Stack spacing={1.5}>
      <Grid container spacing={1.5}>
        <Grid size={{ xs: 12, sm: 6 }}>{field('name', 'Name', { placeholder: 'Web server', fullWidth: true })}</Grid>
        <Grid size={{ xs: 12, sm: 6 }}>{field('host', 'Host or IP', { required: true, fullWidth: true })}</Grid>
        <Grid size={{ xs: 4 }}>{field('port', 'SSH port', { fullWidth: true, slotProps: { htmlInput: { inputMode: 'numeric' } } })}</Grid>
        <Grid size={{ xs: 8 }}>{field('user', 'SSH user', { fullWidth: true })}</Grid>
        <Grid size={12}>{field('key', 'Private key file on this computer', { fullWidth: true, helperText: 'Its public half must be in ~/.ssh/authorized_keys on the server.' })}</Grid>
      </Grid>
      <FormControlLabel control={<Checkbox checked={f.k8s} onChange={set('k8s')} disabled={!!scan} />} label="This server runs Kubernetes (kubectl works as this user)" />
      <Err>{err}</Err>
      {done && <Alert severity="success" onClose={() => setDone('')}>{done}</Alert>}
      {!scan ? <Box><Btn variant="contained" disabled={!f.host.trim()} onError={setErr} onClick={async () => { setErr(''); setDone(''); setScan(await api('/api/setup/scan', f)); }}>Check server</Btn></Box>
        : <Stack spacing={1.5}>
          <Alert severity="info">Compare these fingerprints with the server's own (run <b>ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub</b> on it, or ask your hosting provider). Add the server only if they match.</Alert>
          <Code>{scan.fingerprints.join('\n')}</Code>
          <Stack direction="row" spacing={1}>
            <Btn variant="contained" onError={setErr} onClick={async () => { setErr(''); const r = await api('/api/setup/add', { ...f, token: scan.token }); setScan(null); setF(BLANK); setDone(`Added ${r.id}. The first reading takes about a minute.`); await st.reload(); }}>They match: add server</Btn>
            <Button color="inherit" onClick={() => setScan(null)}>Cancel</Button>
          </Stack>
        </Stack>}
    </Stack>
  </Panel>;
}

function Servers({ st, go }) {
  const [err, setErr] = useState('');
  return <Panel title="Your servers" sub={`${st.servers.length} added`}>
    <Err>{err}</Err>
    {st.servers.length ? st.servers.map(s => <Stack key={s.id} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: .75 }}>
      <Dot level={health(st, s)} />
      <Box sx={{ flexGrow: 1, minWidth: 0 }}><Typography variant="body2">{s.name}</Typography><Typography variant="caption" color="textSecondary">{s.user || 'root'}@{s.host}:{s.port}{s.k8s ? ', Kubernetes' : ''}</Typography></Box>
      <Button onClick={() => go('server/' + s.id)}>Open</Button>
      <Btn color="error" onError={setErr} onClick={async () => { await api('/api/setup/remove', { id: s.id }); await st.reload(); }}>Remove</Btn>
    </Stack>) : <Typography variant="body2" color="textSecondary">None yet. Add your first server on the left.</Typography>}
  </Panel>;
}

function Sites({ st }) {
  const [v, setV] = useState(st.setup.siteList.join('\n')), [err, setErr] = useState(''), [ok, setOk] = useState(false);
  return <Panel title="Websites to watch" sub="One URL per line. Checked for errors and certificate expiry.">
    <Stack spacing={1.5}>
      <TextField multiline minRows={3} size="small" placeholder="https://example.com" value={v} onChange={e => { setV(e.target.value); setOk(false); }} slotProps={{ htmlInput: { 'aria-label': 'Websites' } }} />
      <Err>{err}</Err>
      <Box><Btn variant="outlined" onError={setErr} onClick={async () => { setErr(''); await api('/api/setup/sites', { sites: v.split('\n') }); setOk(true); await st.reload(); }}>{ok ? 'Saved' : 'Save sites'}</Btn></Box>
    </Stack>
  </Panel>;
}

function Ai({ st }) {
  const [k, setK] = useState(''), [err, setErr] = useState('');
  const s = st.setup;
  return <Panel title="AI agents" sub="Agents look at your servers and suggest fixes. Nothing runs until you approve it.">
    <Stack spacing={1.5}>
      {!s.claude && <Alert severity="warning">The Claude Code CLI was not found. Install it (npm install -g @anthropic-ai/claude-code), then restart Fleetwarden.</Alert>}
      <Typography variant="body2">{s.apiKey ? 'Using your Anthropic API key. Usage is billed to your Anthropic account.' : 'No API key saved: agents use your Claude Code sign-in, if you have one.'}</Typography>
      <TextField size="small" type="password" autoComplete="off" label="Anthropic API key" placeholder="sk-ant-..." value={k} onChange={e => setK(e.target.value)} helperText="Stored on this computer only, readable only by your user." />
      <Err>{err}</Err>
      <Stack direction="row" spacing={1}>
        <Btn variant="contained" disabled={!k.trim()} onError={setErr} onClick={async () => { setErr(''); await api('/api/setup/key', { key: k }); setK(''); await st.reload(); }}>Save key</Btn>
        {s.apiKey && <Btn color="inherit" onError={setErr} onClick={async () => { await api('/api/setup/key', { key: '' }); await st.reload(); }}>Remove key</Btn>}
      </Stack>
    </Stack>
  </Panel>;
}

export default function Setup({ st, go }) {
  return <Page title="Setup" sub={`Your data stays in ${st.setup.home} on this computer.`}>
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 7 }}><AddServer st={st} /></Grid>
      <Grid size={{ xs: 12, lg: 5 }}><Servers st={st} go={go} /></Grid>
      <Grid size={{ xs: 12, lg: 7 }}><Ai st={st} /></Grid>
      <Grid size={{ xs: 12, lg: 5 }}><Sites st={st} /></Grid>
    </Grid>
  </Page>;
}
