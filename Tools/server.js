// Lyricster · v0.3.5.0 · Build 62 · 2026-11-29
// Lokaler Server für das TapTool
// Start allein: node Tools/server.js  (oder «TapTool starten.bat» doppelklicken), Songs unter Songs/<Song>/
// In der App (Phase C): require('./server.js').createTapServer({...}) mit frei gewählten Songordnern
// Liefert die Projektdateien aus, speichert das Timing nach <Songordner>/<Song>_Timing.json
// und den Text nach <Songordner>/<Song>.txt (mit Sicherung, ohne fremde Änderungen zu überschreiben)
const http = require('http');
const fs = require('fs');
const path = require('path');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.flac': 'audio/flac',
  '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aif': 'audio/aiff', '.aiff': 'audio/aiff',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.otf': 'font/otf', '.ttf': 'font/ttf', '.svg': 'image/svg+xml',
};
const AUDIO_EXT = /\.(wav|mp3|flac|ogg|m4a|aiff?)$/i;

// Version des Songtexts (Housi 29.11.2026): @version X.Y, X bestimmt Housi, Y zählt bei jeder Änderung hoch.
// Gleiche Regel wie App/src/lyrics.js (versionBump); ohne Version beginnt es bei 1.0
const VER_RE = /^@version[ \t]*(\d+)(?:\.(\d+))?[ \t]*$/mi;
function versionBump(oldText, newText) {
  const nt = String(newText || ''), eol = /\r\n/.test(nt) ? '\r\n' : '\n';
  const vo = VER_RE.exec(oldText || ''), vn = VER_RE.exec(nt);
  const body = t => String(t || '').replace(/^﻿/, '').split(/\r?\n/).filter(l => !/^@version\b/i.test(l.trim())).map(l => l.trimEnd()).join('\n').trim();
  let x, y;
  if (!vo) { x = vn ? Number(vn[1]) : 1; y = 0; }
  else if (vn && Number(vn[1]) !== Number(vo[1])) { x = Number(vn[1]); y = 0; }
  else { x = Number(vo[1]); y = Number(vo[2] || 0) + (body(oldText) !== body(nt) ? 1 : 0); }
  const line = `@version ${x}.${y}`;
  if (vn) return nt.replace(VER_RE, line);
  const ls = nt.split(/\r?\n/); let i = -1; ls.forEach((l, k) => { if (l.trim().startsWith('@')) i = k; });
  ls.splice(i + 1, 0, line); return ls.join(eol);
}

// Vor dem Überschreiben: höchstens eine Sicherung pro Minute (Text: pro Sekunde), die letzten 50 bleiben (<Songordner>/Sicherung/)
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

// Datei im Songordner suchen: genauer Pfad, sonst gleicher Name in einem Unterordner (Audio im Musikprojekt)
function findInSong(dir, rel) {
  const p = path.resolve(dir, rel);
  if (!p.startsWith(dir + path.sep)) return null;
  if (fs.existsSync(p)) return p;
  const want = path.basename(rel).toLowerCase(), stack = [[dir, 0]];
  while (stack.length) {
    const [d, depth] = stack.pop();
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      if (e.isFile() && e.name.toLowerCase() === want) return path.join(d, e.name);
      if (e.isDirectory() && depth < 3 && !e.name.startsWith('.') && !/^(sicherung|gespeichert|render)$/i.test(e.name)) stack.push([path.join(d, e.name), depth + 1]);
    }
  }
  return null;
}

