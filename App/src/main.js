// Lyricster · v0.2.1.4 · Build 34 · 2026-11-28
// Hauptprozess der Desktop-App (Phase A: Gerüst mit Installer, siehe Konzept.md)
// Fenster, Einstellungen (%APPDATA%\Lyricster\Einstellungen.json), ffmpeg-Prüfung, Update, Links nach aussen.
'use strict';
const { app, BrowserWindow, ipcMain, shell, nativeTheme, Menu, screen } = require('electron');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const APP = require('./version');
const CHANGELOG = require('./changelog');
const LEGAL = require('./legal');
const upd = require('./update');

// Nur beim Entwickeln: eigener Einstellungsordner (LYR_USERDATA), damit Tests die installierte App nicht berühren
if (!app.isPackaged && process.env.LYR_USERDATA) app.setPath('userData', process.env.LYR_USERDATA);

// Nur ein Lyricster-Fenster gleichzeitig
if (!app.requestSingleInstanceLock()) { app.quit(); return; }

// ---------- Einstellungen ----------
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'Einstellungen.json');
const DEFAULTS = { theme: 'system', autoUpdate: false, hud: 100, window: null };
let settings = { ...DEFAULTS };
function loadSettings() {
  try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')) }; } catch (_) { settings = { ...DEFAULTS }; }
}
function saveSettings() {
  try { fs.mkdirSync(path.dirname(SETTINGS_FILE()), { recursive: true }); fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2)); } catch (_) {}
}
function applyTheme() { nativeTheme.themeSource = ['light', 'dark'].includes(settings.theme) ? settings.theme : 'system'; }

// ---------- ffmpeg (mitgeliefert) ----------
function ffmpegPath() {
  return app.isPackaged ? path.join(process.resourcesPath, 'ffmpeg', 'ffmpeg.exe') : path.join(__dirname, '..', 'vendor', 'ffmpeg', 'ffmpeg.exe');
}
function ffmpegInfo() {
  return new Promise(res => {
    const p = ffmpegPath();
    if (!fs.existsSync(p)) return res({ ok: false, text: 'ffmpeg fehlt (' + p + ')' });
    let out = '';
    const c = spawn(p, ['-hide_banner', '-version'], { windowsHide: true });
    c.stdout.on('data', d => { out += d; });
    c.on('error', e => res({ ok: false, text: 'ffmpeg startet nicht: ' + e.message }));
    c.on('close', code => {
      const m = out.match(/ffmpeg version (\S+)/);
      const ass = /--enable-libass/.test(out);
      res(code === 0 && m ? { ok: ass, text: 'ffmpeg ' + m[1].replace(/-.*$/, '') + (ass ? ' bereit (mit libass)' : ' ohne libass') } : { ok: false, text: 'ffmpeg antwortet nicht' });
    });
  });
}

