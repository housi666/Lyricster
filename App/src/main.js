// Lyricster · v0.3.15.0 · Build 81 · 2026-12-05
// Hauptprozess der Desktop-App (Phase A Gerüst, Phase B Projekte und Import, Phase C TapTool und Renderer, Phase D Claude, siehe Konzept.md)
// Fenster, Einstellungen (%APPDATA%\Lyricster\Einstellungen.json), ffmpeg-Prüfung, Update, Projekte, Links nach aussen.
'use strict';
const { app, BrowserWindow, ipcMain, shell, nativeTheme, Menu, screen, dialog, protocol, nativeImage, net } = require('electron');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { pathToFileURL } = require('url'), { Readable } = require('stream');
const APP = require('./version');
const CHANGELOG = require('./changelog');
const LEGAL = require('./legal');
const upd = require('./update');
const prj = require('./projects');
const rnd = require('./render');
const cla = require('./claude');
const lyr = require('./lyrics');

// TapTool und Renderer (Tools/): beim Entwickeln direkt aus dem Projektordner, installiert aus resources\lyr
const TOOLS_ROOT = app.isPackaged ? path.join(process.resourcesPath, 'lyr') : path.join(__dirname, '..', '..');
let tapPort = 0;

// Eigenes Protokoll für Bilder aus den Songordnern (Vorschaubilder), nur lesend und nur innerhalb des Projektordners
protocol.registerSchemesAsPrivileged([{ scheme: 'lyr-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

// Nur beim Entwickeln: eigener Einstellungsordner (LYR_USERDATA), damit Tests die installierte App nicht berühren
if (!app.isPackaged && process.env.LYR_USERDATA) app.setPath('userData', process.env.LYR_USERDATA);

// Nur ein Lyricster-Fenster gleichzeitig
if (!app.requestSingleInstanceLock()) { app.quit(); return; }

// ---------- Einstellungen ----------
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'Einstellungen.json');
const DEFAULTS = { theme: 'system', autoUpdate: false, claude: false, tapLag: null, links: [], logo: 'housi', logoFile: '', hud: 100, volume: 100, claudePath: '', window: null, projects: null, lastVersion: null };
let settings = { ...DEFAULTS };
function loadSettings() {
  try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')) }; } catch (_) { settings = { ...DEFAULTS }; }
}
function saveSettings() {
  try { fs.mkdirSync(path.dirname(SETTINGS_FILE()), { recursive: true }); fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2)); } catch (_) {}
}
function applyTheme() { nativeTheme.themeSource = ['light', 'dark'].includes(settings.theme) ? settings.theme : 'system'; }

// ---------- Projektordner (F10, Housi 2026-11-29): jeder Song ist ein frei gewählter Ordner ----------
// Gespeichert wird nur die Liste der Ordner. Beim ersten Start werden die bisherigen Songordner übernommen.
function setupProjects() {
  prj.setup({ ffmpeg: ffmpegPath(), registry: { get: () => settings.projects || [], save: list => { settings.projects = list; saveSettings(); } } });
  if (!Array.isArray(settings.projects)) {
    settings.projects = [];
    prj.migrate(path.join(app.getPath('desktop'), 'Claude', 'Lyricster', 'Songs'));
    delete settings.projectsDir; saveSettings();
  }
  prj.fixNames();   // ältere Einträge bekommen einen Songnamen (z. B. «Scheissegal» statt «Lyric Video»)
}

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
  win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});   // kein Zoom mit zwei Fingern
  // Maus-Seitentasten Zurück/Vor (Housi 29.11.2026): Windows meldet sie als app-command, auch wenn die Maus über dem TapTool steht
  win.on('app-command', (_e, cmd) => {
    if (cmd === 'browser-backward') win.webContents.send('nav:go', 'back');
    if (cmd === 'browser-forward') win.webContents.send('nav:go', 'forward');
  });
  win.on('resize', rememberBounds);
  win.on('move', rememberBounds);
  win.on('maximize', rememberBounds); win.on('unmaximize', rememberBounds);
  win.on('enter-full-screen', rememberBounds); win.on('leave-full-screen', rememberBounds);
  win.on('close', e => {
    if (!rnd.busy() || win.forceClose) return;
    const c = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Weiter rendern', 'Abbrechen und beenden'], defaultId: 0, cancelId: 0,
      title: 'Lyricster', message: 'Es läuft noch ein Render.', detail: 'Beim Beenden wird er abgebrochen; die angefangene Datei wird gelöscht.' });
    if (c === 0) { e.preventDefault(); return; }
    for (const j of rnd.state().jobs) if (j.state === 'läuft') rnd.cancel(j.id);
  });
  win.once('ready-to-show', () => { if (settings.window && settings.window.max) win.maximize(); win.show(); });
  // Nur beim Entwickeln: Bildschirmfoto für Claude (LYR_SHOT=Datei, LYR_SHOT_JS=Skript vor dem Foto)
  if (!app.isPackaged && process.env.LYR_SHOT) win.webContents.once('did-finish-load', () => setTimeout(async () => {
    if (process.env.LYR_SHOT_JS) console.log('JS', await win.webContents.executeJavaScript('(async()=>{try{return await (' + process.env.LYR_SHOT_JS + ')}catch(e){return "FEHLER "+e.message}})()').catch(e => e.message));
    await new Promise(r => setTimeout(r, 900));
    fs.writeFileSync(process.env.LYR_SHOT, (await win.webContents.capturePage()).toPNG()); app.quit();
  }, 1200));
  win.loadFile(path.join(__dirname, 'ui', 'index.html')).catch(() => {});
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