// Zeiten als Text (Build 99, Housi): bei jedem Speichern des Timings zusätzlich <Song>_Zeiten.txt neben der Timing-Datei,
// eine Zeile pro Textzeile mit Start und Ende (m:ss,hh), nach Songteilen gegliedert. Nur zum Lesen und Weitergeben;
// Lyricster liest die Datei nicht ein, massgebend bleibt <Song>_Timing.json
function timesText(j) {
  const t = v => typeof v === 'number' && isFinite(v) ? Math.floor(v / 60) + ':' + (v % 60).toFixed(2).padStart(5, '0').replace('.', ',') : '–';
  const p2 = n => String(n).padStart(2, '0'), d = new Date();
  const lines = Array.isArray(j.lines) ? j.lines : [], done = lines.filter(l => typeof l.start === 'number').length;
  const out = [
    `${j.song || 'Song'} · Zeiten der Zeilen (aus dem TapTool, gespeichert ${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())})`,
    `${j.bpm ? 'bpm ' + j.bpm + ' · ' : ''}${lines.length} Zeilen, davon ${done} getippt`,
    '', 'Start      Ende       Zeile'];
  let sec = null;
  for (const l of lines) {
    if (l.section && l.section !== sec) { sec = l.section; out.push('', '# ' + sec); }
    out.push(t(l.start).padEnd(11) + t(l.end).padEnd(11) + String(l.text || ''));
  }
  return out.join('\r\n') + '\r\n';
}
function writeTimesText(timingFile, body) {
  try { fs.writeFileSync(timingFile.replace(/_Timing\.json$/, '_Zeiten.txt'), timesText(JSON.parse(body)), 'utf8'); }
  catch (e) { console.error('Zeiten.txt: ' + e.message); }
}

