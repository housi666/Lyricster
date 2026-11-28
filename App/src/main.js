// Lyricster · v0.2.1.0 · Build 30 · 28.11.2026
// Hauptprozess der Desktop-App (Phase A: Gerüst mit Installer, siehe Konzept.md)
// Fenster, Einstellungen (%APPDATA%\Lyricster\Einstellungen.json), ffmpeg-Prüfung, Update, Links nach aussen.
'use strict';
const { app, BrowserWindow, ipcMain, shell, nativeTheme, Menu } = require('electron');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const APP = require('./version');
const CHANGELOG = require('./changelog');
const LEGAL = require('./legal');
const upd = require('./update');

// Nur ein Lyricster-Fenster gleichzeitig
if (!app.requestSingleInstanceLock()) { app.quit(); return; }

// ---------- Einstellungen ----------
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'Einstellungen.json');
const DEFAULTS = { theme: 'system', zoom: 1, autoUpdate: false };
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

// ---------- Fenster ----------
let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 900, minHeight: 600, show: false, title: 'Lyricster',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0e1014' : '#fafafb',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }
  });
  win.removeMenu();
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.setZoomFactor(settings.zoom || 1);
  win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(settings.zoom || 1));
  win.once('ready-to-show', () => win.show());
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
ipcMain.handle('app:info', async () => ({ app: APP, changelog: CHANGELOG, legal: LEGAL, settings, dark: nativeTheme.shouldUseDarkColors }));
ipcMain.handle('app:ffmpeg', () => ffmpegInfo());
ipcMain.handle('app:setting', (_e, key, value) => {
  if (!(key in DEFAULTS)) return settings;
  if (key === 'zoom') value = Math.min(2, Math.max(0.5, Math.round(Number(value) * 100) / 100 || 1));
  if (key === 'theme' && !['system', 'light', 'dark'].includes(value)) value = 'system';
  if (key === 'autoUpdate') value = !!value;
  settings[key] = value; saveSettings();
  if (key === 'theme') applyTheme();
  if (key === 'zoom' && win) win.webContents.setZoomFactor(value);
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
