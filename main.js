const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, nativeImage } = require('electron');
const fs = require('fs'), path = require('path');
const providers = require('./providers');
const assets = require('./config/assets');

let win, tray, paused = false, quitting = false, busy = false;
const file = n => path.join(app.getPath('userData'), n);
const read = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
const write = (n, v) => { fs.writeFileSync(file(n) + '.tmp', JSON.stringify(v)); fs.renameSync(file(n) + '.tmp', file(n)); };
const assetId = a => `${a.provider}:${a.symbol}`;

async function history(id, tf, from, to) {
  const a = assets.find(x => assetId(x) === id);
  const key = `cache-${id}-${tf}-${new Date(from).toISOString().slice(0, 10)}.json`.replace(/[:/]/g, '_');
  const hit = read(key, null);
  if (hit && Date.now() - hit.saved < 60000 && to >= hit.saved - 60000) return hit.rows;
  try {
    const rows = await providers[a.provider].getHistory(a.symbol, tf, from, to);
    if (to > Date.now() - 86400000) write(key, { saved: Date.now(), rows });
    return rows;
  } catch (e) {
    if (hit) return hit.rows.filter(r => r.timestamp <= to); // offline fallback
    throw e;
  }
}

async function checkAlerts() {
  if (paused || busy) return;
  busy = true;
  const fired = [];
  const rules = read('alerts.json', []);
  for (const r of rules.filter(x => x.active)) {
    const a = assets.find(x => assetId(x) === r.asset);
    if (!a) continue;
    try {
      const { price } = await providers[a.provider].getCurrentPrice(a.symbol);
      const hit = r.op === '>=' ? price >= r.value : r.op === '<=' ? price <= r.value
        : r.last != null && (r.last - r.value) * (price - r.value) <= 0 && r.last !== price;
      // Repeating level rules fire once per entry into the zone
      const fire = hit && (r.op === 'cross' || !r.inZone);
      fired.push({ id: r.id, last: price, inZone: hit, fire, text: `${a.name}: ${price} (${r.op} ${r.value})` });
    } catch (e) { console.error(e.message); }
  }
  const current = read('alerts.json', []); // the user may have edited rules meanwhile
  for (const f of fired) {
    const r = current.find(x => x.id === f.id);
    if (!r) continue;
    r.last = f.last; r.inZone = f.inZone;
    if (!f.fire) continue;
    if (!r.repeat) r.active = false;
    new Notification({ title: 'Ценовой алерт', body: f.text }).show();
    const mp3 = file('alert.mp3');
    win.webContents.send('alert', { text: f.text, mp3: fs.existsSync(mp3) ? require('url').pathToFileURL(mp3).href : null });
    if (read('settings.json', {}).popup) {
      win.show(); win.setAlwaysOnTop(true); win.focus();
      setTimeout(() => win.setAlwaysOnTop(false), 5000);
    }
  }
  write('alerts.json', current);
  busy = false;
}

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(async () => {
  app.setAppUserModelId('local.market.terminal');
  win = new BrowserWindow({
    width: 1280, height: 800, backgroundColor: '#101a24', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' }
  });
  win.loadFile('index.html');
  win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); } });
  app.on('second-instance', () => win.show());
  app.on('before-quit', () => { quitting = true; });

  // Tray icon is generated in code (16x16 solid square), so no image file is needed
  const px = Buffer.alloc(16 * 16 * 4);
  for (let i = 0; i < px.length; i += 4) px.set([60, 180, 240, 255], i); // BGRA
  tray = new Tray(nativeImage.createFromBitmap(px, { width: 16, height: 16 }));
  tray.setToolTip('Market Terminal');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Открыть', click: () => win.show() },
    { label: 'Пауза уведомлений', type: 'checkbox', click: i => { paused = i.checked; } },
    { label: 'Выход', click: () => app.quit() }
  ]));
  tray.on('double-click', () => win.show());

  ipcMain.handle('assets', () => assets.map(a => ({ ...a, id: assetId(a) })));
  ipcMain.handle('history', (_e, ...args) => history(...args));
  ipcMain.handle('load', (_e, n) => read(n === 'alerts' ? 'alerts.json' : 'settings.json', n === 'alerts' ? [] : {}));
  ipcMain.handle('save', (_e, n, v) => {
    write(n === 'alerts' ? 'alerts.json' : 'settings.json', v);
    // The portable exe unpacks to a temp folder, so register the original file
    if (n === 'settings') app.setLoginItemSettings({ openAtLogin: !!v.autostart, path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath });
  });
  setInterval(() => checkAlerts().catch(e => { busy = false; console.error(e); }), 20000);
});