// opts: root (Ordner mit Tools/, Icon.svg, Schriftzug.svg), resolve(key) -> { dir, name } | null, list() -> Songs,
//       appMode (nur Tools und Logos ausliefern, Host und Herkunft prüfen)
function createTapServer(opts) {
  const ROOT = path.resolve(opts.root);
  const song = key => { const s = opts.resolve(String(key || '')); return s && fs.existsSync(s.dir) ? s : null; };
  const timingFile = key => { const s = song(key); return s && path.join(s.dir, s.name + '_Timing.json'); };
  const textFile = key => { const s = song(key); return s && (s.textFile || path.join(s.dir, s.name + '.txt')); };
  let port = 0;

  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (opts.appMode) {
      // Nur Anfragen an 127.0.0.1 mit passendem Port; fremde Webseiten dürfen nichts schreiben
      const host = req.headers.host || '', origin = req.headers.origin;
      port = port || req.socket.localPort;
      if (host !== `127.0.0.1:${port}` || (origin && origin !== `http://127.0.0.1:${port}`)) { res.writeHead(403); return res.end(); }
    }

    if (url.pathname === '/api/songs') {
      res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(opts.list()));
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
      return readBody(req, body => {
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
        // Version des Songtexts hochzählen (wie im Schreibwerkzeug); das TapTool bekommt den geschriebenen Text zurück
        const out = versionBump(now, data.text);
        const tmp = file + '.tmp';
        fs.writeFile(tmp, out, 'utf8', err => {
          if (err) { res.writeHead(500); return res.end(String(err)); }
          fs.rename(tmp, file, err2 => { res.writeHead(err2 ? 500 : 200, { 'content-type': 'text/plain; charset=utf-8' }); res.end(err2 ? String(err2) : out); });
        });
      });
    }

    // Neuer Song: <Song>.txt mit Kopfzeilen anlegen (nur wenn noch keine da ist)
    if (url.pathname === '/api/newtext' && req.method === 'POST') {
      const s = song(url.searchParams.get('song')), file = textFile(url.searchParams.get('song'));
      if (!file) { res.writeHead(400); return res.end('Song fehlt'); }
      if (fs.existsSync(file)) { res.writeHead(409); return res.end('Text gibt es schon'); }
      const audio = (opts.audioOf && opts.audioOf(url.searchParams.get('song'))) ||
        fs.readdirSync(s.dir).filter(f => AUDIO_EXT.test(f)).sort((a, b) => /\.wav$/i.test(b) - /\.wav$/i.test(a))[0];
      if (!audio) { res.writeHead(400); return res.end('Keine Audiodatei im Songordner'); }
      const text = [
        `// ${s.name} · Text für das Lyricster-Video`,
        '// Eine Zeile = eine Einblendung. # = Songteil. Zeilen mit // werden ignoriert.',
        '// Text ändern geht jederzeit; schon getippte Zeiten bleiben erhalten.',
        `@audio ${audio}`, '@bpm 120', '', '# Teil 1', 'erste Zeile', '',
      ].join('\r\n');
      return fs.writeFile(file, text, 'utf8', err => { res.writeHead(err ? 500 : 200); res.end(err ? String(err) : 'ok'); });
    }

    // Master des Projekts (Build 101, Housi: «Master geändert, im TapTool immer noch die alte»): die App kennt den Master aus
    // dem Projekt; das TapTool nimmt ihn statt @audio aus der Textdatei. Ohne App (Werkzeug allein) gilt weiter @audio
    if (url.pathname === '/api/master') {
      const a = opts.audioOf ? opts.audioOf(url.searchParams.get('song')) : null;
      res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ audio: a || null }));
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
        return readBody(req, body => {
          try { JSON.parse(body); } catch { res.writeHead(400); return res.end('ungültiges JSON'); }
          backup(file);
          const tmp = file + '.tmp';
          fs.writeFile(tmp, body, 'utf8', err => {
            if (err) { res.writeHead(500); return res.end(String(err)); }
            fs.rename(tmp, file, err2 => { if (!err2) writeTimesText(file, body); res.writeHead(err2 ? 500 : 200); res.end(err2 ? String(err2) : 'ok'); });
          });
        });
      }
      res.writeHead(405); return res.end();
    }

    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/Tools/tap.html';
    // Dateien eines Songs: /Songs/<Song>/<Pfad>
    const sm = /^\/Songs\/([^/]+)\/(.+)$/.exec(rel);
    if (sm) {
      const s = song(sm[1]);
      // zuerst das Haupt-Audio des Projekts (gleicher Dateiname), dann Hauptordner, dann weitere Ordner (App)
      const want = path.basename(sm[2]).toLowerCase();
      // die Zeilendatei des Projekts, auch wenn sie anders heisst als <Song>.txt (App)
      if (s && s.textFile && want === (s.name + '.txt').toLowerCase() && fs.existsSync(s.textFile)) return serveFile(req, res, s.textFile);
      let file = s && ((s.audio && path.basename(s.audio).toLowerCase() === want && fs.existsSync(s.audio) ? s.audio : null) ||
        findInSong(s.dir, sm[2]) || (s.extra || []).filter(d => fs.existsSync(d)).map(d => findInSong(d, sm[2])).find(Boolean));
      // Audio, das im Text steht, aber nicht mehr da ist (z. B. alter Master): in der App spielt das TapTool den Master
      if (!file && s && s.audio && AUDIO_EXT.test(want) && fs.existsSync(s.audio)) file = s.audio;
      if (!file) { res.writeHead(404); return res.end('nicht gefunden'); }
      return serveFile(req, res, file);
    }
    if (opts.appMode && !/^\/(Tools\/|Icon\.svg$|Schriftzug\.svg$)/.test(rel)) { res.writeHead(403); return res.end(); }
    const file = path.resolve(ROOT, '.' + rel);
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
    serveFile(req, res, file);
  });
}

module.exports = { timesText, createTapServer };

// ---------- Allein gestartet: Songs unter Songs/<Song>/ wie bisher ----------
if (require.main === module) {
  const ROOT = path.resolve(__dirname, '..');
  const SONGS = path.join(ROOT, 'Songs');
  const PORT = Number(process.env.PORT) || 5177;
  const resolve = key => {
    const clean = String(key || '').replace(/[^\p{L}\p{N} _-]/gu, '');
    if (!clean || clean !== key || !fs.existsSync(path.join(SONGS, clean))) return null;
    return { dir: path.join(SONGS, clean), name: clean };
  };
  const list = () => fs.readdirSync(SONGS, { withFileTypes: true })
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
  createTapServer({ root: ROOT, resolve, list }).listen(PORT, '127.0.0.1', () => {
    console.log(`TapTool läuft: http://localhost:${PORT}/`);
    console.log('Fenster offen lassen, solange du tippst. Beenden mit Strg+C.');
  });
}