// ---------- Schnittstelle zur Oberfläche ----------
const LINKS = {
  instagram: 'https://www.instagram.com/housi_666/',
  tiktok: 'https://www.tiktok.com/@housi_666',
  github: `https://github.com/${APP.repo}/releases`
};
// Regelwerk E14: nach einem Update zeigt Lyricster beim ersten Start einmal die Neuheiten der neuesten Version
let newsChecked = false, showNews = false;
ipcMain.handle('app:roles', () => prj.ROLES);
ipcMain.handle('app:info', async () => {
  if (!newsChecked) {
    newsChecked = true;
    const now = APP.version + '/' + APP.build;
    showNews = !!settings.lastVersion && settings.lastVersion !== now;   // Erstinstallation: nichts zeigen
    if (settings.lastVersion !== now) { settings.lastVersion = now; saveSettings(); }
  }
  return { app: APP, changelog: CHANGELOG, legal: LEGAL, settings, hudSteps: HUD_STEPS, dark: nativeTheme.shouldUseDarkColors, showNews };
});
ipcMain.handle('app:ffmpeg', () => ffmpegInfo());
ipcMain.handle('app:setting', (_e, key, value) => {
  if (!(key in DEFAULTS) || key === 'window' || key === 'lastVersion' || key === 'projects') return settings;
  if (key === 'theme' && !['system', 'light', 'dark'].includes(value)) value = 'system';
  if (key === 'autoUpdate' || key === 'claude') value = !!value;
  if (key === 'tapLag') value = value === null || value === '' || !Number.isFinite(Number(value)) ? null : Math.round(Math.min(1000, Math.max(-1000, Number(value))));
  if (key === 'links') value = (Array.isArray(value) ? value : []).map(x => String(x).replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean).slice(0, 10);   // Build 96: eigene Links
  if (key === 'logo') value = ['housi', 'eigen', 'aus'].includes(value) ? value : 'housi';   // Build 97: Logo im Video
  if (key === 'logoFile') return settings;                                                    // nur über «Logo wählen»
  if (key === 'hud') value = HUD_STEPS.includes(Number(value)) ? Number(value) : 100;
  if (key === 'volume') value = Number.isFinite(Number(value)) ? Math.round(Math.min(100, Math.max(0, Number(value)))) : 100;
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
  if (rnd.busy()) return false;   // erst installieren, wenn kein Render mehr läuft
  // Der Installer übernimmt; Lyricster schliesst sich, damit die Dateien ersetzt werden können
  const err = await shell.openPath(s.localFile);
  if (err) return false;
  setTimeout(() => app.quit(), 400);
  return true;
});
upd.onChange(s => { if (win && !win.isDestroyed()) win.webContents.send('upd:state', s); });

