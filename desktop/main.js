// Vaelmoor desktop: a window around the game, plus automatic updates from GitHub releases.
// Two editions share this file. The public app updates itself from the public repository's releases.
// The Vaelmoor Admin edition carries the game master's signing key (web/admin-key.json) and is
// released only on the private repository, so it does not update itself.
const { app, BrowserWindow, Menu, ipcMain, shell, protocol } = require('electron');
const path = require('path');
const fs = require('fs');

let win = null;
let updateState = null; // last update event, so a page that loads late still hears it

// Development checks (VM_SHOT) get a throwaway data folder, so they never read or overwrite real saves.
if (process.env.VM_SHOT) app.setPath('userData', fs.mkdtempSync(path.join(require('os').tmpdir(), 'vaelmoor-test-')));

// The game is a set of ES modules, which browsers will not load from file:// pages. The app serves
// its web/ folder from app://vaelmoor/ instead; saves live under that address too.
const WEB = path.join(__dirname, 'web');
const EDITION = fs.existsSync(path.join(WEB, 'admin-key.json')) ? 'admin' : 'public';
const TITLE = EDITION === 'admin' ? 'Vaelmoor Admin' : 'Vaelmoor';
const ORIGIN = 'app://vaelmoor';
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};
function serve(request) {
  const url = new URL(request.url);
  const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  const file = path.normalize(path.join(WEB, rel));
  if (!file.startsWith(WEB + path.sep)) return new Response('Not found', { status: 404 });
  try {
    const body = fs.readFileSync(file);
    return new Response(body, { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' } });
  } catch (e) {
    return new Response('Not found', { status: 404 });
  }
}

// One copy at a time: opening the game again brings the open window forward.
if (!process.env.VM_MULTI && !app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); }
});

// The window comes back where and how big it was.
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
function loadBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(boundsFile(), 'utf8'));
    if (b && b.width >= 960 && b.height >= 600) return b;
  } catch (e) {}
  return null;
}
function saveBounds() {
  if (!win || win.isDestroyed()) return;
  try {
    const b = { ...win.getNormalBounds(), max: win.isMaximized(), full: win.isFullScreen() };
    fs.writeFileSync(boundsFile(), JSON.stringify(b));
  } catch (e) {}
}

function createWindow() {
  const b = loadBounds();
  win = new BrowserWindow({
    width: b ? b.width : 1280,
    height: b ? b.height : 800,
    ...(b && Number.isFinite(b.x) ? { x: b.x, y: b.y } : {}),
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#06080b',
    title: TITLE,
    icon: path.join(WEB, 'icon.png'),
    autoHideMenuBar: true,
    // development checks open the window without taking keyboard focus from whatever the user is doing
    show: !process.env.VM_SHOT,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // development checks keep drawing while their window sits behind others
      backgroundThrottling: !process.env.VM_SHOT,
    },
  });
  if (b && b.max) win.maximize();
  if (b && b.full) win.setFullScreen(true);
  win.on('close', saveBounds);
  Menu.setApplicationMenu(null);
  win.loadURL(`${ORIGIN}/index.html${process.env.VM_PLAY ? '?vmtest' : ''}`);

  // Links open in the browser; the game window never navigates away.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(ORIGIN + '/')) e.preventDefault();
  });
  // F11 toggles full screen.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
  });

  // Development check: VM_SHOT=<file.png> saves a picture of the window and quits.
  // With VM_PLAY=1 it starts a new game first, so the picture shows the world rather than the title.
  if (process.env.VM_SHOT) {
    win.showInactive();
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        // with VM_PLAY=1, make a throwaway account and hero and walk into the world
        if (process.env.VM_PLAY) {
          await win.webContents.executeJavaScript(`(async () => {
            const $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));
            for (let i = 0; i < 40 && $('acct').classList.contains('hidden'); i++) await wait(250);
            $('acctName').value = '${process.env.VM_NAME || 'AppTester'}'; $('acctPass').value = 'apptest-pass1'; $('acctPass2').value = 'apptest-pass1'; $('acctGo').click();
            for (let i = 0; i < 40 && $('cc').classList.contains('hidden'); i++) await wait(250);
            if ('${process.env.VM_CLASS || ''}') document.querySelector('#ccClass [data-c=${process.env.VM_CLASS || 'x'}]').click();
            $('ccName').value = '${process.env.VM_NAME || 'Apphero'}'; $('ccGo').click();
            for (let i = 0; i < 80 && window.__v && window.__v.G.mode !== 'world'; i++) await wait(250);
            window.__v.G.todOverride = 0.4;
            await wait(Number('${process.env.VM_WAIT || 0}'));
            ${process.env.VM_JS ? process.env.VM_JS + ';' : ''}
            if ('${process.env.VM_SAY || ''}') { const n = await import('./src/net.js'); n.sendChat('g', '${process.env.VM_SAY || ''}'); await wait(3000); }
            return 'ok';
          })()`).catch((e) => console.error(e));
          await new Promise((r) => setTimeout(r, 4000));
        }
        const report = await win.webContents.executeJavaScript(
          "JSON.stringify({ test: window.__testOut, mode: window.__v && window.__v.G.mode, desktop: !!window.vmDesktop, admin: window.__v && window.__v.G.isAdmin, edition: window.vmDesktop && window.vmDesktop.edition, role: window.vmRoom && window.vmRoom.role(), online: window.__v && window.__v.G.netState && window.__v.G.netState.online.map(o => o.name + (o.gm ? ' [GM]' : '')), chat: [...document.querySelectorAll('#chatLog .m')].slice(-3).map(e => e.textContent), classes: [...document.querySelectorAll('#ccClass .card b')].map(b => b.textContent), net: window.__v && window.__v.G.netState && window.__v.G.netState.state, zone: (document.getElementById('zoneName') || {}).textContent })").catch((e) => String(e));
        console.log('VM_REPORT', report);
        const img = await win.webContents.capturePage();
        fs.writeFileSync(process.env.VM_SHOT, img.toPNG());
        app.quit();
      }, Number(process.env.VM_SHOT_DELAY || 12000));
    });
    win.webContents.on('console-message', (e) => {
      const lvl = e.level !== undefined ? e.level : 0;
      if (lvl === 'error' || lvl === 3) console.log('PAGE ERROR', e.message);
    });
  }
}

function setupUpdates() {
  if (!app.isPackaged || EDITION === 'admin') return;
  let autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (e) {
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  const send = (type, info) => {
    updateState = { type, version: info && info.version };
    if (win && !win.isDestroyed()) win.webContents.send('vm-update', updateState);
  };
  autoUpdater.on('update-available', (info) => send('available', info));
  autoUpdater.on('update-downloaded', (info) => send('ready', info));
  autoUpdater.on('error', () => {});
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  check();
  setInterval(check, 30 * 60 * 1000);
  ipcMain.on('vm-restart', () => autoUpdater.quitAndInstall());
}

ipcMain.handle('vm-update-state', () => updateState);
ipcMain.handle('vm-version', () => app.getVersion());
ipcMain.on('vm-edition', (e) => { e.returnValue = EDITION; });
ipcMain.on('vm-fullscreen', () => { if (win && !win.isDestroyed()) win.setFullScreen(!win.isFullScreen()); });
ipcMain.on('vm-quit', () => app.quit());

app.whenReady().then(() => {
  protocol.handle('app', serve);
  createWindow();
  setupUpdates();
});
app.on('window-all-closed', () => app.quit());
