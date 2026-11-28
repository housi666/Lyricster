// Lyricster · v0.2.0.0 · Build 24 · 2026-11-28
// Lokaler Server für das TapTool
// Start: node Tools/server.js  (oder «TapTool starten.bat» doppelklicken)
// Liefert die Projektdateien aus, speichert das Timing nach Songs/<Song>/<Song>_Timing.json
// und den Text nach Songs/<Song>/<Song>.txt (mit Sicherung, ohne fremde Änderungen zu überschreiben)
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 5177;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.otf': 'font/otf', '.svg': 'image/svg+xml',
};

const SONGS = path.join(ROOT, 'Songs');

function timingFile(song) {
  const clean = String(song || '').replace(/[^\p{L}\p{N} _-]/gu, '');
  if (!clean || !fs.existsSync(path.join(SONGS, clean))) return null;
  return path.join(SONGS, clean, clean + '_Timing.json');
}

function textFile(song) {
  const t = timingFile(song);
  return t && t.replace(/_Timing\.json$/, '.txt');
}

// Vor dem Überschreiben: höchstens eine Sicherung pro Minute (Text: pro Sekunde), die letzten 50 bleiben (Songs/<Song>/Sicherung/)
const KEEP_BACKUPS = 50;
function backup(file, withSeconds) {
  if (!fs.existsSync(file)) return;
  const ext = path.extname(file);
  const dir = path.join(path.dirname(file), 'Sicherung');
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}` + (withSeconds ? p(d.getSeconds()) : '');
  const target = path.join(dir, path.basename(file, ext) + '_' + stamp + ext);
  try {
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(target)) fs.copyFileSync(file, target);
    const old = fs.readdirSync(dir).filter(f => f.endsWith(ext)).sort();
    for (const f of old.slice(0, Math.max(0, old.length - KEEP_BACKUPS))) fs.unlinkSync(path.join(dir, f));
  } catch (err) { console.error('Sicherung fehlgeschlagen:', err.message); }
}

function readBody(req, cb) {
  let body = '';
  req.setEncoding('utf8');
  req.on('data', c => { body += c; });
  req.on('end', () => cb(body));
}
const AUDIO_EXT = /\.(wav|mp3)$/i;

function listSongs() {
  return fs.readdirSync(SONGS, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => {
      const dir = path.join(SONGS, d.name);
      const timing = path.join(dir, d.name + '_Timing.json');
      let done = 0, total = 0;
      try {
        const t = JSON.parse(fs.readFileSync(timing, 'utf8'));
        total = t.lines.length;
        done = t.lines.filter(l => l.start != null && l.end != null).length;
      } catch {}
      let hasAudio = false;
      try { hasAudio = fs.readdirSync(dir).some(f => AUDIO_EXT.test(f)); } catch {}
      return { name: d.name, hasText: fs.existsSync(path.join(dir, d.name + '.txt')), hasAudio, done, total };
    });
}

function serveFile(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('nicht gefunden'); }
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Number(m[2]) : st.size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      fs.createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size,
        'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    }
  });
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/api/songs') {
    res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(listSongs()));
  }

  // Gespeicherte Stände (Knopf «Speichern») und automatische Sicherungen auflisten
  if (url.pathname === '/api/versions') {
    const file = timingFile(url.searchParams.get('song'));
    if (!file) { res.writeHead(400); return res.end('Song fehlt'); }
    const out = [];
    for (const [kind, sub] of [['gespeichert', 'Gespeichert'], ['sicherung', 'Sicherung']]) {
      const dir = path.join(path.dirname(file), sub);
      let names = [];
      try { names = fs.readdirSync(dir).filter(f => f.endsWith('.json')); } catch {}
      for (const f of names) {
        const st = fs.statSync(path.join(dir, f));
        let done = 0, total = 0, label = '';
        try {
          const t = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
          total = t.lines.length;
          done = t.lines.filter(l => l.start != null && l.end != null).length;
          label = t.label || '';
        } catch {}
        out.push({ kind, file: f, label, time: st.mtime.toISOString(), done, total });
      }
    }
    out.sort((a, b) => b.time.localeCompare(a.time));
    res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(out));
  }
  if (url.pathname === '/api/version') {
    const file = timingFile(url.searchParams.get('song'));
    const sub = { gespeichert: 'Gespeichert', sicherung: 'Sicherung' }[url.searchParams.get('kind')];
    const name = path.basename(url.searchParams.get('file') || '');
    if (!file || !sub || !name.endsWith('.json')) { res.writeHead(400); return res.end('ungültig'); }
    return serveFile(req, res, path.join(path.dirname(file), sub, name));
  }
  if (url.pathname === '/api/snapshot' && req.method === 'POST') {
    const file = timingFile(url.searchParams.get('song'));
    if (!file) { res.writeHead(400); return res.end('Song fehlt'); }
    let body = '';
    req.setEncoding('utf8');
    req.on('data', c => { body += c; });
    req.on('end', () => {
      let data;
      try { data = JSON.parse(body); } catch { res.writeHead(400); return res.end('ungültiges JSON'); }
      const d = new Date(), p = n => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
      const label = String(data.label || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40);
      const dir = path.join(path.dirname(file), 'Gespeichert');
      const target = path.join(dir, path.basename(file, '.json') + '_' + stamp + (label ? '_' + label.replace(/ /g, '-') : '') + '.json');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFile(target, body, 'utf8', err => {
        res.writeHead(err ? 500 : 200);
        res.end(err ? String(err) : path.basename(target));
      });
    });
    return;
  }

  // Textdatei <Song>.txt aus dem TapTool speichern. «base» = der Text, den das TapTool zuletzt kannte:
  // Wurde die Datei inzwischen ausserhalb geändert (z. B. im Editor), wird nichts überschrieben (409).
  if (url.pathname === '/api/text' && req.method === 'POST') {
    const file = textFile(url.searchParams.get('song'));
    if (!file) { res.writeHead(400); return res.end('Song fehlt'); }
    return readBody(req, body => {
      let data;
      try { data = JSON.parse(body); } catch { res.writeHead(400); return res.end('ungültiges JSON'); }
      if (typeof data.text !== 'string' || typeof data.base !== 'string') { res.writeHead(400); return res.end('Text fehlt'); }
      let now = '';
      try { now = fs.readFileSync(file, 'utf8').replace(/^﻿/, ''); } catch {}
      if (now !== data.base) { res.writeHead(409); return res.end('Die Textdatei wurde ausserhalb vom TapTool geändert'); }
      backup(file, true);
      const tmp = file + '.tmp';
      fs.writeFile(tmp, data.text, 'utf8', err => {
        if (err) { res.writeHead(500); return res.end(String(err)); }
        fs.rename(tmp, file, err2 => { res.writeHead(err2 ? 500 : 200); res.end(err2 ? String(err2) : 'ok'); });
      });
    });
  }

  // Neuer Song: <Song>.txt mit Kopfzeilen anlegen (nur wenn noch keine da ist)
  if (url.pathname === '/api/newtext' && req.method === 'POST') {
    const file = textFile(url.searchParams.get('song'));
    if (!file) { res.writeHead(400); return res.end('Song fehlt'); }
    if (fs.existsSync(file)) { res.writeHead(409); return res.end('Text gibt es schon'); }
    const song = path.basename(file, '.txt');
    const audio = fs.readdirSync(path.dirname(file)).filter(f => AUDIO_EXT.test(f)).sort((a, b) => /\.wav$/i.test(b) - /\.wav$/i.test(a))[0];
    if (!audio) { res.writeHead(400); return res.end('Keine WAV oder MP3 im Songordner'); }
    const text = [
      `// ${song} · Text für das Lyricster-Video`,
      '// Eine Zeile = eine Einblendung. # = Songteil. Zeilen mit // werden ignoriert.',
      '// Text ändern geht jederzeit; schon getippte Zeiten bleiben erhalten.',
      `@audio ${audio}`, '@bpm 120', '', '# Teil 1', 'erste Zeile', '',
    ].join('\r\n');
    return fs.writeFile(file, text, 'utf8', err => { res.writeHead(err ? 500 : 200); res.end(err ? String(err) : 'ok'); });
  }

  if (url.pathname === '/api/timing') {
    const file = timingFile(url.searchParams.get('song'));
    if (!file) { res.writeHead(400); return res.end('Song fehlt'); }
    if (req.method === 'GET') {
      return fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404, { 'Content-Type': TYPES['.json'] }); return res.end('{}'); }
        res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
        res.end(data);
      });
    }
    if (req.method === 'POST') {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', c => { body += c; });
      req.on('end', () => {
        try { JSON.parse(body); } catch { res.writeHead(400); return res.end('ungültiges JSON'); }
        backup(file);
        const tmp = file + '.tmp';
        fs.writeFile(tmp, body, 'utf8', err => {
          if (err) { res.writeHead(500); return res.end(String(err)); }
          fs.rename(tmp, file, err2 => { res.writeHead(err2 ? 500 : 200); res.end(err2 ? String(err2) : 'ok'); });
        });
      });
      return;
    }
    res.writeHead(405); return res.end();
  }

  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/Tools/tap.html';
  const file = path.resolve(ROOT, '.' + rel);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  serveFile(req, res, file);
}).listen(PORT, '127.0.0.1', () => {
  console.log(`TapTool läuft: http://localhost:${PORT}/`);
  console.log('Fenster offen lassen, solange du tippst. Beenden mit Strg+C.');
});