// ---------- Fenster und HUD-Grösse ----------
// Abweichung von Regelwerk P18 (Housi, 2026-11-28): Das Fenster bleibt, wie Housi es zieht oder maximiert (Vollbild bleibt
// Vollbild), das Mausrad zoomt nicht. Die Grösse der Oberfläche (HUD) stellt Housi in den Einstellungen in Prozent ein.
// Standard 1180 x 680, Mindestgrösse 420 x 320, Grösse, Lage und Vollbild bleiben gespeichert.
const STD = { w: 1180, h: 680 }, MIN = { w: 420, h: 320 };
const HUD_STEPS = [75, 90, 100, 110, 125, 150, 175, 200];
let win = null, saveT = 0;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function applyHud() { if (win && !win.isDestroyed()) win.webContents.setZoomFactor((settings.hud || 100) / 100); }
function rememberBounds() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    if (!win || win.isDestroyed() || win.isMinimized()) return;
    const max = win.isMaximized() || win.isFullScreen();
    if (max) settings.window = { ...(settings.window || { w: STD.w, h: STD.h }), max: true };
    else { const r = win.getContentBounds(); settings.window = { x: r.x, y: r.y, w: r.width, h: r.height, max: false }; }
    saveSettings();
  }, 400);
}
function startBounds() {
  const s = settings.window;
  if (!s) return { width: STD.w, height: STD.h };
  const w = Math.max(MIN.w, s.w || STD.w), h = Math.max(MIN.h, s.h || STD.h);
  if (s.x == null || s.y == null) return { width: w, height: h };
  const area = screen.getDisplayMatching({ x: s.x, y: s.y, width: w, height: h }).workArea;
  const inside = s.x >= area.x - 50 && s.y >= area.y - 10 && s.x + 100 <= area.x + area.width && s.y + 50 <= area.y + area.height;
  return inside ? { x: s.x, y: s.y, width: Math.min(w, area.width), height: Math.min(h, area.height) } : { width: Math.min(w, area.width), height: Math.min(h, area.height) };
}
function createWindow() {
  win = new BrowserWindow({
    ...startBounds(), useContentSize: true, minWidth: MIN.w, minHeight: MIN.h, show: false, title: 'Lyricster',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0e1014' : '#fafafb',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }
  });
  win.removeMenu();
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('did-finish-load', applyHud);
  win.webContents.on('zoom-changed', (e) => e.preventDefault());   // kein Zoom über Strg + Mausrad
  win.webContents.setVisualZoomLevelLimits(1, 1);                   // kein Zoom mit zwei Fingern
  win.on('resize', rememberBounds);
  win.on('move', rememberBounds);
  win.on('maximize', rememberBounds); win.on('unmaximize', rememberBounds);
  win.on('enter-full-screen', rememberBounds); win.on('leave-full-screen', rememberBounds);
  win.once('ready-to-show', () => { if (settings.window && settings.window.max) win.maximize(); win.show(); });
  // Nur beim Entwickeln: Bildschirmfoto für Claude (LYR_SHOT=Datei, LYR_SHOT_JS=Skript vor dem Foto)
  if (!app.isPackaged && process.env.LYR_SHOT) win.webContents.once('did-finish-load', () => setTimeout(async () => {
    if (process.env.LYR_SHOT_JS) await win.webContents.executeJavaScript(process.env.LYR_SHOT_JS).catch(e => console.log('JS', e.message));
    await new Promise(r => setTimeout(r, 900));
    fs.writeFileSync(process.env.LYR_SHOT, (await win.webContents.capturePage()).toPNG()); app.quit();
  }, 1200));
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

// ---------- Schnittstelle zur Oberfläche ----------
const LINKS = {
  instagram: 'https://www.instagram.com/housi_666/',
  tiktok: 'https://www.tiktok.com/@housi_666',
  github: `https://github.com/${APP.repo}/releases`
};
ipcMain.handle('app:info', async () => ({ app: APP, changelog: CHANGELOG, legal: LEGAL, settings, hudSteps: HUD_STEPS, dark: nativeTheme.shouldUseDarkColors }));
ipcMain.handle('app:ffmpeg', () => ffmpegInfo());
ipcMain.handle('app:setting', (_e, key, value) => {
  if (!(key in DEFAULTS) || key === 'window') return settings;
  if (key === 'theme' && !['system', 'light', 'dark'].includes(value)) value = 'system';
  if (key === 'autoUpdate') value = !!value;
  if (key === 'hud') value = HUD_STEPS.includes(Number(value)) ? Number(value) : 100;
  settings[key] = value; saveSettings();
  if (key === 'theme') applyTheme();
  if (key === 'hud') applyHud();
  return settings;
});
ipcMain.handle('app:open', (_e, which) => { if (LINKS[which]) shell.openExternal(LINKS[which]); });
nativeTheme.on('updated', () => { if (win) win.webContents.send('app:theme', nativeTheme.shouldUseDarkColors); });

ipcMain.handle('upd:state', () => upd.state());
ipcMain.handle('upd:check', () => upd.check());
ipcMain.handle('upd:download', () => upd.download());
ipcMain.handle('upd:cancel', () => upd.cancel());
ipcMain.handle('upd:install', async () => {
  const s = upd.state();
  if (s.phase !== 'ready' || !s.localFile || !fs.existsSync(s.localFile)) return false;
  // Der Installer übernimmt; Lyricster schliesst sich, damit die Dateien ersetzt werden können
  const err = await shell.openPath(s.localFile);
  if (err) return false;
  setTimeout(() => app.quit(), 400);
  return true;
});
upd.onChange(s => { if (win && !win.isDestroyed()) win.webContents.send('upd:state', s); });

// ---------- Start ----------
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  loadSettings(); applyTheme();
  createWindow();
  if (settings.autoUpdate) setTimeout(() => upd.check(), 1500);   // nur suchen, nie automatisch herunterladen
});
app.on('window-all-closed', () => app.quit());