// ---------- Projekte ----------
const safe = fn => async (_e, ...a) => { try { return { ok: true, data: await fn(...a) }; } catch (e) { return { ok: false, error: e.message }; } };
const sendProgress = p => win && win.webContents.send('prj:progress', p);
ipcMain.handle('prj:list', safe(() => prj.list()));
ipcMain.handle('prj:open', safe(id => prj.open(id, APP)));
ipcMain.handle('prj:role', safe((id, role, rel) => prj.setRole(id, role, rel, APP)));
ipcMain.handle('prj:imageUse', safe(id => prj.imageUse(id)));
ipcMain.handle('prj:bgPart', safe((id, teil, bg, depth) => prj.setBgPart(id, teil, bg, depth, APP)));
ipcMain.handle('prj:bpm', safe((id, bpm) => prj.setBpm(id, bpm, APP)));
ipcMain.handle('prj:analyse', safe(id => prj.analyse(id, APP)));
ipcMain.handle('prj:import', safe((id, files, target) => prj.importFiles(id, (files || []).filter(f => typeof f === 'string'), APP, sendProgress, typeof target === 'string' ? target : 'auto')));
// Import in zwei Schritten (Housi 29.11.2026): Dateien wählen, dann den Zielordner
ipcMain.handle('prj:pickFiles', safe(async id => {
  const all = [...prj.EXT.audio, ...prj.EXT.image, ...prj.EXT.video, ...prj.EXT.text].map(e => e.slice(1));
  const r = await dialog.showOpenDialog(win, { title: 'Dateien für den Song wählen', defaultPath: app.getPath('downloads'), properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Audio, Bilder, Videos, Text', extensions: all }] });
  return r.canceled ? null : r.filePaths;
}));
ipcMain.handle('prj:targets', safe(id => prj.importTargets(id)));
ipcMain.handle('prj:pickDir', safe(async id => {
  const r = await dialog.showOpenDialog(win, { title: 'Zielordner wählen oder neu anlegen', defaultPath: prj.dirOf(id) || undefined, properties: ['openDirectory', 'createDirectory'] });
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
}));
ipcMain.handle('prj:importDialog', safe(async id => {
  const all = [...prj.EXT.audio, ...prj.EXT.image, ...prj.EXT.video, ...prj.EXT.text].map(e => e.slice(1));
  const r = await dialog.showOpenDialog(win, { title: 'Dateien in den Songordner kopieren', defaultPath: app.getPath('downloads'), properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Audio, Bilder, Videos, Text', extensions: all }] });
  if (r.canceled || !r.filePaths.length) return null;
  return prj.importFiles(id, r.filePaths, APP, sendProgress);
}));
// Ordner hinzufügen: per Dialog (Ordner wählen oder neu anlegen) oder per Ziehen (Pfade)
ipcMain.handle('prj:addDialog', safe(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Songordner wählen oder neu anlegen', defaultPath: app.getPath('music'), properties: ['openDirectory', 'createDirectory', 'multiSelections'] });
  if (r.canceled || !r.filePaths.length) return null;
  return r.filePaths.map(d => prj.add(d));
}));
ipcMain.handle('prj:add', safe(dirs => (dirs || []).filter(d => typeof d === 'string').map(d => prj.add(d))));
ipcMain.handle('prj:remove', safe(id => prj.remove(id)));
ipcMain.handle('prj:setName', safe((id, name) => prj.setName(id, name, APP)));
ipcMain.handle('prj:fx', safe((id, patch) => prj.setFx(id, patch, APP)));
ipcMain.handle('prj:textFile', safe((id, file) => prj.setTextFile(id, file, APP)));
ipcMain.handle('prj:audioRole', safe((id, rel, role) => prj.setAudioRole(id, rel, role, APP)));
ipcMain.handle('prj:removeFolder', safe((id, key) => prj.removeFolder(id, key)));
ipcMain.handle('prj:addFolderDialog', safe(async id => {
  const r = await dialog.showOpenDialog(win, { title: 'Weitere Ordner für diesen Song wählen (nur lesen)', defaultPath: prj.dirOf(id) || undefined, properties: ['openDirectory', 'multiSelections'] });
  if (r.canceled || !r.filePaths.length) return null;
  let s = null; for (const d of r.filePaths) s = prj.addFolder(id, d);
  return s;
}));
// In die Projektansicht gezogen: Ordner werden weitere Ordner; Dateien gibt es zurück, damit Housi den Zielordner wählt
ipcMain.handle('prj:drop', safe(async (id, paths) => {
  const list = (paths || []).filter(p => typeof p === 'string');
  const dirs = list.filter(p => { try { return fs.statSync(p).isDirectory(); } catch (_) { return false; } });
  const files = list.filter(p => !dirs.includes(p));
  const errors = [];
  for (const d of dirs) { try { prj.addFolder(id, d); } catch (e) { errors.push(path.basename(d) + ': ' + e.message); } }
  return { results: [], files, status: prj.status(id), folders: dirs.length - errors.length, errors };
}));
ipcMain.handle('prj:relink', safe(async id => {
  const r = await dialog.showOpenDialog(win, { title: 'Neuen Ort des Songordners wählen', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths.length) return null;
  return prj.relink(id, r.filePaths[0]);
}));
ipcMain.handle('prj:reveal', safe(id => { const d = prj.dirOf(id); if (d && fs.existsSync(d)) shell.openPath(d); }));

// lyr-media://song/<Song>/<Pfad>?thumb=1  ->  Bild aus dem Songordner (Vorschau verkleinert als JPEG)
const thumbs = new Map();
function mediaResponse(req) {
  const u = new URL(req.url), parts = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const file = parts.length >= 2 ? prj.mediaPath(parts[0], parts.slice(1).join('/')) : null;
  const kind = file && fs.existsSync(file) ? prj.kindOf(file) : null;
  if (kind === 'video') return videoResponse(req, file);
  if (kind === 'audio') return videoResponse(req, file, AUDIO_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');   // Abspielen im Texteditor (Build 81)
  if (kind !== 'image') return new Response('nicht gefunden', { status: 404 });
  if (u.searchParams.get('thumb')) {
    const st = fs.statSync(file), key = file + '|' + st.mtimeMs;
    if (!thumbs.has(key)) { const img = nativeImage.createFromPath(file); thumbs.set(key, img.isEmpty() ? null : img.resize({ width: 480, quality: 'good' }).toJPEG(82)); }
    const buf = thumbs.get(key);
    return buf ? new Response(buf, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store' } }) : new Response('kein Bild', { status: 415 });
  }
  return net.fetch(pathToFileURL(file).toString());
}

const AUDIO_TYPES = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.flac': 'audio/flac', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aif': 'audio/aiff', '.aiff': 'audio/aiff' };
function videoResponse(req, file, audioType) {
  const size = fs.statSync(file).size, type = audioType || (/\.webm$/i.test(file) ? 'video/webm' : 'video/mp4');
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) return new Response(Readable.toWeb(fs.createReadStream(file)), { status: 200, headers: { 'content-type': type, 'content-length': String(size), 'accept-ranges': 'bytes' } });
  const start = m[1] ? Number(m[1]) : 0, end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status: 206,
    headers: { 'content-type': type, 'content-length': String(end - start + 1), 'content-range': `bytes ${start}-${end}/${size}`, 'accept-ranges': 'bytes' } });
}

// ---------- TapTool (Phase C): der bisherige Server läuft in der App, nur auf 127.0.0.1 ----------
function startTapServer() {
  const { createTapServer } = require(path.join(TOOLS_ROOT, 'Tools', 'server.js'));
  const srv = createTapServer({
    root: TOOLS_ROOT, appMode: true,
    resolve: id => { const d = prj.dirOf(id); return d ? { dir: d, name: prj.nameOf(id), audio: prj.audioPath(id), extra: prj.extraDirs(id), textFile: prj.textPath(id) } : null; },
    list: () => [],
    audioOf: id => { const s = prj.status(id); return s && s.audio ? path.basename(s.audio.file) : null; }
  });
  // fester Port, damit das TapTool seine Latenz im Browser-Speicher behält; ist er besetzt, ein freier
  srv.on('error', () => srv.listen(0, '127.0.0.1'));
  srv.on('listening', () => { tapPort = srv.address().port; });
  srv.listen(5178, '127.0.0.1');
}
ipcMain.handle('tap:url', safe(async (id, newText) => {
  const s = prj.status(id); if (!s || s.missing) throw new Error('Projekt nicht gefunden');
  if (!tapPort) throw new Error('TapTool startet noch, bitte gleich nochmals');
  if (!s.text) {
    if (!newText) return { needText: true, hasAudio: !!s.audio };
    const r = await net.fetch(`http://127.0.0.1:${tapPort}/api/newtext?song=${encodeURIComponent(id)}`, { method: 'POST' });
    if (!r.ok) throw new Error(await r.text());
  }
  const q = new URLSearchParams({ id, song: s.name, vol: String(settings.volume ?? 100) }); if (newText) q.set('text', '1');
  return { url: `http://127.0.0.1:${tapPort}/Tools/tap.html?${q}` };
}));

// ---------- Rendern (Phase C) ----------
const sendRender = st => { if (win && !win.isDestroyed()) win.webContents.send('rnd:state', st); };
ipcMain.handle('rnd:state', safe(() => rnd.state()));
ipcMain.handle('rnd:frames', safe((id, times, seite) => {
  const s = prj.status(id); if (!s || s.missing || !s.timing || !s.timing.done) throw new Error('Für Prüfbilder braucht es mindestens eine getippte Zeile');
  const t = (Array.isArray(times) ? times : []).map(Number).filter(x => x >= 0 && x < 3600).slice(0, 12);
  if (!t.length) throw new Error('Bitte Zeiten in Sekunden angeben, z. B. 13.5, 20');
  return rnd.add({ projectId: id, name: s.name, dir: s.dir, audio: prj.audioPath(id), click: prj.clickPath(id), stems: prj.stemPaths(id), kind: 'frames', times: t, seite: seite === 'hoch' ? 'hoch' : 'quer', logo: logoArg(), ...prj.layerPaths(id) });
}));
// Logo für den Renderer (Build 97): eigenes Bild, «aus» oder nichts (= Housi-Logo)
const logoArg = () => settings.logo === 'aus' ? 'aus' : settings.logo === 'eigen' && settings.logoFile && fs.existsSync(settings.logoFile) ? settings.logoFile : null;
// Rendern (Build 97): ein Knopf, Format und Auflösung im Fenster. o = { inhalt: video|textspur, codec, res, fps, qualitaet }
const R_CODECS = ['h264', 'h265', 'prores', 'vp9', 'prores4444'], R_RES = [2160, 1440, 1080, 720], R_FPS = [24, 25, 30, 50, 60];
const CODEC_NAMES = { h264: 'MP4 H.264', h265: 'MP4 H.265', prores: 'MOV ProRes 422', vp9: 'WebM VP9', prores4444: 'MOV ProRes 4444' };
const RES_NAMES = { 2160: '4K', 1440: '1440p', 1080: '1080p', 720: '720p' };
ipcMain.handle('rnd:full', safe((id, o) => {
  const s = prj.status(id); if (!s || s.missing || !s.timing || !s.timing.done) throw new Error('Zum Rendern braucht es mindestens eine getippte Zeile');
  o = o && typeof o === 'object' ? o : {};
  // Build 98 (Housi): drei Inhalte, Ton wahlweise. Ältere Angaben (Build 97): «video» = mit Hintergrund, «textspur» = nur Text
  const lp = prj.layerPaths(id);
  const inhalt = ['text', 'atmo', 'bild'].includes(o.inhalt) ? o.inhalt : o.inhalt === 'textspur' ? 'text' : lp.bg ? 'bild' : 'text';
  if (inhalt === 'bild' && !lp.bg) throw new Error('Für «Text, Atmosphäre und Hintergrund» zuerst unter Bilder einen Hintergrund wählen');
  const ton = typeof o.ton === 'boolean' ? o.ton : inhalt === 'bild';
  let codec = R_CODECS.includes(o.codec) ? o.codec : 'h264'; if (codec === 'prores4444' && inhalt === 'bild') codec = 'prores';
  const res = R_RES.includes(Number(o.res)) ? Number(o.res) : 2160, fps = R_FPS.includes(Number(o.fps)) ? Number(o.fps) : 60;
  const qualitaet = o.qualitaet === 'schnell' ? 'schnell' : 'hoch';
  const logo = logoArg(), seite = o.seite === 'hoch' ? 'hoch' : 'quer';
  const title = (inhalt === 'text' ? 'Nur Text' : inhalt === 'atmo' ? 'Text + Atmosphäre' : qualitaet === 'schnell' ? 'Entwurf' : 'Video') + ' ' + RES_NAMES[res] + fps + (seite === 'hoch' ? ' 9:16' : '') + ' · ' + CODEC_NAMES[codec] + (inhalt === 'bild' ? (ton ? '' : ' · ohne Ton') : (ton ? ' · mit Ton' : ''));
  return rnd.add({ projectId: id, name: s.name, dir: s.dir, audio: prj.audioPath(id), click: prj.clickPath(id), stems: prj.stemPaths(id), kind: 'full',
    format: inhalt === 'text' ? 'textspur' : 'video', inhalt, ton, opts: { codec, res, fps, qualitaet }, seite, logo, title, ...(inhalt === 'bild' ? lp : { bg: null, depth: null, bgParts: null }) });
}));
// Eigenes Logo (Build 97): Bild wählen, wird in den Einstellungsordner kopiert (bleibt, auch wenn das Original verschoben wird)
ipcMain.handle('app:pickLogo', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Logo wählen (am besten PNG mit transparentem Hintergrund)', properties: ['openFile'], filters: [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
  if (r.canceled || !r.filePaths[0]) return settings;
  const src = r.filePaths[0], dir = path.join(app.getPath('userData'), 'Logo');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) try { fs.rmSync(path.join(dir, f), { force: true }); } catch (_) {}
  const dst = path.join(dir, 'logo' + path.extname(src).toLowerCase());
  fs.copyFileSync(src, dst);
  settings.logoFile = dst; settings.logo = 'eigen'; saveSettings();
  return settings;
});
ipcMain.handle('app:logoPreview', () => {
  if (!settings.logoFile || !fs.existsSync(settings.logoFile)) return null;
  const im = nativeImage.createFromPath(settings.logoFile); if (im.isEmpty()) return null;
  const sz = im.getSize(); return { url: im.resize({ height: Math.min(120, sz.height) }).toDataURL(), w: sz.width, h: sz.height, name: path.basename(settings.logoFile) };
});
ipcMain.handle('rnd:cancel', safe(jobId => rnd.cancel(jobId)));
// Schnitt: wo im Master Ton ist (gleiche Messung wie im Renderer: unter -50 dB länger als 0,4 s gilt als Stille)
const silenceCache = new Map();
ipcMain.handle('rnd:silence', safe(id => {
  const f = prj.audioPath(id); if (!f || !fs.existsSync(f)) return null;
  const key = f + '|' + fs.statSync(f).mtimeMs; if (silenceCache.has(key)) return silenceCache.get(key);
  const r = require('child_process').spawnSync(ffmpegPath(), ['-hide_banner', '-nostats', '-i', f, '-af', 'silencedetect=noise=-50dB:d=0.4', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  const e = r.stderr || '', dm = /Duration: (\d+):(\d+):([\d.]+)/.exec(e), dur = dm ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : null;
  const starts = [...e.matchAll(/silence_start: ([\d.]+)/g)].map(m => Number(m[1])), ends = [...e.matchAll(/silence_end: ([\d.]+)/g)].map(m => Number(m[1]));
  let a = 0, b = dur;
  if (starts.length && starts[0] < 0.05 && ends.length) a = ends[0];
  if (dur && starts.length && (ends.length < starts.length || ends[ends.length - 1] >= dur - 0.05)) b = starts[starts.length - 1];
  const out = { dur, a, b }; silenceCache.set(key, out); return out;
}));
// ---------- Schreibwerkzeug (Build 60): Text schreiben, reparieren, importieren, als PDF und DOCX exportieren ----------
ipcMain.handle('txt:get', safe(id => prj.readLineText(id)));
ipcMain.handle('txt:save', safe((id, text, mtime) => prj.saveLineText(id, String(text || ''), Number(mtime) || 0, APP)));
ipcMain.handle('txt:repair', safe((text, song) => lyr.repair(String(text || ''), { song })));
ipcMain.handle('txt:importDialog', safe(async id => {
  const r = await dialog.showOpenDialog(win, { title: 'Text importieren (wird aufgeräumt, du siehst vorher das Ergebnis)', defaultPath: prj.dirOf(id) || app.getPath('documents'), properties: ['openFile'],
    filters: [{ name: 'Text, Word, PDF', extensions: ['txt', 'docx', 'pdf', 'md'] }] });
  if (r.canceled || !r.filePaths.length) return null;
  return { file: path.basename(r.filePaths[0]), ...(await lyr.importFile(r.filePaths[0], prj.nameOf(id))) };
}));
// Export in den Hauptordner des Songs, nie überschreiben («… (2).pdf»)
ipcMain.handle('txt:export', safe(async (id, text, kind) => {
  const s = prj.status(id); if (!s || s.missing) throw new Error('Projekt nicht gefunden');
  const info = lyr.sheetInfo(String(text || ''), s.name);
  if (kind === 'docx') { const f = lyr.freeName(s.dir, info.title, '.docx'); fs.writeFileSync(f, lyr.toDocx(String(text || ''), s.name)); return { file: path.basename(f), path: f }; }
  const { html } = lyr.sheetHtml(String(text || ''), s.name, true);
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, displayHeaderFooter: true, ...lyr.printTemplates(info),
      margins: { marginType: 'custom', top: 2.56 / 2.54, bottom: 2.3 / 2.54, left: 1, right: 1 } });
    const f = lyr.freeName(s.dir, info.title, '.pdf'); fs.writeFileSync(f, pdf); return { file: path.basename(f), path: f };
  } finally { w.destroy(); }
}));
ipcMain.handle('txt:openPath', safe(f => { const s = String(f || ''); if (/\.(pdf|docx)$/i.test(s) && fs.existsSync(s)) shell.openPath(s); }));

