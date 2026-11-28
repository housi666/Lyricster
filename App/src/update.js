// Lyricster · v0.2.2.1 · Build 36 · 2026-11-29
// Update-Funktion nach Regelwerk (wie ScreenSaver Source/Update.h): neuestes GitHub-Release, Setup-Datei
// <Produkt>-Setup-v<Version>-Build<N>.exe, Download mit Fortschritt, Prüfsumme SHA-256 gegen die von GitHub
// gemeldete, Installieren erst danach. Nie automatisch herunterladen oder installieren.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { net } = require('electron');
const APP = require('./version');

const S = { phase: 'idle', message: '', version: '', url: '', fileName: '', sha256: '', size: 0, got: 0, total: 0, localFile: '' };
let abort = null, notify = () => {};

function set(p) { Object.assign(S, p); notify({ ...S }); }
function state() { return { ...S }; }
function onChange(fn) { notify = fn; }

// "0.2.1.0" -> [0,2,1,0]; fehlende Stellen = 0
function parseVer(s) { const m = String(s || '').match(/^\d+(?:\.\d+)*/); return m ? m[0].split('.').map(Number) : []; }
function cmp(a, b) { const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x < y ? -1 : 1; } return 0; }

async function check() {
  if (S.phase === 'checking' || S.phase === 'downloading' || S.phase === 'verifying') return;
  set({ phase: 'checking', message: 'Suche nach Updates …' });
  let res;
  try {
    res = await net.fetch(`https://api.github.com/repos/${APP.repo}/releases/latest`, {
      headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': `Lyricster/${APP.version}` }, cache: 'no-store'
    });
  } catch (e) { return set({ phase: 'error', message: 'Keine Verbindung zu GitHub' }); }
  if (res.status === 404) return set({ phase: 'error', message: 'Noch kein Release auf GitHub' });
  if (!res.ok) return set({ phase: 'error', message: `GitHub antwortet mit Fehler ${res.status}` });
  let rel;
  try { rel = await res.json(); } catch (e) { return set({ phase: 'error', message: 'Antwort von GitHub ist nicht lesbar' }); }
  const asset = (rel.assets || []).find(a => /-Setup-v.+\.exe$/i.test(a.name || '')) || (rel.assets || []).find(a => /\.exe$/i.test(a.name || ''));
  if (!asset) return set({ phase: 'error', message: 'Das neueste Release enthält keine Setup-Datei' });

  // Version bevorzugt aus dem Dateinamen, sonst aus dem Tag; Build aus dem Dateinamen
  const m = asset.name.match(/-Setup-v([\d.]+?)(?:-Build(\d+))?\.exe$/i);
  const latest = parseVer(m ? m[1] : String(rel.tag_name || '').replace(/^v/i, ''));
  const latestBuild = m && m[2] ? Number(m[2]) : 0;
  if (!latest.length) return set({ phase: 'error', message: 'Die Version des Releases ist nicht lesbar' });
  const shown = latest.join('.');
  const c = cmp(latest, parseVer(APP.version));
  if (c < 0 || (c === 0 && latestBuild <= APP.build)) return set({ phase: 'uptodate', message: `Du hast die neueste Version (v${APP.version} · Build ${APP.build})` });

  const dg = String(asset.digest || '');
  set({
    phase: 'available', version: shown + (latestBuild ? ` · Build ${latestBuild}` : ''), url: asset.browser_download_url,
    fileName: asset.name, size: asset.size || 0, sha256: dg.startsWith('sha256:') ? dg.slice(7).toLowerCase() : '',
    message: `Neue Version verfügbar: v${shown}` + (latestBuild ? ` · Build ${latestBuild}` : '')
  });
}

async function download() {
  if (S.phase !== 'available') return;
  if (!S.sha256) return set({ phase: 'error', message: 'GitHub meldet keine Prüfsumme für die Setup-Datei, Download abgebrochen' });
  const dir = path.join(os.tmpdir(), 'Lyricster-Update');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, path.basename(S.fileName)), part = file + '.part';
  abort = new AbortController();
  set({ phase: 'downloading', got: 0, total: S.size, message: 'Lade herunter …' });
  const hash = crypto.createHash('sha256');
  let out;
  try {
    const res = await net.fetch(S.url, { headers: { 'User-Agent': `Lyricster/${APP.version}` }, signal: abort.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`Fehler ${res.status}`);
    const total = Number(res.headers.get('content-length')) || S.size;
    out = fs.createWriteStream(part);
    const reader = res.body.getReader();
    let got = 0, lastSend = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      hash.update(value);
      if (!out.write(Buffer.from(value))) await new Promise(r => out.once('drain', r));
      got += value.length;
      const now = Date.now();
      if (now - lastSend > 120) { lastSend = now; set({ got, total }); }
    }
    await new Promise((r, j) => out.end(e => e ? j(e) : r()));
    set({ got, total, phase: 'verifying', message: 'Prüfe die Prüfsumme …' });
  } catch (e) {
    try { out && out.destroy(); fs.rmSync(part, { force: true }); } catch (_) {}
    if (abort && abort.signal.aborted) return set({ phase: 'available', got: 0, message: 'Download abgebrochen' });
    return set({ phase: 'error', message: 'Download fehlgeschlagen: ' + e.message });
  } finally { abort = null; }

  const sum = hash.digest('hex');
  if (sum !== S.sha256) {
    fs.rmSync(part, { force: true });
    return set({ phase: 'error', message: 'Prüfsumme stimmt nicht, die Datei wurde gelöscht. Bitte später nochmals versuchen.' });
  }
  fs.rmSync(file, { force: true });
  fs.renameSync(part, file);
  set({ phase: 'ready', localFile: file, message: `Bereit: v${S.version} geladen und geprüft (SHA-256 stimmt)` });
}

function cancel() { if (abort) abort.abort(); }

module.exports = { check, download, cancel, state, onChange };
