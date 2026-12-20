// DummE desktop: runs the DummE server with Electron's built-in Node (24)
// and shows the dashboard in a window. macOS and Windows.
const { app, BrowserWindow, Notification, Menu, dialog, shell, nativeImage } = require('electron');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
const CODE = app.isPackaged ? path.join(process.resourcesPath, 'app-code') : path.resolve(__dirname, '..');
const HOME = process.env.OPS_HOME || path.join(os.homedir(), '.dumme'); // shared with `npx dumme`
const ICON = path.join(__dirname, 'build', 'icon.png');

if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId('io.github.dumme');

// Apps started from the Dock get a short PATH; agents need the user's own to find claude.
function userEnv() {
  const env = { ...process.env };
  if (!WIN) try {
    const out = execFileSync(process.env.SHELL || '/bin/zsh', ['-ilc', 'printf "__P__%s__P__" "$PATH"'], { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] });
    const m = out.match(/__P__(.*)__P__/); if (m) env.PATH = m[1];
  } catch {}
  return env;
}
function findClaude(env) {
  const names = WIN ? ['claude.exe', 'claude.cmd'] : ['claude'];
  const dirs = [...(env.PATH || '').split(path.delimiter), path.join(os.homedir(), '.local', 'bin'), path.join(os.homedir(), '.claude', 'local')];
  for (const d of dirs) for (const n of names) { const f = path.join(d, n); if (d && fs.existsSync(f)) return f; }
  return null;
}
// Stop a server started earlier with `npx dumme` on the same data folder: only one may run.
async function stopOldServer() {
  const pid = Number(fs.readFileSync(path.join(HOME, 'data', 'pid'), 'utf8').trim() || 0);
  if (!pid || WIN) return;
  // The pid file can be stale: only stop the process if it really is a DummE server.
  try { if (!execFileSync('/bin/ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }).includes('server.mjs')) return; process.kill(pid, 'SIGTERM'); } catch { return; }
  for (let i = 0; i < 30; i++) { await new Promise(r => setTimeout(r, 100)); try { process.kill(pid, 0); } catch { return; } }
}

let win = null, server = null, link = null, quitting = false, restarting = false, tail = [];
const loading = text => win?.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0d1117;color:#c9d1d9;font:15px -apple-system,Segoe UI,sans-serif">${text}</body>`));
const signIn = () => server?.stdin.writable && server.stdin.write('link\n');

function createWindow() {
  win = new BrowserWindow({
    width: 1480, height: 940, minWidth: 980, minHeight: 640, title: 'DummE', backgroundColor: '#05070b', show: false,
    icon: WIN ? ICON : undefined,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged },
  });
  win.once('ready-to-show', () => win.show());
  // Only the local dashboard opens inside the window; other links go to the browser.
  const local = u => { try { const x = new URL(u); return x.hostname === '127.0.0.1' || x.protocol === 'data:'; } catch { return false; } };
  win.webContents.on('will-navigate', (e, u) => { if (!local(u)) { e.preventDefault(); if (/^https?:/.test(u)) shell.openExternal(u); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url) && !local(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.on('close', e => { if (MAC && !quitting) { e.preventDefault(); win.hide(); } });
  win.on('closed', () => { win = null; });
  if (link) win.loadURL(link); else { loading('Starting DummE…'); signIn(); }
}
const show = () => { if (!win) createWindow(); else { win.show(); win.focus(); } };

async function startServer() {
  fs.mkdirSync(path.join(HOME, 'data'), { recursive: true });
  await stopOldServer().catch(() => {});
  const env = userEnv(), claude = findClaude(env), log = fs.createWriteStream(path.join(HOME, 'data', 'server.log'), { flags: 'a' });
  server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(CODE, 'server.mjs')], {
    cwd: CODE, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
    env: { ...env, ELECTRON_RUN_AS_NODE: '1', OPS_HOME: HOME, OPS_DESKTOP: '1', ...(claude ? { OPS_CLAUDE: claude } : {}) },
  });
  let buf = '';
  const line = l => {
    log.write(l.replace(/#[\w-]{20,}/, '#<one-time code>') + '\n'); tail = [...tail.slice(-30), l];
    if (l.startsWith('LINK ')) { link = l.slice(5).trim(); win?.loadURL(link); }
    else if (l.startsWith('NOTIFY ') && Notification.isSupported()) {
      let body = ''; try { body = JSON.parse(l.slice(7)); } catch {}
      const n = new Notification({ title: 'DummE', body }); n.on('click', show); n.show();
    }
  };
  server.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } });
  server.stderr.on('data', d => { const s = String(d).trimEnd(); log.write(s + '\n'); tail = [...tail.slice(-30), s]; });
  server.on('exit', code => {
    server = null; link = null;
    if (quitting) return;
    if (restarting) { restarting = false; return void setTimeout(startServer, 300); }
    loading('DummE stopped. Use DummE ▸ Restart server.');
    dialog.showMessageBox({ type: 'error', title: 'DummE', message: `The DummE server stopped (code ${code}).`, detail: tail.slice(-8).join('\n'), buttons: ['Restart', 'Close'] })
      .then(r => { if (r.response === 0) startServer(); });
  });
}

function menu() {
  const dumme = { label: 'DummE', submenu: [
    { label: 'Show dashboard', accelerator: 'CmdOrCtrl+1', click: show },
    { label: 'Sign in again', accelerator: 'CmdOrCtrl+Shift+L', click: signIn },
    { label: 'Restart server', click: () => { if (server) { restarting = true; server.stdin.end(); } else startServer(); } },
    { type: 'separator' },
    { label: 'Open data folder', click: () => shell.openPath(HOME) },
    { label: 'Open server log', click: () => shell.openPath(path.join(HOME, 'data', 'server.log')) },
    { label: 'Report a problem…', click: () => shell.openExternal('https://github.com/Suriyakumarvijayanayagam/DummE/issues') },
    { type: 'separator' }, { role: 'quit' },
  ] };
  const view = app.isPackaged ? { label: 'View', submenu: [{ role: 'reload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] } : { role: 'viewMenu' };
  Menu.setApplicationMenu(Menu.buildFromTemplate([...(MAC ? [{ role: 'appMenu' }] : []), dumme, { role: 'editMenu' }, view, { role: 'windowMenu' }]));
}

app.on('second-instance', show);
app.on('activate', show);
app.on('window-all-closed', () => { if (!MAC) app.quit(); });
app.on('before-quit', () => {
  quitting = true;
  if (server) { server.stdin.end(); const s = server; setTimeout(() => { try { s.kill(); } catch {} }, 3000); }
});
app.whenReady().then(() => {
  if (MAC && fs.existsSync(ICON)) app.dock?.setIcon(nativeImage.createFromPath(ICON));
  menu(); createWindow(); startServer();
});