// ---------- Claude in der App (Phase D) ----------
const sendClaude = x => { if (win && !win.isDestroyed()) win.webContents.send('cla:event', x); };
ipcMain.handle('cla:status', safe(() => cla.status()));
ipcMain.handle('cla:login', safe(() => cla.login()));
ipcMain.handle('cla:history', safe(id => ({ ...cla.history(id), busy: cla.busy(id) })));
ipcMain.handle('cla:send', safe((id, text) => { const t = String(text || '').trim().slice(0, 8000); if (!t) throw new Error('Leere Nachricht'); return cla.send(id, t); }));
ipcMain.handle('cla:stop', safe(id => cla.stop(id)));
ipcMain.handle('cla:reset', safe(id => cla.reset(id)));
ipcMain.handle('cla:decide', safe((id, req, ok) => cla.decide(id, req, !!ok)));
// Render-Dateien löschen (Build 94): nur Videos (.mp4, .mov, .webm) direkt im Ordner Render, in den Papierkorb; nicht während ein Render dieses Songs läuft
ipcMain.handle('prj:trashRender', safe(async (id, rels) => {
  const dir = prj.dirOf(id); if (!dir) throw new Error('Projekt nicht in der Liste');
  if (rnd.state().jobs.some(j => j.projectId === id && (j.state === 'läuft' || j.state === 'wartet'))) throw new Error('Für diesen Song läuft gerade ein Render. Löschen geht danach');
  const list = (Array.isArray(rels) ? rels : [rels]).map(String);
  for (const rel of list) if (!/^Render\/[^/\\]+\.(mp4|mov|webm)$/i.test(rel)) throw new Error('Nur Videos im Ordner Render lassen sich hier löschen');
  let n = 0;
  for (const rel of list) { const f = path.join(dir, rel); if (fs.existsSync(f)) { await shell.trashItem(f); n++; } }
  return { deleted: n, status: prj.status(id) };
}));
ipcMain.handle('prj:openFile', safe((id, rel) => { const f = prj.mediaPath(id, rel); if (f && fs.existsSync(f)) shell.openPath(f); }));

// ---------- Start ----------
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  loadSettings(); applyTheme();
  setupProjects();
  protocol.handle('lyr-media', mediaResponse);
  rnd.setup({ renderJs: path.join(TOOLS_ROOT, 'Tools', 'render.js'), ffmpeg: ffmpegPath(), build: APP.build, toolsRoot: TOOLS_ROOT }, sendRender);
  startTapServer();
  cla.setup({ toolsRoot: TOOLS_ROOT, nodeExe: process.execPath, userData: app.getPath('userData'), packaged: app.isPackaged, prj, rnd, getSettings: () => settings, notify: sendClaude });
  createWindow();
  if (settings.autoUpdate) setTimeout(() => upd.check(), 1500);   // nur suchen, nie automatisch herunterladen
});
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => cla.stopAll());
