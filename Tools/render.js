// Lyricster · Renderer · v0.3.19.4 · Build 100 · 2026-12-18
// Macht aus <Song>_Timing.json die Textspur (Text auf Schwarz, 3840x2160, 60 fps) oder mit --bg das fertige Video (Phase E).
//
//   Textspur rendern.bat (fragt nach dem Song)  oder:
//   node Tools/render.js Scheissegal                 ganze Textspur in 4K60 + Vorschau 1080p mit Ton
//   node Tools/render.js Scheissegal --frames 13.5,20 nur Einzelbilder (PNG, 1280x720) zum Prüfen
//   node Tools/render.js Scheissegal --ass            nur die Effektdatei (.ass) schreiben
//   --dir <Songordner>   Song aus einem frei gewählten Ordner (Name = Ordnername), sonst Songs/<Song>
//   --format entwurf     schneller Entwurf 720p30 mit Ton statt 4K60 und Vorschau
//   --name <Song>        Songname, wenn der Ordner anders heisst (Dateien <Song>_Timing.json usw.)
//   --audio <Datei>      Haupt-Audio mit vollem Pfad (auch aus einem anderen Ordner)
//   --click <Datei>      Click-Spur: jeder Klick ein Schlag (Tempowechsel), lautere Klicks = Takt-Eins
//   --stems <JSON>       Stems als {"drums":[…],"snare":[…],"effekt":[…],"gesang":[…],"bass":[…],"gitarre":[…]}
//   --effekte <Datei>    Effekt-Drehbuch (Standard: <Songordner>/<Song>_Effekte.json, sonst Standardwerte)
//   --bg <Bild>          Hintergrund: fertiges Video statt Textspur (Text mit echter Transparenz auf dem Bild)
//   --depth <Bild>       Tiefenkarte (hell = nah): Vordergrund liegt über dem Text, Drehbuch "tiefe" {von, bis}
//   --format textspur    trotz Hintergrund die Textspur auf Schwarz (für Magix)
//   --build B39          Build im Dateinamen (Standard B22); gibt es die Datei schon, kommt -2, -3 … dazu
//   Umgebung: LYR_FFMPEG = Pfad zu ffmpeg (App), LYR_PROGRESS=1 = Fortschritt als Zeilen «@@progress …» (App)
//
// Ablauf: Node berechnet jedes Bild (Position, Grösse, Deckkraft, Wackeln, Glow, Glitch) und schreibt es als
// ASS-Ereignis; ffmpeg (libass) zeichnet das auf Schwarz und kodiert H.264 BT.709.
'use strict';
const fs = require('fs'), path = require('path'), { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
// Hochformat 9:16 (Build 98, Housi): --seite hoch = Leinwand 2160x3840 statt 3840x2160; Text etwas über der Mitte,
// schmalere Zeilen (bis drei Reihen statt kleiner Schrift); Logo, Links, Nebel und Prüfbilder passen sich an
const HOCH = (i => i >= 0 && process.argv[i + 1] === 'hoch')(process.argv.indexOf('--seite'));
const W = HOCH ? 2160 : 3840, H = HOCH ? 3840 : 2160, FPS = 60, CX = W / 2, CY = HOCH ? 1800 : 1020, MAXW = HOCH ? 1960 : 3600;
const FONT_FILE = path.join(__dirname, 'fonts', 'Antonio-Bold.ttf');

// ---------- Argumente ----------
const argv = process.argv.slice(2);
const opt = n => { const i = argv.indexOf('--' + n); return i < 0 ? null : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
const optVals = new Set(['dir', 'build', 'frames', 'format', 'name', 'audio', 'click', 'effekte', 'stems', 'bg', 'depth', 'bgteile', 'logo', 'res', 'fps', 'codec', 'qualitaet', 'seite', 'inhalt', 'ton'].map(n => opt(n)).filter(v => typeof v === 'string'));
// Phase E: fertiges Video mit Hintergrund (echte Transparenz statt Chroma Key) und Tiefenkarte (Text hinter dem Vordergrund)
const BG_FILE = typeof opt('bg') === 'string' && fs.existsSync(opt('bg')) ? path.resolve(opt('bg')) : null;
const DEPTH_FILE = BG_FILE && typeof opt('depth') === 'string' && fs.existsSync(opt('depth')) ? path.resolve(opt('depth')) : null;
// Hintergrund pro Songteil (Build 87): --bgteile '{"Chorus 1": {"bg": "<Pfad>", "depth": "<Pfad>"|null}, …}'. Schlüssel = Songteil
// (genauer Name, sonst Wortanfang wie bei der Atmosphäre: «Chorus» = alle Chorus-Teile). Ohne Eintrag gilt der Standard-Hintergrund
const BG_TEILE = (() => {
  if (!BG_FILE || typeof opt('bgteile') !== 'string') return [];
  let j; try { j = JSON.parse(opt('bgteile')); } catch (_) { console.log('Hintergrund pro Songteil: ungültige Angabe, wird übergangen'); return []; }
  return Object.entries(j || {}).map(([k, v]) => ({ teil: String(k).trim().toLowerCase(), bg: v && typeof v.bg === 'string' && fs.existsSync(v.bg) ? path.resolve(v.bg) : null, depth: v && typeof v.depth === 'string' && fs.existsSync(v.depth) ? path.resolve(v.depth) : null }))
    .filter(x => x.teil && x.bg);
})();
const DIR_ARG = typeof opt('dir') === 'string' ? path.resolve(opt('dir')) : null;
const song = typeof opt('name') === 'string' ? opt('name') : DIR_ARG ? path.basename(DIR_ARG) : (argv.find(a => !a.startsWith('--') && !optVals.has(a)) || 'Scheissegal');
const SONG_DIR = DIR_ARG || path.join(ROOT, 'Songs', song);
const OUT_DIR = path.join(SONG_DIR, 'Render');
fs.mkdirSync(OUT_DIR, { recursive: true });

// ---------- ffmpeg finden ----------
function findFfmpeg() {
  if (process.env.LYR_FFMPEG && fs.existsSync(process.env.LYR_FFMPEG)) return path.resolve(process.env.LYR_FFMPEG);   // absolut, weil ffmpeg im Render-Ordner läuft
  const r = spawnSync('ffmpeg', ['-version']); if (!r.error) return 'ffmpeg';
  const base = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages');
  const stack = [base];
  while (stack.length) {
    const d = stack.pop(); let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) { const p = path.join(d, e.name); if (e.isDirectory()) stack.push(p); else if (e.name.toLowerCase() === 'ffmpeg.exe') return p; }
  }
  throw new Error('ffmpeg nicht gefunden');
}

// ---------- Schrift ausmessen (TTF: cmap 4, hmtx, OS/2) ----------
function loadFont(file) {
  const b = fs.readFileSync(file), T = {};
  for (let i = 0, n = b.readUInt16BE(4); i < n; i++) { const o = 12 + i * 16; T[b.toString('ascii', o, o + 4)] = b.readUInt32BE(o + 8); }
  const nhm = b.readUInt16BE(T.hhea + 34), wa = b.readUInt16BE(T['OS/2'] + 74), wd = b.readUInt16BE(T['OS/2'] + 76);
  let sub = 0; const c = T.cmap;
  for (let i = 0, n = b.readUInt16BE(c + 2); i < n; i++) {
    const pid = b.readUInt16BE(c + 4 + i * 8), eid = b.readUInt16BE(c + 6 + i * 8), off = b.readUInt32BE(c + 8 + i * 8);
    if (pid === 3 && eid === 1 && b.readUInt16BE(c + off) === 4) sub = c + off;
  }
  const seg2 = b.readUInt16BE(sub + 6), eO = sub + 14, sO = eO + seg2 + 2, dO = sO + seg2, rO = dO + seg2;
  const gid = cp => {
    for (let s = 0; s < seg2 / 2; s++) {
      if (cp > b.readUInt16BE(eO + 2 * s)) continue;
      const st = b.readUInt16BE(sO + 2 * s); if (cp < st) return 0;
      const d = b.readUInt16BE(dO + 2 * s), ro = b.readUInt16BE(rO + 2 * s);
      if (!ro) return (cp + d) & 0xffff;
      const g = b.readUInt16BE(rO + 2 * s + ro + 2 * (cp - st)); return g ? (g + d) & 0xffff : 0;
    }
    return 0;
  };
  const adv = g => b.readUInt16BE(T.hmtx + 4 * Math.min(g, nhm - 1));
  // Breite in Pixel bei ASS-Schriftgrösse fs (libass: fs = winAscent + winDescent)
  return { width: (str, fsz) => { let s = 0; for (const ch of str) s += adv(gid(ch.codePointAt(0))); return s * fsz / (wa + wd); } };
}
const font = loadFont(FONT_FILE);

// ---------- Song laden ----------
const timing = JSON.parse(fs.readFileSync(path.join(SONG_DIR, song + '_Timing.json'), 'utf8'));
// Nur getippte Zeilen (Anfang und Ende gesetzt): so lässt sich auch ein halb getippter Song zum Testen rendern.
// Die Nummer i bleibt die aus dem ganzen Text, damit die Effekte gleich bleiben, wenn später alles getippt ist.
const LINES = timing.lines.map((l, i) => ({ ...l, i })).filter(l => l.start != null && l.end != null && l.end > l.start);
if (!LINES.length) { console.error('Noch keine getippte Zeile: bitte im TapTool zuerst Zeilen tippen'); process.exit(1); }
if (LINES.length < timing.lines.length) console.log(`Hinweis: ${LINES.length} von ${timing.lines.length} Zeilen getippt, nur diese werden gerendert`);
// Audio: wie im Timing angegeben, sonst gleicher Dateiname in einem Unterordner (Musikprojekt mit Mixdown/ usw.)
function findAudio(name) {
  const direct = path.join(SONG_DIR, name);
  if (fs.existsSync(direct)) return direct;
  const want = path.basename(name).toLowerCase(), stack = [[SONG_DIR, 0]];
  while (stack.length) {
    const [d, depth] = stack.pop();
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { continue; }
    for (const e of ents) {
      if (e.isFile() && e.name.toLowerCase() === want) return path.join(d, e.name);
      if (e.isDirectory() && depth < 3 && !/^(sicherung|gespeichert|render)$/i.test(e.name)) stack.push([path.join(d, e.name), depth + 1]);
    }
  }
  throw new Error('Audiodatei «' + name + '» nicht gefunden in ' + SONG_DIR);
}
const wavPath = typeof opt('audio') === 'string' && fs.existsSync(opt('audio')) ? path.resolve(opt('audio')) : findAudio(timing.audio);

// ---------- Beats aus dem Audio ----------
// 16-bit-WAV wird direkt gelesen (wie bisher, gleiche Beats wie B22). Alles andere (MP3, FLAC, 24-bit-WAV …)
// dekodiert das mitgelieferte ffmpeg nach 16 bit Stereo mit der Abtastrate der Datei (Housi 29.11.2026: Master als MP3)
function readPcm(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE') {
    let p = 12, fmt, data;
    while (p + 8 <= b.length) {
      const id = b.toString('ascii', p, p + 4), sz = b.readUInt32LE(p + 4);
      if (id === 'fmt ') fmt = { ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22), tag: b.readUInt16LE(p + 8) };
      if (id === 'data') { data = { o: p + 8, n: Math.min(sz, b.length - p - 8) }; break; }
      p += 8 + sz + (sz & 1);
    }
    if (fmt && data && fmt.bits === 16 && fmt.tag === 1) return { b, o: data.o, n: data.n, ch: fmt.ch, sr: fmt.sr };
  }
  const ff = findFfmpeg();
  const probe = spawnSync(ff, ['-hide_banner', '-i', file], { encoding: 'utf8' });
  const sr = Number(((probe.stderr || '').match(/Audio:.*?(\d+) Hz/) || [])[1]) || 44100;
  const r = spawnSync(ff, ['-v', 'error', '-i', file, '-f', 's16le', '-acodec', 'pcm_s16le', '-ac', '2', '-ar', String(sr), '-'], { maxBuffer: 2 * 1024 * 1024 * 1024 });
  if (r.status !== 0 || !r.stdout || !r.stdout.length) throw new Error('Audio liess sich nicht lesen: ' + path.basename(file) + ' ' + String(r.stderr || '').trim());
  return { b: r.stdout, o: 0, n: r.stdout.length, ch: 2, sr };
}
function analyse(file, bpm) {
  const pcm = readPcm(file), b = pcm.b, data = { o: pcm.o, n: pcm.n };
  const { ch, sr } = pcm, N = Math.floor(data.n / (2 * ch)), hop = Math.round(sr / 100), Hn = Math.floor(N / hop);
  const a = 1 - Math.exp(-2 * Math.PI * 120 / sr); let l1 = 0, l2 = 0;
  const low = new Float32Array(Hn);
  for (let h = 0; h < Hn; h++) {
    let e = 0;
    for (let k = 0; k < hop; k++) {
      const o = data.o + (h * hop + k) * 2 * ch;
      const s = (b.readInt16LE(o) + (ch > 1 ? b.readInt16LE(o + 2) : b.readInt16LE(o))) / 65536;
      l1 += a * (s - l1); l2 += a * (l1 - l2); e += l2 * l2;
    }
    low[h] = Math.sqrt(e / hop);
  }
  const on = new Float32Array(Hn); for (let h = 1; h < Hn; h++) on[h] = Math.max(0, low[h] - low[h - 1]);
  const bp = 60 / bpm; let best = -1, phase = 0;
  for (let ph = 0; ph < bp; ph += 0.0025) {
    let s = 0; for (let t = ph; t * 100 < Hn - 2; t += bp) { const h = Math.round(t * 100); s += on[h - 1] + on[h] + on[h + 1]; }
    if (s > best) { best = s; phase = ph; }
  }
  const beats = [], raw = [];
  for (let t = phase; t * 100 < Hn - 3; t += bp) { const h = Math.round(t * 100); beats.push(t); raw.push(on[h - 1] + on[h] + on[h + 1] + on[h + 2]); }
  const sorted = [...raw].sort((x, y) => x - y), ref = sorted[Math.floor(sorted.length * 0.9)] || 1;
  return { beats, kick: raw.map(v => Math.min(1.5, v / ref)), bp, phase, duration: N / sr, on };
}
// ---------- Beat-Raster aus einer Click-Spur (Phase C2, Housi 29.11.2026) ----------
// Jeder Klick ist ein Schlag; so sitzen die Effekte auch nach Tempowechseln (Scheissegal: 160 → 100 → 160 bpm).
// Lautere Klicks sind die Takt-Eins. Die Stärke der Kick pro Schlag kommt weiter aus dem Master.
function clickBeats(file) {
  const pcm = readPcm(file), b = pcm.b, ch = pcm.ch, sr = pcm.sr, N = Math.floor(pcm.n / (2 * ch));
  const hop = Math.max(1, Math.round(sr / 1000)), M = Math.floor(N / hop), env = new Float32Array(M);
  let peak = 0;
  for (let m = 0; m < M; m++) {
    let e = 0;
    for (let k = 0; k < hop; k++) { const o = pcm.o + (m * hop + k) * 2 * ch; let s = Math.abs(b.readInt16LE(o)); if (ch > 1) s = Math.max(s, Math.abs(b.readInt16LE(o + 2))); if (s > e) e = s; }
    env[m] = e / 32768; if (env[m] > peak) peak = env[m];
  }
  const thr = peak * 0.2, clicks = [];
  for (let m = 1; m < M; m++) if (env[m] >= thr && env[m - 1] < thr && (!clicks.length || m - clicks[clicks.length - 1].ms > 60)) {
    let pk = 0; for (let k = m; k < Math.min(M, m + 15); k++) pk = Math.max(pk, env[k]);
    clicks.push({ ms: m, amp: pk });
  }
  if (clicks.length < 8) throw new Error('In der Click-Spur sind kaum Klicks zu finden: ' + path.basename(file));
  const amps = clicks.map(c => c.amp).sort((x, y) => x - y), med = amps[Math.floor(amps.length / 2)];
  return { beats: clicks.map(c => c.ms / 1000), down: clicks.map(c => c.amp > med * 1.15) };
}
const BEAT = analyse(wavPath, timing.bpm || 160);
const DUR = BEAT.duration;
const CLICK = typeof opt('click') === 'string' && fs.existsSync(opt('click')) ? clickBeats(opt('click')) : null;
if (CLICK) {
  // Kick-Stärke an den Click-Schlägen aus dem Master (gleiches Mass wie im festen Raster)
  const on = BEAT.on, Hn = on.length;
  const raw = CLICK.beats.map(t => { const h = Math.round(t * 100); return h >= 1 && h + 2 < Hn ? on[h - 1] + on[h] + on[h + 1] + on[h + 2] : 0; });
  const sorted = [...raw].sort((x, y) => x - y), ref = sorted[Math.floor(sorted.length * 0.9)] || 1;
  BEAT.beats = CLICK.beats; BEAT.kick = raw.map(v => Math.min(1.5, v / ref)); BEAT.down = CLICK.down;
  BEAT.phase = CLICK.beats[0]; BEAT.variable = true;
  const segs = []; for (let i = 1; i < CLICK.beats.length; i++) { const b = Math.round(60 / (CLICK.beats[i] - CLICK.beats[i - 1])); if (!segs.length || Math.abs(segs[segs.length - 1].bpm - b) > 2) segs.push({ t: CLICK.beats[i - 1], bpm: b }); }
  BEAT.tempo = segs.filter((s, i) => i === 0 || CLICK.beats.filter(t => t >= s.t && t < (segs[i + 1] ? segs[i + 1].t : 1e9)).length > 2);
  console.log(`Beat-Raster aus der Click-Spur: ${CLICK.beats.length} Schläge, Tempo ` + BEAT.tempo.map(s => `${s.bpm} bpm ab ${s.t.toFixed(1)} s`).join(', '));
}

// ---------- Ereignisse aus den Stems (Phase C2b, Housi 29.11.2026) ----------
// --stems '{"drums":[…],"snare":[…],"effekt":[…],"gesang":[…]}': Kick, Snare, Becken aus den Drums, Snare-Spur,
// Effekt-Spur (Drops), Gesang als Hüllkurve. Stärken sind auf das 90. Perzentil normiert (1 = kräftiger Schlag).
function bandEnv(file, lowHz, highHz) {
  // Hüllkurve eines Frequenzbands in 10-ms-Schritten (einfache Hoch-/Tiefpässe), Mono
  const pcm = readPcm(file), b = pcm.b, ch = pcm.ch, sr = pcm.sr, N = Math.floor(pcm.n / (2 * ch));
  const hop = Math.round(sr / 100), Hn = Math.floor(N / hop), env = new Float32Array(Hn);
  const aL = highHz ? 1 - Math.exp(-2 * Math.PI * highHz / sr) : 1, aH = lowHz ? Math.exp(-2 * Math.PI * lowHz / sr) : 0;
  let l1 = 0, l2 = 0, hp = 0, prev = 0;
  for (let h = 0; h < Hn; h++) {
    let e = 0;
    for (let k = 0; k < hop; k++) {
      const o = pcm.o + (h * hop + k) * 2 * ch;
      let s = (b.readInt16LE(o) + (ch > 1 ? b.readInt16LE(o + 2) : b.readInt16LE(o))) / 65536;
      if (lowHz) { hp = aH * (hp + s - prev); prev = s; s = hp; }
      if (highHz) { l1 += aL * (s - l1); l2 += aL * (l1 - l2); s = l2; }
      e += s * s;
    }
    env[h] = Math.sqrt(e / hop);
  }
  return env;
}
function onsets(env, minGap, rel) {
  // Einsätze: Anstieg der log-Hüllkurve, Spitzen über einer Schwelle relativ zum 90. Perzentil, Mindestabstand
  const Hn = env.length, d = new Float32Array(Hn);
  for (let h = 1; h < Hn; h++) d[h] = Math.max(0, Math.log(1e-5 + env[h]) - Math.log(1e-5 + env[h - 1]));
  const loud = [...env].sort((x, y) => x - y)[Math.floor(Hn * 0.95)] || 1e-5;
  const cand = [];
  for (let h = 1; h < Hn - 1; h++) if (d[h] > 0.35 && d[h] >= d[h - 1] && d[h] >= d[h + 1] && env[Math.min(Hn - 1, h + 2)] > loud * 0.12) cand.push({ h, s: d[h] * Math.sqrt(env[Math.min(Hn - 1, h + 2)] / loud) });
  const ref = [...cand].map(c => c.s).sort((x, y) => x - y)[Math.floor(cand.length * 0.9)] || 1;
  const out = [];
  for (const c of cand) { const v = c.s / ref; if (v < rel) continue; const last = out[out.length - 1]; if (last && c.h - last.h < minGap) { if (v > last.s) { last.h = c.h; last.s = v; } continue; } out.push({ h: c.h, s: v }); }
  return out.map(o => ({ t: o.h / 100, s: Math.min(1.5, o.s) }));
}
function mergeEv(list) { return list.flat().sort((a, b) => a.t - b.t); }
const STEMS = (() => { const v = opt('stems'); if (typeof v !== 'string') return null; try { return JSON.parse(v); } catch (_) { return null; } })();
const EV = (() => {
  if (!STEMS) return null;
  const files = k => (STEMS[k] || []).filter(f => fs.existsSync(f));
  const ev = { kick: [], snare: [], crash: [], drop: [], voc: null, vocOn: [], chug: [], git: null };
  for (const f of files('drums')) {
    ev.kick.push(onsets(bandEnv(f, 0, 110), 7, 0.25));          // Kick: unter 110 Hz, mind. 70 ms Abstand
    if (!files('snare').length) ev.snare.push(onsets(bandEnv(f, 180, 2500), 9, 0.45));
    ev.crash.push(onsets(bandEnv(f, 7000, 0), 60, 0.8));       // Becken: über 7 kHz, nur kräftige, mind. 0,6 s Abstand
  }
  for (const f of files('snare')) ev.snare.push(onsets(bandEnv(f, 80, 0), 9, 0.3));
  for (const f of files('effekt')) ev.drop.push(onsets(bandEnv(f, 0, 0), 150, 0.6));   // Drops: mind. 1,5 s Abstand
  ev.kick = mergeEv(ev.kick); ev.snare = mergeEv(ev.snare); ev.crash = mergeEv(ev.crash); ev.drop = mergeEv(ev.drop);
  const vf = files('gesang');
  if (vf.length) {
    // Gesang: Lautheit in 10-ms-Schritten, schnell an, langsam ab, normiert
    const envs = vf.map(f => bandEnv(f, 150, 6000)), Hn = Math.max(...envs.map(e => e.length)), v = new Float32Array(Hn);
    for (const e of envs) for (let h = 0; h < e.length; h++) v[h] += e[h];
    const ref = [...v].sort((x, y) => x - y)[Math.floor(Hn * 0.97)] || 1;
    let sm = 0; for (let h = 0; h < Hn; h++) { const x = Math.min(1.3, v[h] / ref); sm += (x > sm ? 0.5 : 0.07) * (x - sm); v[h] = sm; }
    ev.voc = v;
    // Einsätze im Gesang (für Wort für Wort bei Screams)
    const raw = new Float32Array(Hn); for (const e of envs) for (let h = 0; h < e.length; h++) raw[h] += e[h];
    ev.vocOn = onsets(raw, 8, 0.15);
  }
  // Bass und Gitarre: Chugs (gedämpfte Anschläge, 60 bis 350 Hz) und Energie der Gitarre
  const chugs = [];
  for (const f of [...files('bass'), ...files('gitarre')]) chugs.push(onsets(bandEnv(f, 60, 350), 9, 0.35));
  ev.chug = mergeEv(chugs).filter((x, i, a) => !i || x.t - a[i - 1].t > 0.08);
  const gf = files('gitarre');
  if (gf.length) {
    const envs = gf.map(f => bandEnv(f, 100, 5000)), Hn = Math.max(...envs.map(e => e.length)), g = new Float32Array(Hn);
    for (const e of envs) for (let h = 0; h < e.length; h++) g[h] += e[h];
    const ref = [...g].sort((x, y) => x - y)[Math.floor(Hn * 0.95)] || 1;
    let sm = 0; for (let h = 0; h < Hn; h++) { const x = Math.min(1.3, g[h] / ref); sm += (x > sm ? 0.3 : 0.05) * (x - sm); g[h] = sm; }
    ev.git = g;
  }
  console.log(`Ereignisse aus den Stems: ${ev.kick.length} Kicks, ${ev.snare.length} Snares, ${ev.crash.length} Becken, ${ev.drop.length} Drops, ${ev.chug.length} Chugs` + (ev.voc ? ', Gesang' : '') + (ev.git ? ', Gitarre' : ''));
  return ev;
})();
// Summe abklingender Impulse der Ereignisse vor t (sortiert, Suche von hinten)
function evPulse(list, t, tau, cap) {
  let lo = 0, hi = list.length - 1, k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m].t <= t) { k = m; lo = m + 1; } else hi = m - 1; }
  let s = 0; for (let j = k; j >= 0 && t - list[j].t < tau * 5; j--) s += list[j].s * Math.exp(-(t - list[j].t) / tau);
  return Math.min(cap, s);
}
const EVON = () => !!EV && FX.ereignisse !== false;   // Drehbuch: "ereignisse": false schaltet die Stems ab
const gitAt = t => EVON() && EV.git ? (EV.git[Math.max(0, Math.min(EV.git.length - 1, Math.round(t * 100)))] || 0) : 0;
const vocAt = t => EVON() && EV.voc ? (EV.voc[Math.max(0, Math.min(EV.voc.length - 1, Math.round(t * 100)))] || 0) : 0;

// ---------- Hilfen ----------
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, u) => a + (b - a) * u;
const eo = u => 1 - Math.pow(1 - clamp(u), 3);
const ei = u => Math.pow(clamp(u), 2);
function hash(a, b = 0, c = 0) { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; h ^= h >>> 16; return (h >>> 0) / 4294967296; }
const sh = (f, salt) => hash(f, salt) * 2 - 1;
// Schlag zu einem Zeitpunkt: festes Raster (wie bisher) oder Click-Raster (Suche im sortierten Array)
function beatIndex(t) { const a = BEAT.beats; let lo = 0, hi = a.length - 1; if (t < a[0]) return -1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= t) lo = m; else hi = m - 1; } return lo; }
function beatAt(t) {
  if (!BEAT.variable) { const k = Math.floor((t - BEAT.phase) / BEAT.bp); return { k, dt: t - (BEAT.phase + k * BEAT.bp) }; }
  const k = beatIndex(t);
  if (k < 0) { const bp0 = BEAT.beats[1] - BEAT.beats[0]; const kk = Math.floor((t - BEAT.beats[0]) / bp0); return { k: kk, dt: t - (BEAT.beats[0] + kk * bp0) }; }
  return { k, dt: t - BEAT.beats[k] };
}
function pump(t, tau = 0.12) {           // Ausschlag auf Kicks, klingt ab
  if (EVON() && EV.kick.length) return evPulse(EV.kick, t, tau, 1.4);   // echte Kicks aus der Drum-Spur (Phase C2b)
  let s = 0; const { k } = beatAt(t);
  for (let j = k; j > k - 3 && j >= 0; j--) { const dt = t - BEAT.beats[j]; if (dt >= 0) s += (BEAT.kick[j] || 0) * Math.exp(-dt / tau); }
  return s;
}
const snapBeat = t => {
  if (!BEAT.variable) return BEAT.phase + Math.round((t - BEAT.phase) / (BEAT.bp / 2)) * (BEAT.bp / 2);
  // auf den nächsten halben Schlag im Click-Raster
  const a = BEAT.beats, k = Math.max(0, Math.min(a.length - 2, beatIndex(t)));
  const c = [a[k], (a[k] + a[k + 1]) / 2, a[k + 1]];
  return c.reduce((best, x) => Math.abs(x - t) < Math.abs(best - t) ? x : best, c[0]);
};
const disp = s => s.toUpperCase().replace(/'/g, '’');
// ---------- Effekt-Drehbuch pro Song (Phase C2) ----------
// <Song>_Effekte.json im Songordner legt fest, was nur für diesen Song gilt; alles andere ist die Engine.
//   titel   Text im Intro nach dem Logo (Standard: Songname)          logo   Housis Logo am Anfang (Standard: true)
//   hook    Wort oder Satzteil der Hook-Zeilen (Standard: Songname)    rot    Wörter, die rot leuchten (Standard: keine)
//   rotfarbe  Farbe dieser Wörter als #rrggbb (Standard #ff2a1a, Rot)
//   silben  Zeilen im Schluss, die Silbe für Silbe kommen («so scheiss e-gal»; Bindestrich trennt Silben)
//   teile   Songteil-Name → Art (chorus, verse, break, clean, 2step, breakdown, schluss), z. B. { "Mimicore": "breakdown" }
//   stufen  Intensität je Art und Nummer, z. B. { "chorus": [0.45, 0.68, 0.97] }
const FX_FILE = typeof opt('effekte') === 'string' ? opt('effekte') : path.join(SONG_DIR, song + '_Effekte.json');
const FX = (() => { let f = {}; try { f = JSON.parse(fs.readFileSync(FX_FILE, 'utf8').replace(/^\uFEFF/, '')); console.log('Effekt-Drehbuch: ' + path.basename(FX_FILE)); } catch (_) {}
  return { titel: song, logo: true, hook: song, rot: [], silben: [], teile: {}, stufen: {}, ...f }; })();
const normTxt = x => String(x || '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-zäöüéèàß' -]/g, '').replace(/\s+/g, ' ').trim();
const MITTIG = FX.mittig !== false;   // aktuelle Zeile in der Mitte (Standard); "mittig": false = Verhalten bis Build 49
// Tiefe (Phase E): "tiefe": {"von": 60, "bis": 76} in Prozent der Helligkeit der Tiefenkarte; darunter liegt der Text vorne,
// darüber das Bild, dazwischen weicher Übergang. Werte wie Schwellwert Video 1/2 in Magix (Housis Test 29.11.2026: 60/76). "tiefe": false = aus
const TIEFE = (() => {
  if ((!DEPTH_FILE && !BG_TEILE.some(x => x.depth)) || FX.tiefe === false) return null;
  const t = FX.tiefe && typeof FX.tiefe === 'object' ? FX.tiefe : {};
  const num = (v, d) => Number.isFinite(Number(v)) ? Number(v) : d;
  const von = Math.min(99, Math.max(0, num(t.von, 60))), bis = Math.min(100, Math.max(von + 1, num(t.bis, 76)));
  return { von, bis };
})();
// KI-Hinweis (Build 77): "ki": {"an": true, "text": "…"} kommt als Kommentar und Beschreibung in die Metadaten des Videos
// mit Hintergrund (Entwurf und Video 4K60). Die Textspur für Magix hat keine KI-Bilder und bleibt ohne. Standard: ein
const KI_TEXT = 'Hintergrundbilder mit KI erstellt';
const KI = FX.ki && FX.ki.an === false ? null : String((FX.ki && FX.ki.text) || KI_TEXT).replace(/\s+/g, ' ').trim().slice(0, 200) || KI_TEXT;
const RED = (FX.rot || []).map(w => String(w).toLowerCase().replace(/[^a-zäöü]/g, ''));
const isRed = w => RED.includes(w.toLowerCase().replace(/[^a-zäöü]/g, ''));
const words = text => text.split(/\s+/).filter(Boolean);
const segsOf = text => words(text).map((w, j, arr) => ({ t: disp(w) + (j < arr.length - 1 ? ' ' : ''), red: isRed(w) }));
const fitFs = (str, fsz, maxw = MAXW) => Math.min(fsz, fsz * maxw / Math.max(1, font.width(str, fsz)));
const kindStd = sec => { const s = sec.toLowerCase(); return s.startsWith('chorus') ? 'chorus' : s.startsWith('verse') ? 'verse' : s.startsWith('break') && !s.startsWith('breakdown') ? 'break' : s.startsWith('clean') ? 'clean' : s.startsWith('2step') ? '2step' : s.startsWith('breakdown') ? 'breakdown' : s.startsWith('schluss') ? 'schluss' : 'verse'; };
const KINDS = ['chorus', 'verse', 'break', 'clean', '2step', 'breakdown', 'schluss'];
const kind = sec => { const o = Object.keys(FX.teile || {}).find(k => sec.toLowerCase().startsWith(k.toLowerCase())); return o && KINDS.includes(FX.teile[o]) ? FX.teile[o] : kindStd(sec); };
const HOOK = normTxt(FX.hook).replace(/ /g, '');
const isHook = l => !!HOOK && normTxt(l.text).replace(/ /g, '').includes(HOOK);
LINES.forEach((l, i) => { l.kind = kind(l.section); l.prev = LINES[i - 1]; l.next = LINES[i + 1]; l.hook = isHook(l); });

// Ausblenden so kürzen, dass die nächste Zeile nicht lange überlappt
function outWin(l, want) { const n = l.next; return n ? clamp(n.start - l.end + 0.04, 0.05, want) : want; }
function fadeA(t, inT, din, outT, dout) { return clamp((t - inT) / din) * (1 - clamp((t - outT) / dout)); }

// ---------- Intensität: steigt über den Song bis zum Schluss ----------
const LEVEL = { chorus: [0.45, 0.68, 0.97], verse: [0.32, 0.52], break: [0.62], clean: [0.1], '2step': [0.85], breakdown: [1], schluss: [1], ...(FX.stufen || {}) };
LINES.forEach(l => {
  const n = parseInt(l.section.replace(/\D/g, ''), 10) || 1, v = LEVEL[l.kind] || [0.5];
  l.num = n; l.I = Math.min(1.1, v[Math.min(n, v.length) - 1] + 0.1 * l.start / DUR);
});
// ---------- Atmosphäre (Phase E2, Housi 29.11.2026) ----------
// Drehbuch "atmo": { "<art>": {"an": true, "staerke": 0 bis 100, "lage": "hinten"|"mitte"|"vorne", "teile": [Songteile], "farbe": "#rrggbb"} }
// Arten: nebel, glut, asche, regen, schnee, kraehen, fledermaeuse, blaetter, schatten, blitze, laser, augen,
// Bühnenlicht: scheinwerfer, farblicht, strobo; Audiovisualizer: balken, kreis, welle. "groesse" in Prozent (40 bis 200).
// Augen: "arten" = Liste aus raubtier, daemon, spinne (gemischt, Standard raubtier); "anzahl" = "mehrere" (Standard) oder "einzeln"
// lage: hinten = hinter dem Text und hinter dem Vordergrund der Tiefenkarte; mitte = vor dem Text, aber hinter dem Vordergrund
// (eine Krähe fliegt vor der Schrift, aber hinter den Bäumen durch); vorne = über allem. teile leer = ganzer Song.
// Nur im fertigen Video mit Hintergrund (Prüfbilder, Entwurf, Video 4K60); die Textspur für Magix bleibt ohne.
const ATMO_ARTEN = {
  nebel: { staerke: 50, lage: 'hinten', farbe: '#c8b4b4' }, glut: { staerke: 50, lage: 'vorne', farbe: '#ff7a1a' }, asche: { staerke: 40, lage: 'vorne', farbe: '#a0a0a0' },
  regen: { staerke: 50, lage: 'vorne', farbe: '#aeb8c8' }, schnee: { staerke: 40, lage: 'vorne', farbe: '#ffffff' },
  kraehen: { staerke: 40, lage: 'mitte', farbe: '#0b0b0e' }, fledermaeuse: { staerke: 40, lage: 'mitte', farbe: '#0b0b0e' },
  blaetter: { staerke: 40, lage: 'vorne', farbe: '#5a1a0e' }, schatten: { staerke: 30, lage: 'vorne', farbe: '#000000' },
  blitze: { staerke: 50, lage: 'hinten', farbe: '#e4ecff' }, laser: { staerke: 50, lage: 'hinten', farbe: '#22ff55' },
  augen: { staerke: 40, lage: 'hinten', farbe: '#ffc22e' },
  scheinwerfer: { staerke: 50, lage: 'hinten', farbe: '#fff1d6' }, farblicht: { staerke: 50, lage: 'hinten', farbe: '#ff2a6a' }, strobo: { staerke: 30, lage: 'vorne', farbe: '#ffffff' },
  balken: { staerke: 70, lage: 'vorne', farbe: '#ffffff' }, kreis: { staerke: 70, lage: 'hinten', farbe: '#ffffff' }, welle: { staerke: 60, lage: 'hinten', farbe: '#ffffff' }
};
const AUGEN_ARTEN = ['raubtier', 'daemon', 'spinne'];
const LAGEN = ['hinten', 'mitte', 'vorne'];
const ATMO = (() => {
  const a = FX.atmo && typeof FX.atmo === 'object' ? FX.atmo : {}, out = {};
  const num = (v, d) => Number.isFinite(Number(v)) && String(v).trim() !== '' ? Number(v) : d;
  for (const [k, d] of Object.entries(ATMO_ARTEN)) {
    const o = a[k]; if (!o || typeof o !== 'object' || !o.an) { out[k] = null; continue; }
    out[k] = { staerke: clamp(num(o.staerke, d.staerke) / 100), lage: LAGEN.includes(o.lage) ? o.lage : d.lage,
      teile: (Array.isArray(o.teile) ? o.teile : String(o.teile || '').split(/[,;|]/)).map(x => String(x).trim().toLowerCase()).filter(Boolean),
      farbe: /^#[0-9a-f]{6}$/i.test(o.farbe || '') ? o.farbe : d.farbe, groesse: Math.min(2, Math.max(0.4, num(o.groesse, 100) / 100)),
      arten: (Array.isArray(o.arten) ? o.arten : []).filter(x => AUGEN_ARTEN.includes(x)).length ? o.arten.filter(x => AUGEN_ARTEN.includes(x)) : ['raubtier'], anzahl: o.anzahl === 'einzeln' ? 'einzeln' : 'mehrere' };
  }
  return out;
})();
// Leere Songteile (Build 96, Housi: Augen in der Bridge kamen nicht): Instrumental-Teile wie «# Bridge» ohne Zeilen haben keine
// getippten Zeiten. Ihre Reihenfolge steht in der Textdatei; sie bekommen die Lücke zwischen der letzten Zeile des Teils davor und
// der ersten des Teils danach (mehrere leere Teile hintereinander teilen sich die Lücke gleichmässig)
const EMPTY_PARTS = (() => {
  let txt = null;
  try { const pj = JSON.parse(fs.readFileSync(path.join(SONG_DIR, song + '_Projekt.json'), 'utf8')); if (pj && typeof pj.textFile === 'string') txt = path.join(SONG_DIR, pj.textFile); } catch (_) {}
  if (!txt || !fs.existsSync(txt)) txt = path.join(SONG_DIR, song + '.txt');
  let order = [];
  try { order = fs.readFileSync(txt, 'utf8').split(/\r?\n/).filter(l => /^#\s*\S/.test(l)).map(l => l.replace(/^#\s*/, '').trim()); } catch (_) { return []; }
  const timed = new Set(LINES.map(l => l.section)), out = [];
  const endOf = n => { const ls = LINES.filter(l => l.section === n); return ls.length ? Math.max(...ls.map(l => l.end)) : null; };
  const startOf = n => { const ls = LINES.filter(l => l.section === n); return ls.length ? Math.min(...ls.map(l => l.start)) : null; };
  for (let i = 0; i < order.length;) {
    if (timed.has(order[i])) { i++; continue; }
    let j = i; while (j < order.length && !timed.has(order[j])) j++;            // leere Teile i … j-1
    const run = order.slice(i, j).filter((n, k, a) => a.indexOf(n) === k);
    const a = i > 0 ? endOf(order[i - 1]) + 0.3 : 0, b = j < order.length ? startOf(order[j]) - 0.3 : DUR;
    if (b - a >= 1) run.forEach((n, k) => out.push({ section: n, start: a + (b - a) * k / run.length, end: a + (b - a) * (k + 1) / run.length }));
    i = j;
  }
  return out;
})();
if (EMPTY_PARTS.length) console.log('Songteile ohne Text: ' + EMPTY_PARTS.map(p => `${p.section} ${p.start.toFixed(1)} bis ${p.end.toFixed(1)} s`).join(', '));
// Zeitbereiche der gewählten Songteile (1,5 s Vor- und Nachlauf, überlappende zusammengelegt), weich ein- und ausgeblendet
function atmoSpans(teile) {
  if (!teile.length) return [[-10, DUR + 10]];
  const by = new Map();
  // genauer Name gilt nur für diesen Teil («Break» nicht für «Breakdown»); sonst Wortanfang (ältere Einträge wie «Chorus» = alle Chorus-Teile)
  const names = new Set([...LINES, ...EMPTY_PARTS].map(l => l.section.toLowerCase()));
  const hit = s => teile.some(p => s === p || (!names.has(p) && s.startsWith(p)));
  for (const l of [...LINES, ...EMPTY_PARTS]) if (hit(l.section.toLowerCase())) { const s = by.get(l.section) || [l.start, l.end]; by.set(l.section, [Math.min(s[0], l.start), Math.max(s[1], l.end)]); }
  const out = [];
  for (const [a, b] of [...by.values()].map(([a, b]) => [a - 1.5, b + 1.5]).sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1]; if (last && a <= last[1]) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  return out;
}
const RAMP = 2;
const spanLevel = (spans, t) => spans.reduce((m, [a, b]) => Math.max(m, clamp((t - a) / RAMP) * clamp((b - t) / RAMP)), 0);
// dieselbe Kurve als ffmpeg-Ausdruck (Nebel)
const spanExpr = spans => 'clip(' + (spans.map(([a, b]) => `clip((T-${a.toFixed(2)})/${RAMP},0,1)*clip((${b.toFixed(2)}-T)/${RAMP},0,1)`).join('+') || '0') + ',0,1)';
const assCol = hex => '&H' + hex.slice(5, 7) + hex.slice(3, 5) + hex.slice(1, 3) + '&';
const hex2 = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).toUpperCase().padStart(2, '0');
// Formen (Vektorzeichnungen um den Mittelpunkt 0/0)
const SHAPE = {
  kreis: 'm -1 0 b -1 -0.55 -0.55 -1 0 -1 b 0.55 -1 1 -0.55 1 0 b 1 0.55 0.55 1 0 1 b -0.55 1 -1 0.55 -1 0',
  strich: 'm -2 -55 l 2 -55 l 2 55 l -2 55',
  blatt: 'm 0 -10 b 7 -7 8 5 0 10 b -8 5 -7 -7 0 -10',
  kraehe: 'm -60 -14 l -30 -4 l -12 -1 l -4 -6 l 4 -6 l 12 -1 l 30 -4 l 60 -14 l 36 4 l 14 7 l 6 12 l 0 16 l -6 12 l -14 7 l -36 4',
  fledermaus: 'm -56 -6 l -42 -16 l -32 -6 l -22 -14 l -12 -2 l -5 -9 l 0 -5 l 5 -9 l 12 -2 l 22 -14 l 32 -6 l 42 -16 l 56 -6 l 38 8 l 27 2 l 14 10 l 0 7 l -14 10 l -27 2 l -38 8'
};
// Farbe mischen und Farbton drehen (Bühnenlicht, Augen)
const mixHex = (h1, h2, u) => '#' + [1, 3, 5].map(i => hex2(parseInt(h1.slice(i, i + 2), 16) * (1 - u) + parseInt(h2.slice(i, i + 2), 16) * u)).join('').toLowerCase();
function hueRot(hex, deg) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = 60 * (mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4); }
  h = (h + deg + 720) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [R, G, B] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [R, G, B].map(v => hex2((v + m) * 255)).join('').toLowerCase();
}
// Spektrum für den Audiovisualizer (Build 86): 50 Bilder pro Sekunde, FFT 4096 mit Hann-Fenster, 64 Bänder logarithmisch
// von 35 Hz bis 14 kHz. Jedes Band auf sein 97. Perzentil normiert (Bass und Höhen gleich lebendig), 40 dB Umfang;
// steigt sofort, fällt langsam. Dazu die Schwingung (128 Punkte aus 1024 Samples) für die Welle
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), hl = len >> 1;
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < hl; k++) { const a = i + k, b = a + hl, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
let SPEC = null;
function spectrum() {
  if (SPEC) return SPEC;
  const pcm = readPcm(wavPath), b = pcm.b, ch = pcm.ch, sr = pcm.sr, N = Math.floor(pcm.n / (2 * ch));
  const RATE = 50, hop = sr / RATE, NF = 4096, nFr = Math.ceil(DUR * RATE), NB = 64, WP = 128;
  const mono = new Float32Array(N); for (let i = 0; i < N; i++) { const o = pcm.o + i * 2 * ch; mono[i] = (b.readInt16LE(o) + (ch > 1 ? b.readInt16LE(o + 2) : b.readInt16LE(o))) / 65536; }
  const win = Float64Array.from({ length: NF }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (NF - 1)));
  const edges = Array.from({ length: NB + 1 }, (_, k) => Math.max(1, Math.round(35 * Math.pow(400, k / NB) * NF / sr)));
  const db = new Float32Array(nFr * NB), wave = new Float32Array(nFr * WP), re = new Float64Array(NF), im = new Float64Array(NF);
  for (let f = 0; f < nFr; f++) {
    const c = Math.round(f * hop + hop / 2), s0 = c - NF / 2;
    for (let i = 0; i < NF; i++) { const j = s0 + i; re[i] = (j >= 0 && j < N ? mono[j] : 0) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < NB; k++) { const lo = edges[k], hi = Math.max(lo + 1, edges[k + 1]); let e = 0; for (let q = lo; q < hi; q++) e += re[q] * re[q] + im[q] * im[q]; db[f * NB + k] = 10 * Math.log10(1e-12 + e / (hi - lo)); }
    for (let p = 0; p < WP; p++) { const j = c - 512 + Math.round(p * 1024 / WP); let s = 0; for (let q = 0; q < 8; q++) { const jj = j + q; if (jj >= 0 && jj < N) s += mono[jj]; } wave[f * WP + p] = s / 8; }
  }
  const val = new Float32Array(nFr * NB);
  for (let k = 0; k < NB; k++) {
    const col = []; for (let f = 0; f < nFr; f++) col.push(db[f * NB + k]); col.sort((x, y) => x - y);
    const ref = col[Math.floor(col.length * 0.97)] || 0; let prev = 0;
    for (let f = 0; f < nFr; f++) { const v = Math.max(0, Math.min(1, (db[f * NB + k] - ref + 40) / 40)) ** 1.6; prev = Math.max(v, prev - 0.05); val[f * NB + k] = prev; }
  }
  const absS = Array.from(wave, Math.abs).sort((x, y) => x - y), peak = absS[Math.floor(absS.length * 0.995)] || 1;
  const bassArr = new Float32Array(nFr); for (let f = 0; f < nFr; f++) { let s = 0; for (let k = 0; k < 6; k++) s += val[f * NB + k]; bassArr[f] = s / 6; }
  console.log(`Spektrum für den Audiovisualizer: ${nFr} Bilder, ${NB} Bänder`);
  SPEC = { rate: RATE, n: nFr, nb: NB, wp: WP, band: (f, k) => val[f * NB + k], bass: f => bassArr[f], wave: (f, p) => Math.max(-1, Math.min(1, wave[f * WP + p] / peak)) };
  return SPEC;
}
// Effektdatei pro Lage: jedes Teilchen geht seinen Weg in geraden Stücken (\move); Flügelschlag und Drehen mit \t
function buildAtmoAss(lage, file) {
  const ev = [];
  const put = (t0, t1, x1, y1, x2, y2, r, col, alpha, tags, shape) => {
    if (t1 <= t0 || t1 <= 0 || t0 >= TLEND) return;
    ev.push(`Dialogue: 0,${cs(Math.max(0, t0) * 1000)},${cs(Math.min(TLEND, t1) * 1000)},A,,0,0,0,,{\\an5\\move(${x1.toFixed(0)},${y1.toFixed(0)},${x2.toFixed(0)},${y2.toFixed(0)})\\fscx${(r * 100).toFixed(0)}\\fscy${(r * 100).toFixed(0)}\\shad0\\bord0\\1c${col}\\alpha&H${alpha}&${tags}\\p1}${shape}`);
  };
  // Weg in n Stücken: Start, Geschwindigkeit, Pendeln seitlich (sway) und in der Höhe (swayY); tagsFn(k, Dauer in ms) gibt Zusatz pro Stück
  const path = (o) => {
    const { id, t, life, x, y, vx, vy, sway = 0, swayY = 0, n = 4, r, col, alpha = '00', shape = SHAPE.kreis, tags = () => '', fadeIn = 250, fadeOut = 0.7 } = o;
    const ph = hash(id, 71) * 6.28;
    for (let k = 0; k < n; k++) {
      const a = t + life * k / n, b = t + life * (k + 1) / n, u0 = k / n, u1 = (k + 1) / n, ms = Math.round((b - a) * 1000);
      const px = u => x + vx * life * u + Math.sin(ph + u * 6) * sway, py = u => y + vy * life * u + Math.sin(ph * 1.7 + u * 9) * swayY;
      const fi = k === 0 ? fadeIn : 0, fo = k === n - 1 ? Math.round(ms * fadeOut) : 0;
      put(a, b, px(u0), py(u0), px(u1), py(u1), r, col, alpha, tags(k, ms) + `\\fad(${fi},${fo})`, shape);
    }
  };
  // Erzeugen nach Rate (Teilchen pro Sekunde bei voller Stärke des Songteils); lead = so viel früher starten (lange Wege)
  const spawn = (K, salt, rate, fn, lead = 0) => {
    const spans = atmoSpans(K.teile); let id = salt * 1000000;
    for (let t = -lead; t < TLEND; t += 0.1) {
      const lv = spanLevel(spans, Math.max(0, t + lead)); if (lv <= 0) continue;
      const n = Math.floor(rate * lv * 0.1 + hash(Math.round(t * 10) + 100000, salt));
      for (let i = 0; i < n; i++, id++) fn(id, t + hash(id, 75) * 0.1, lv);
    }
  };
  // Schwärme: in Abständen (every Sekunden) und bei Drops; mindestens 6 s auseinander
  const flocks = (K, every, gap = 6) => {
    const spans = atmoSpans(K.teile), times = [];
    for (let t = 2 + hash(Math.round(every * 10), 3) * every, i = 0; t < TLEND - 2; t += every * (0.7 + 0.6 * hash(i, 5)), i++) times.push(t);
    if (EVON() && EV.drop.length) for (const d of EV.drop) times.push(d.t);
    times.sort((a, b) => a - b);
    const out = []; for (const t of times) if (spanLevel(spans, t) > 0.3 && (!out.length || t - out[out.length - 1] >= gap)) out.push(t);
    return out;
  };
  // Flügelschlag: Drehung um die Querachse hin und zurück
  const flap = (period, deg) => (k, ms) => { let s = ''; const p = Math.max(60, Math.round(period * 1000)); for (let m = 0; m < ms; m += p) s += `\\t(${m},${m + Math.round(p / 2)},\\frx${deg})\\t(${m + Math.round(p / 2)},${m + p},\\frx0)`; return s; };
  const A = ATMO, mine = k => A[k] && A[k].lage === lage;

  // Glut und Funken: steigen pendelnd auf, oranger Schein; bei Drops ein Schwall von unten
  if (mine('glut')) {
    const G = A.glut, col = assCol(G.farbe), glow = r => () => `\\bord${(r * 1.6).toFixed(1)}\\3c${assCol('#ff3a00')}\\3a&HA0&\\blur${(r * 1.4).toFixed(1)}`;
    spawn(G, 1, 6 + 26 * G.staerke, (id, t) => {
      const life = 2.6 + 2.8 * hash(id, 73), r = 3.5 + 7 * hash(id, 74) ** 2;
      path({ id, t, life, x: hash(id, 76) * W, y: H * (0.72 + 0.32 * hash(id, 77)), vx: (hash(id, 78) - 0.5) * 60, vy: -(180 + 320 * hash(id, 79)), sway: 40 + 90 * hash(id, 80), r, col, alpha: hash(id, 81) < 0.3 ? '20' : '00', tags: glow(r) });
    });
    const spans = atmoSpans(G.teile), bursts = EVON() && EV.drop.length ? EV.drop.map(d => d.t) : spans.map(s => s[0] + 1.5);
    let id = 1900000;
    for (const bt of bursts) {
      const lv = spanLevel(spans, bt); if (lv <= 0.2) continue;
      for (let i = 0, n = Math.round((18 + 40 * G.staerke) * lv); i < n; i++, id++) {
        const r = 3 + 6 * hash(id, 83);
        path({ id, t: bt + 0.12 * hash(id, 84), life: 1.1 + 1.0 * hash(id, 82), x: CX + (hash(id, 85) - 0.5) * W * 0.9, y: H + 20, vx: (hash(id, 86) - 0.5) * 500, vy: -(900 + 900 * hash(id, 87)), sway: 30, n: 3, r, col, tags: glow(r) });
      }
    }
  }
  // Asche: graue Flocken fallen langsam und pendeln
  if (mine('asche')) {
    const K = A.asche, col = assCol(K.farbe);
    spawn(K, 2, 2 + 10 * K.staerke, (id, t) => {
      const speed = 55 + 90 * hash(id, 91);
      path({ id, t, life: Math.min(14, (H + 80) / speed), x: hash(id, 94) * W, y: -40 + hash(id, 95) * H * 0.3, vx: (hash(id, 96) - 0.3) * 40, vy: speed, sway: 60 + 120 * hash(id, 97), n: 6, r: 2.2 + 4.5 * hash(id, 92), col, alpha: hex2(0x40 + 0x70 * hash(id, 93)), tags: () => '\\blur1.2' });
    }, 6);
  }
  // Schnee: weisse Flocken, grösser und weicher als Asche
  if (mine('schnee')) {
    const K = A.schnee, col = assCol(K.farbe);
    spawn(K, 3, 4 + 30 * K.staerke, (id, t) => {
      const speed = 70 + 110 * hash(id, 101), r = 3.5 + 8 * hash(id, 102) ** 1.5;
      path({ id, t, life: Math.min(16, (H + 80) / speed), x: hash(id, 103) * W * 1.1 - W * 0.05, y: -30, vx: (hash(id, 104) - 0.4) * 50, vy: speed, sway: 80 + 160 * hash(id, 105), n: 6, r, col, alpha: hex2(0x10 + 0x60 * hash(id, 106)), tags: () => `\\blur${(r * 0.45).toFixed(1)}` });
    }, 8);
  }
  // Regen: schräge Striche, schnell
  if (mine('regen')) {
    const K = A.regen, col = assCol(K.farbe), vx = 420, ang = (Math.atan2(vx, 2600) * 180 / Math.PI).toFixed(1);
    spawn(K, 4, 25 + 160 * K.staerke, (id, t) => {
      const vy = 2300 + 700 * hash(id, 111), len = 0.6 + 0.9 * hash(id, 112);
      const life = (H + 300) / vy, x0 = hash(id, 113) * (W + 600) - 500;
      put(t, t + life, x0, -150, x0 + vx * life, H + 150, 1, col, hex2(0x70 + 0x70 * hash(id, 114)), `\\frz${ang}\\fscy${(len * 100).toFixed(0)}\\blur1`, SHAPE.strich);
    });
  }
  // Blätter: taumeln und drehen sich beim Fallen, Wind von links
  if (mine('blaetter')) {
    const K = A.blaetter;
    spawn(K, 5, 0.5 + 3.5 * K.staerke, (id, t) => {
      const speed = 120 + 160 * hash(id, 121), n = 5, life = Math.min(14, (H + 120) / speed), z0 = hash(id, 122) * 360, spin = (hash(id, 123) - 0.5) * 900;
      const tint = '#' + [0, 1, 2].map(i => hex2(parseInt(K.farbe.slice(1 + 2 * i, 3 + 2 * i), 16) * (0.75 + 0.5 * hash(id, 124 + i)))).join('').toLowerCase();
      path({ id, t, life, x: hash(id, 127) * W * 1.2 - W * 0.2, y: -60, vx: 80 + 220 * hash(id, 128), vy: speed, sway: 150 + 150 * hash(id, 129), n, r: 2.8 + 3.2 * hash(id, 130), col: assCol(tint), alpha: hex2(0x30 * hash(id, 131)), shape: SHAPE.blatt,
        tags: (k, ms) => `\\frz${(z0 + spin * k / n).toFixed(0)}\\frx${(hash(id, 132 + k) * 60).toFixed(0)}\\t(\\frz${(z0 + spin * (k + 1) / n).toFixed(0)}\\frx${(hash(id, 133 + k) * 70).toFixed(0)})` });
    }, 4);
  }
  // Krähen: Schwärme ziehen in der Höhe übers Bild, ruhiger Flügelschlag
  if (mine('kraehen')) {
    const K = A.kraehen, col = assCol(K.farbe); let id = 6000000;
    for (const ft of flocks(K, 34 - 22 * K.staerke)) {
      const dir = hash(Math.round(ft * 10), 141) < 0.5 ? 1 : -1, n = 3 + Math.round(6 * K.staerke * hash(Math.round(ft * 10), 142)), y0 = H * (0.12 + 0.3 * hash(Math.round(ft * 10), 143));
      for (let i = 0; i < n; i++, id++) {
        const speed = 420 + 230 * hash(id, 144), r = 1.0 + 1.0 * hash(id, 145), life = (W + 500) / speed;
        path({ id, t: ft + i * 0.25 * hash(id, 146), life, x: dir > 0 ? -250 - 200 * hash(id, 147) : W + 250 + 200 * hash(id, 147), y: y0 + (hash(id, 148) - 0.5) * H * 0.16, vx: dir * speed, vy: -20 - 40 * hash(id, 149), swayY: 30, n: Math.ceil(life / 0.8), r, col, shape: SHAPE.kraehe, fadeIn: 0, fadeOut: 0, tags: flap(0.3 + 0.12 * hash(id, 150), 68) });
      }
    }
  }
  // Fledermäuse: unruhig, schneller Flügelschlag, zickzack
  if (mine('fledermaeuse')) {
    const K = A.fledermaeuse, col = assCol(K.farbe); let id = 7000000;
    for (const ft of flocks(K, 28 - 18 * K.staerke)) {
      const dir = hash(Math.round(ft * 10), 151) < 0.5 ? 1 : -1, n = 4 + Math.round(8 * K.staerke * hash(Math.round(ft * 10), 152));
      for (let i = 0; i < n; i++, id++) {
        const speed = 380 + 260 * hash(id, 153), life = (W + 500) / speed;
        path({ id, t: ft + i * 0.18 * hash(id, 154), life, x: dir > 0 ? -250 : W + 250, y: H * (0.1 + 0.5 * hash(id, 155)), vx: dir * speed, vy: (hash(id, 156) - 0.5) * 120, swayY: 90 + 80 * hash(id, 157), sway: 40, n: Math.ceil(life / 0.35), r: 0.9 + 0.8 * hash(id, 158), col, shape: SHAPE.fledermaus, fadeIn: 0, fadeOut: 0, tags: flap(0.11 + 0.05 * hash(id, 159), 72) });
      }
    }
  }
  // Schatten: gross und weich, huschen ab und zu dicht an der Kamera vorbei
  if (mine('schatten')) {
    const K = A.schatten, col = assCol(K.farbe); let id = 8000000;
    for (const ft of flocks(K, 44 - 28 * K.staerke)) {
      const dir = hash(Math.round(ft * 10), 161) < 0.5 ? 1 : -1, life = 1.6 + 1.0 * hash(id, 162), a = hex2(0xFF - (0x60 + 0x70 * K.staerke));
      put(ft, ft + life, dir > 0 ? -W * 0.25 : W * 1.25, H * 0.6, dir > 0 ? W * 1.25 : -W * 0.25, H * 0.55, 1, col, a, `\\fscx${(W * 0.16).toFixed(0)}\\fscy${(H * 0.8).toFixed(0)}\\blur90\\fad(250,250)`, SHAPE.kreis);
      id++;
    }
  }
  // Blitze: gezackter Blitz mit Ästen, flackert zweimal; der Himmel leuchtet kurz auf. In Abständen und bei Drops, manchmal ein Nachschlag
  if (mine('blitze')) {
    const K = A.blitze, col = assCol(K.farbe), glowCol = assCol('#7f9cff'); let id = 9000000;
    const flick = `\\t(55,65,\\alpha&HFF&)\\t(105,115,\\alpha&H00&)\\t(170,340,\\alpha&HFF&)`;
    // Zacken als Fläche: Mittellinie mit Versatz, links und rechts um die halbe Breite verschoben (oben breiter)
    const bolt = (x0, y0, x1, y1, n, w0, seed) => {
      const pts = []; for (let i = 0; i <= n; i++) { const u = i / n, j = i === 0 || i === n ? 0 : (hash(seed, i) - 0.5) * W * 0.05; pts.push([lerp(x0, x1, u) + j, lerp(y0, y1, u)]); }
      const L = [], R = []; pts.forEach(([x, y], i) => { const w = w0 * (1 - 0.75 * i / n); L.push(`${(x - w).toFixed(0)} ${y.toFixed(0)}`); R.unshift(`${(x + w).toFixed(0)} ${y.toFixed(0)}`); });
      return { d: 'm ' + L[0] + ' l ' + L.slice(1).concat(R).join(' '), pts };
    };
    const strike = (t, s, seed) => {
      const x0 = W * (0.1 + 0.8 * hash(seed, 1)), x1 = x0 + (hash(seed, 2) - 0.5) * W * 0.25, y1 = H * (0.35 + 0.25 * hash(seed, 3));
      const main = bolt(x0, -40, x1, y1, 14, 13 * s + 4, seed); let draw = main.d;
      for (let b = 0; b < 2; b++) {   // Äste
        const p = main.pts[3 + Math.floor(hash(seed, 10 + b) * 7)], dir = hash(seed, 12 + b) < 0.5 ? -1 : 1;
        draw += ' ' + bolt(p[0], p[1], p[0] + dir * W * (0.05 + 0.08 * hash(seed, 14 + b)), p[1] + H * (0.08 + 0.12 * hash(seed, 16 + b)), 7, 3.5 * s + 1, seed * 7 + b).d;
      }
      const dur = 0.36;
      ev.push(`Dialogue: 1,${cs(t * 1000)},${cs(Math.min(TLEND, t + dur) * 1000)},A,,0,0,0,,{\\an7\\pos(0,0)\\shad0\\bord${(7 * s + 3).toFixed(1)}\\3c${glowCol}\\3a&H50&\\blur${(6 * s + 3).toFixed(1)}\\1c${col}\\alpha&H00&${flick}\\p1}${draw}`);
      const fa = hex2(255 - (18 + 55 * K.staerke) * s);   // Aufleuchten des ganzen Himmels
      ev.push(`Dialogue: 0,${cs(t * 1000)},${cs(Math.min(TLEND, t + dur) * 1000)},A,,0,0,0,,{\\an7\\pos(0,0)\\shad0\\bord0\\1c${col}\\alpha&H${fa}&\\t(55,65,\\alpha&HFF&)\\t(105,115,\\alpha&H${fa}&)\\t(170,340,\\alpha&HFF&)\\p1}m 0 0 l ${W} 0 l ${W} ${H} l 0 ${H}`);
    };
    for (const ft of flocks(K, 18 - 13 * K.staerke, 2.5)) {
      strike(ft, 1, id++);
      if (hash(id, 171) < 0.35) strike(ft + 0.35 + 0.3 * hash(id, 172), 0.6, id++);
    }
  }
  // Laser: zwei Fächer von unten, schwenken mit jedem Schlag weiter und leuchten auf der Kick auf
  if (mine('laser')) {
    const K = A.laser, col = assCol(K.farbe), spans = atmoSpans(K.teile), nB = 3 + Math.round(3 * K.staerke), origins = [[W * 0.18, H + 30], [W * 0.82, H + 30]];
    const beam = 'm 0 -3 l 6000 -3 l 6000 3 l 0 3';
    const ang = (o, i, t) => 90 + (o === 0 ? -1 : 1) * (14 + 52 * i / Math.max(1, nB - 1)) * (0.55 + 0.45 * Math.sin(t * 0.9 + o * 2.1)) + 9 * Math.sin(t * 2.3 + i);
    const bs = BEAT.beats;
    for (let k = 0; k < bs.length - 1; k++) {
      const t0 = bs[k], t1 = bs[k + 1], lv = spanLevel(spans, t0); if (lv <= 0.05 || t0 >= TLEND) continue;
      const kick = Math.min(1, (BEAT.kick[k] || 0.5)), aOn = hex2(255 - lv * (110 + 145 * kick) * (0.5 + 0.5 * K.staerke)), aOff = hex2(255 - lv * 70 * (0.5 + 0.5 * K.staerke)), ms = Math.round((t1 - t0) * 1000);
      origins.forEach(([ox, oy], o) => {
        for (let i = 0; i < nB; i++)
          ev.push(`Dialogue: 0,${cs(t0 * 1000)},${cs(Math.min(TLEND, t1) * 1000)},A,,0,0,0,,{\\an7\\pos(${ox.toFixed(0)},${oy.toFixed(0)})\\org(${ox.toFixed(0)},${oy.toFixed(0)})\\shad0\\frz${ang(o, i, t0).toFixed(1)}\\t(\\frz${ang(o, i, t1).toFixed(1)})\\bord5\\3c${col}\\3a&HA0&\\blur4\\1c${col}\\alpha&H${aOn}&\\t(0,${Math.round(ms * 0.8)},\\alpha&H${aOff}&)\\p1}${beam}`);
      });
    }
  }
  // Augen (Housi 05.12.2026): mehrere leuchtende Augenpaare im Dunkeln. Sie gehen auf, blinzeln, schauen mit der
  // Schlitzpupille umher und gehen wieder zu; bei Drops öffnen sich mehrere Paare auf einmal. Oben, unten oder am Rand,
  // damit die Schrift frei bleibt; Standard hinter dem Text und hinter dem Vordergrund (Augen zwischen den Bäumen)
  if (mine('augen')) {
    const K = A.augen, col = assCol(K.farbe), pup = assCol('#140600'), core = assCol(mixHex(K.farbe, '#ffffff', 0.65)), spans = atmoSpans(K.teile), sz = K.groesse;
    const eye = 'm -30 0 b -16 -19 16 -19 30 0 b 16 15 -16 15 -30 0';
    const slit = 'm 0 -13 b 4 -6 4 6 0 13 b -4 6 -4 -6 0 -13';
    const orb = 'm -24 0 b -24 -9 -13 -15 0 -15 b 13 -15 24 -9 24 0 b 24 9 13 15 0 15 b -13 15 -24 9 -24 0';
    const dl = (t0, t1, txt) => { if (t1 <= t0 || t1 <= 0 || t0 >= TLEND) return; ev.push(`Dialogue: 0,${cs(Math.max(0, t0) * 1000)},${cs(Math.min(TLEND, t1) * 1000)},A,,0,0,0,,${txt}`); };
    // Spinne: acht kleine Augen in zwei Reihen (x, y, Radius), gehen nacheinander an
    const SPIDER = [[-13, 0, 7], [13, 0, 7], [-4.5, -10, 3.6], [4.5, -10, 3.6], [-25, -11, 4.2], [25, -11, 4.2], [-19, -23, 3], [19, -23, 3]];
    const pair = (id, t0, life, lv) => {
      const art = K.arten[Math.floor(hash(id, 230) * K.arten.length) % K.arten.length];
      const r = sz * (0.6 + 1.0 * hash(id, 201) ** 1.5), S = Math.round(r * 100), L = Math.round(life * 1000);
      const zone = hash(id, 202), u = hash(id, 203), v = hash(id, 204);
      const x = zone < 0.6 ? W * (0.08 + 0.84 * u) : zone < 0.8 ? W * (0.04 + 0.12 * u) : W * (0.84 + 0.12 * u);
      const y = zone < 0.35 ? H * (0.07 + 0.21 * v) : zone < 0.6 ? H * (0.72 + 0.18 * v) : H * (0.08 + 0.84 * v);
      const a = hex2(255 * (0.45 - 0.45 * lv));
      if (art === 'spinne') {
        const k = 1.7 * r;
        SPIDER.forEach(([dx, dy, er], i) => {
          const d = 90 * i + Math.round(200 * hash(id, 240 + i)), R = er * k, ex = x + dx * k, ey = y + dy * k;
          const fade = `\\alpha&HFF&\\t(${d},${d + 350},\\alpha&H${a}&)\\t(${Math.max(d + 400, L - 450)},${L},\\alpha&HFF&)`;
          dl(t0, t0 + life, `{\\an5\\pos(${ex.toFixed(0)},${ey.toFixed(0)})\\fscx${Math.round(R * 100)}\\fscy${Math.round(R * 100)}\\shad0\\bord${(R * 0.5).toFixed(1)}\\3c${col}\\blur${(R * 0.9).toFixed(1)}\\1c${col}${fade}\\p1}${SHAPE.kreis}`);
          const hR = R * 0.28;   // Glanzpunkt
          dl(t0, t0 + life, `{\\an5\\pos(${(ex - R * 0.32).toFixed(0)},${(ey - R * 0.32).toFixed(0)})\\fscx${Math.round(hR * 100)}\\fscy${Math.round(hR * 100)}\\shad0\\bord0\\blur${(hR * 0.4).toFixed(1)}\\1c&HFFFFFF&${fade}\\p1}${SHAPE.kreis}`);
        });
        return;
      }
      const gap = (art === 'daemon' ? 30 : 34) * r * (1.25 + 0.3 * hash(id, 205)), tilt = art === 'daemon' ? 14 + 10 * hash(id, 206) : 6 + 10 * hash(id, 206);
      const blinks = [Math.round(L * (0.3 + 0.2 * hash(id, 208)))]; if (hash(id, 207) < 0.5 && L > 3500) blinks.push(Math.round(L * (0.62 + 0.15 * hash(id, 209))));
      // Lider pro Stück [sa, sb): Öffnen am Anfang, Blinzeln, Schliessen am Ende (Zeiten relativ zum Stück); Sy = volle Höhe
      const lid = (sa, sb, Sy = S) => {
        let s = sa === 0 ? `\\fscy0\\t(0,260,\\fscy${Sy})` : '';
        for (const b of blinks) if (b >= sa + 150 && b + 170 < sb) s += `\\t(${b - sa},${b - sa + 70},\\fscy0)\\t(${b - sa + 70},${b - sa + 170},\\fscy${Sy})`;
        if (sb === L) s += `\\t(${L - sa - 240},${L - sa},\\fscy0)`;
        return s;
      };
      const nseg = 2 + (hash(id, 210) < 0.5 ? 1 : 0);
      for (const side of [-1, 1]) {
        const ex = x + side * gap, fz = side * tilt;   // innere Augenwinkel tiefer: böser Blick
        if (art === 'daemon') {
          // Dämon: runde Glut ohne Pupille, weissglühender Kern, flackert leicht
          const Sc = Math.round(S * 0.5), fl = []; for (let m = 400; m < L - 400; m += 300 + Math.round(400 * hash(id, 250 + m))) fl.push(`\\t(${m},${m + 120},\\3a&H40&)\\t(${m + 120},${m + 300},\\3a&H70&)`);
          dl(t0, t0 + life, `{\\an5\\pos(${ex.toFixed(0)},${y.toFixed(0)})\\fscx${S}\\fscy${S}\\frz${fz.toFixed(1)}\\shad0\\bord${(7 * r).toFixed(1)}\\3c${col}\\3a&H70&\\blur${(12 * r).toFixed(1)}\\1c${col}\\1a&H${a}&${lid(0, L)}${fl.join('')}\\p1}${orb}`);
          dl(t0, t0 + life, `{\\an5\\pos(${ex.toFixed(0)},${y.toFixed(0)})\\fscx${Sc}\\fscy${Sc}\\frz${fz.toFixed(1)}\\shad0\\bord0\\blur${(4 * r).toFixed(1)}\\1c${core}\\alpha&H${a}&${lid(0, L, Sc)}\\p1}${orb}`);
          continue;
        }
        dl(t0, t0 + life, `{\\an5\\pos(${ex.toFixed(0)},${y.toFixed(0)})\\fscx${S}\\fscy${S}\\frz${fz.toFixed(1)}\\shad0\\bord${(5 * r).toFixed(1)}\\3c${col}\\3a&H70&\\blur${(9 * r).toFixed(1)}\\1c${col}\\alpha&H${a}&${lid(0, L)}\\p1}${eye}`);
        // Pupille schaut in 2 bis 3 Blicken umher (gleitet jeweils in 0,28 s an die neue Stelle)
        let px = 0;
        for (let k = 0; k < nseg; k++) {
          const sa = Math.round(L * k / nseg), sb = k === nseg - 1 ? L : Math.round(L * (k + 1) / nseg), nx = (hash(id, 211 + k) - 0.5) * 18 * r;
          dl(t0 + sa / 1000, t0 + sb / 1000, `{\\an5\\move(${(ex + px).toFixed(0)},${y.toFixed(0)},${(ex + nx).toFixed(0)},${y.toFixed(0)},0,280)\\fscx${S}\\fscy${S}\\frz${fz.toFixed(1)}\\shad0\\bord0\\1c${pup}\\alpha&H10&${lid(sa, sb)}\\p1}${slit}`);
          px = nx;
        }
      }
    };
    let id = 9500000;
    if (K.anzahl === 'einzeln') {
      // einzeln (Build 86): immer nur ein Paar, danach eine Pause (kürzer bei mehr Stärke)
      for (let t = 0.5 + 2 * hash(1, 231); t < TLEND;) {
        const lv = spanLevel(spans, t); if (lv <= 0.1) { t += 0.25; continue; }
        const life = 3.5 + 4.5 * hash(id, 220); pair(id, t, life, lv); id++;
        t += life + 0.8 + (4 - 3.2 * K.staerke) * hash(id, 232);
      }
    } else {
      // laufend: im Schnitt 0,12 bis 0,67 Paare pro Sekunde, je 3 bis 8 s offen (bei voller Stärke rund 4 Paare gleichzeitig)
      for (let t = 0; t < TLEND; t += 0.1) {
        const lv = spanLevel(spans, t); if (lv <= 0.1) continue;
        if (hash(Math.round(t * 10) + 300000, 221) < (0.12 + 0.55 * K.staerke) * lv * 0.1) { pair(id, t, 3 + 5 * hash(id, 220), lv); id++; }
      }
      // Drops: mehrere Paare gehen auf einmal auf
      if (EVON() && EV.drop.length) for (const d of EV.drop) {
        const lv = spanLevel(spans, d.t); if (lv <= 0.2) continue;
        for (let i = 0, n = 3 + Math.round(5 * K.staerke); i < n; i++, id++) pair(id, d.t + 0.35 * hash(id, 222), 2.5 + 3 * hash(id, 223), lv);
      }
    }
  }
  // ---------- Bühnenlicht (Housi 05.12.2026) ----------
  const beatLoop = (spans, fn) => { const bs = BEAT.beats; for (let k = 0; k < bs.length - 1; k++) { const t0 = bs[k], t1 = bs[k + 1], lv = spanLevel(spans, t0); if (lv <= 0.05 || t0 >= TLEND) continue; fn(k, t0, t1, lv, Math.min(1, BEAT.kick[k] || 0.5), Math.round((t1 - t0) * 1000)); } };
  // Scheinwerfer: weiche Lichtkegel von oben, schwenken langsam hin und her und leuchten auf der Kick auf
  if (mine('scheinwerfer')) {
    const K = A.scheinwerfer, col = assCol(K.farbe), spans = atmoSpans(K.teile), nS = 2 + Math.round(3 * K.staerke), Lc = H * 1.35, hw = Lc * Math.tan(10 * Math.PI / 180), ay = -40;
    const ax = i => W * (nS === 1 ? 0.5 : 0.1 + 0.8 * i / (nS - 1));
    const ang = (i, t) => (i - (nS - 1) / 2) * -7 + 24 * Math.sin(t * 0.5 + i * 1.9) + 8 * Math.sin(t * 1.2 + i * 0.7);
    const cone = x => `m ${x.toFixed(0)} ${ay} l ${(x - hw).toFixed(0)} ${(ay + Lc).toFixed(0)} l ${(x + hw).toFixed(0)} ${(ay + Lc).toFixed(0)}`;
    beatLoop(spans, (k, t0, t1, lv, kick, ms) => {
      const m = 0.45 + 0.55 * K.staerke, aOn = hex2(255 - lv * (60 + 90 * kick) * m), aOff = hex2(255 - lv * 50 * m);
      for (let i = 0; i < nS; i++) {
        const x = ax(i), org = `\\org(${x.toFixed(0)},${ay})`;
        ev.push(`Dialogue: 0,${cs(t0 * 1000)},${cs(Math.min(TLEND, t1) * 1000)},A,,0,0,0,,{\\an7\\pos(0,0)${org}\\shad0\\bord0\\blur45\\1c${col}\\frz${ang(i, t0).toFixed(1)}\\t(\\frz${ang(i, t1).toFixed(1)})\\alpha&H${aOn}&\\t(0,${Math.round(ms * 0.7)},\\alpha&H${aOff}&)\\p1}${cone(x)}`);
        ev.push(`Dialogue: 1,${cs(t0 * 1000)},${cs(Math.min(TLEND, t1) * 1000)},A,,0,0,0,,{\\an5\\pos(${x.toFixed(0)},${ay + 10})\\fscx6000\\fscy4000\\shad0\\bord0\\blur30\\1c${col}\\alpha&H${hex2(255 - lv * (120 + 100 * kick))}&\\t(0,${Math.round(ms * 0.7)},\\alpha&H${hex2(255 - lv * 110)}&)\\p1}${SHAPE.kreis}`);
      }
    });
  }
  // Farblicht: drei weiche Lichtflächen von unten; die Farben wechseln jeden Takt (4 Schläge), Aufleuchten auf der Kick
  if (mine('farblicht')) {
    const K = A.farblicht, spans = atmoSpans(K.teile), pal = [0, 200, 290, 40].map(d => assCol(hueRot(K.farbe, d))), m = 0.4 + 0.6 * K.staerke;
    beatLoop(spans, (k, t0, t1, lv, kick, ms) => {
      const bar = Math.floor(k / 4), fresh = k % 4 === 0;
      [0.15, 0.5, 0.85].forEach((fx, j) => {
        const c = pal[(bar + j) % pal.length], cPrev = pal[(bar + j + pal.length - 1) % pal.length], on = (k + j) % 2 === 0 ? 1 : 0.6;
        const aOn = hex2(255 - lv * (45 + 85 * kick * on) * m), aOff = hex2(255 - lv * 30 * m);
        ev.push(`Dialogue: 0,${cs(t0 * 1000)},${cs(Math.min(TLEND, t1) * 1000)},A,,0,0,0,,{\\an5\\pos(${(W * fx).toFixed(0)},${(H * 1.1).toFixed(0)})\\fscx${Math.round(W * 0.22 * 100)}\\fscy${Math.round(H * 0.4 * 100)}\\shad0\\bord0\\blur140\\1c${fresh ? cPrev : c}${fresh ? `\\t(0,250,\\1c${c})` : ''}\\alpha&H${aOn}&\\t(0,${Math.round(ms * 0.8)},\\alpha&H${aOff}&)\\p1}${SHAPE.kreis}`);
      });
    });
  }
  // Strobo: kurze Blitze über das ganze Bild auf kräftigen Schlägen; bei Drops eine schnelle Salve
  if (mine('strobo')) {
    const K = A.strobo, col = assCol(K.farbe), spans = atmoSpans(K.teile), full = `m 0 0 l ${W} 0 l ${W} ${H} l 0 ${H}`;
    const flash = (t, lv) => { if (t >= TLEND) return; ev.push(`Dialogue: 2,${cs(t * 1000)},${cs(Math.min(TLEND, t + 0.05) * 1000)},A,,0,0,0,,{\\an7\\pos(0,0)\\shad0\\bord0\\1c${col}\\alpha&H${hex2(255 - lv * (60 + 120 * K.staerke))}&\\p1}${full}`); };
    beatLoop(spans, (k, t0, t1, lv, kick) => { if (kick >= 0.8 && hash(k, 241) < 0.2 + 0.6 * K.staerke) flash(t0, lv); });
    if (EVON() && EV.drop.length) for (const d of EV.drop) { const lv = spanLevel(spans, d.t); if (lv > 0.2) for (let i = 0, n = 6 + Math.round(6 * K.staerke); i < n; i++) flash(d.t + i * 0.08, lv); }
  }
  // ---------- Audiovisualizer (Housi 05.12.2026): aus dem Spektrum des Haupt-Audios, 50 Bilder pro Sekunde ----------
  if (['balken', 'kreis', 'welle'].some(mine)) {
    const SP = spectrum(), R = SP.rate;
    const frame = (f, layer, txt) => ev.push(`Dialogue: ${layer},${cs(f * 1000 / R)},${cs(Math.min(TLEND, (f + 1) / R) * 1000)},A,,0,0,0,,${txt}`);
    const P = (x, y) => `${x.toFixed(0)} ${y.toFixed(0)}`;
    const alph = (K, lv) => 255 - lv * 255 * (0.3 + 0.7 * K.staerke);
    // Balken: 32 Balken von Bass (links) bis Höhen (rechts) am unteren Rand, mit schwachem Spiegelbild
    if (mine('balken')) {
      const K = A.balken, col = assCol(K.farbe), spans = atmoSpans(K.teile), g = K.groesse, NB = 32;
      const wd = Math.min(W * 0.94, W * 0.62 * g), step = wd / NB, bw = step * 0.62, x0 = CX - wd / 2 + (step - bw) / 2, hm = H * 0.17 * g, by = H * 0.92, gp = H * 0.006;
      for (let f = 0; f < SP.n; f++) {
        const lv = spanLevel(spans, f / R); if (lv <= 0.02) continue;
        let up = '', dn = '';
        for (let i = 0; i < NB; i++) {
          const v = (SP.band(f, 2 * i) + SP.band(f, 2 * i + 1)) / 2, h = Math.max(H * 0.004, v * hm), x = x0 + i * step;
          up += `m ${P(x, by - h)} l ${P(x + bw, by - h)} ${P(x + bw, by)} ${P(x, by)} `;
          dn += `m ${P(x, by + gp)} l ${P(x + bw, by + gp)} ${P(x + bw, by + gp + h * 0.3)} ${P(x, by + gp + h * 0.3)} `;
        }
        const a = alph(K, lv);
        frame(f, 0, `{\\an7\\pos(0,0)\\shad0\\bord${(3 * g).toFixed(1)}\\3c${col}\\3a&H${hex2(255 - (255 - a) * 0.45)}&\\blur${(5 * g).toFixed(1)}\\1c${col}\\1a&H${hex2(a)}&\\p1}${up}`);
        frame(f, 0, `{\\an7\\pos(0,0)\\shad0\\bord0\\blur${(4 * g).toFixed(1)}\\1c${col}\\1a&H${hex2(255 - (255 - a) * 0.3)}&\\p1}${dn}`);
      }
    }
    // Kreis: Ring um die Bildmitte, schlägt nach aussen aus (Bass unten, Höhen oben, links und rechts gespiegelt) und pumpt mit dem Bass
    if (mine('kreis')) {
      const K = A.kreis, col = assCol(K.farbe), spans = atmoSpans(K.teile), g = K.groesse, NP = 128, R0 = Math.min(W, H) * 0.24 * g, amp = Math.min(W, H) * 0.11 * g;
      for (let f = 0; f < SP.n; f++) {
        const lv = spanLevel(spans, f / R); if (lv <= 0.02) continue;
        const bass = SP.bass(f); let outer = '', inner = '';
        for (let p = 0; p < NP; p++) {
          const th = 2 * Math.PI * p / NP, u = p <= NP / 2 ? p / (NP / 2) : (NP - p) / (NP / 2), b = Math.round((1 - u) * (SP.nb - 1));
          const r = R0 * (1 + 0.07 * bass) + amp * SP.band(f, b), ri = R0 * (0.9 + 0.08 * bass);
          outer += (p ? ' ' : 'm ' + P(CX + r * Math.sin(th), CY - r * Math.cos(th)) + ' l') + (p ? P(CX + r * Math.sin(th), CY - r * Math.cos(th)) : '');
          if (p % 2 === 0) inner += (p ? ' ' : 'm ' + P(CX + ri * Math.sin(th), CY - ri * Math.cos(th)) + ' l') + (p ? P(CX + ri * Math.sin(th), CY - ri * Math.cos(th)) : '');
        }
        const a = alph(K, lv);
        frame(f, 0, `{\\an7\\pos(0,0)\\shad0\\bord${(5 * g).toFixed(1)}\\3c${col}\\3a&H${hex2(a)}&\\blur${(4 * g).toFixed(1)}\\1a&HFF&\\p1}${outer}`);
        frame(f, 0, `{\\an7\\pos(0,0)\\shad0\\bord${(2 * g).toFixed(1)}\\3c${col}\\3a&H${hex2(255 - (255 - a) * (0.35 + 0.5 * bass))}&\\blur${(6 * g).toFixed(1)}\\1a&HFF&\\p1}${inner}`);
      }
    }
    // Welle: die Schwingung als Linie quer durchs Bild, an den Enden ruhig
    if (mine('welle')) {
      const K = A.welle, col = assCol(K.farbe), spans = atmoSpans(K.teile), g = K.groesse, NP = SP.wp, wd = Math.min(W * 0.96, W * 0.7 * g), x0 = CX - wd / 2, amp = H * 0.12 * g;
      for (let f = 0; f < SP.n; f++) {
        const lv = spanLevel(spans, f / R); if (lv <= 0.02) continue;
        const pts = []; for (let p = 0; p < NP; p++) pts.push(P(x0 + wd * p / (NP - 1), CY + SP.wave(f, p) * amp * Math.sin(Math.PI * p / (NP - 1)) ** 0.6));
        const a = alph(K, lv);
        // hin und zurück auf derselben Linie: eine Fläche ohne Inhalt, nur der Rand ist sichtbar
        frame(f, 0, `{\\an7\\pos(0,0)\\shad0\\bord${(2.5 * g).toFixed(1)}\\3c${col}\\3a&H${hex2(a)}&\\blur${(3 * g).toFixed(1)}\\1a&HFF&\\p1}m ${pts[0]} l ${pts.slice(1).join(' ')} ${pts.slice(1, -1).reverse().join(' ')}`);
      }
    }
  }
  if (!ev.length) return false;
  const head = `[Script Info]\n; Lyricster · Atmosphäre ${lage} · ${song}\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nScaledBorderAndShadow: yes\nYCbCr Matrix: None\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: A,Arial,20,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
  fs.writeFileSync(file, head + ev.join('\n') + '\n', 'utf8');
  return ev.length;
}

// ---------- Screams Wort für Wort (Phase C2, Housi-RoadMap) ----------
// Laut gesungene Zeilen (Gesangsspur) bekommen pro Wort den Einsatz aus dem Gesang. Findet Lyricster nicht genug Einsätze,
// bleibt die Zeile wie sie ist. Drehbuch "wortfuerwort": "auto" (Standard: laute Zeilen), Liste von Songteilen, oder "aus"
const WFW = FX.screams === false ? 'aus' : (FX.wortfuerwort == null || FX.wortfuerwort === '' ? 'auto' : FX.wortfuerwort);
if (EVON() && EV.voc && EV.vocOn.length && WFW !== 'aus' && WFW !== false) {
  const parts = Array.isArray(WFW) ? WFW.map(x => String(x).toLowerCase().trim()).filter(Boolean) : null;
  let n = 0;
  for (const l of LINES) {
    if (parts ? !parts.some(p => l.section.toLowerCase().startsWith(p)) : l.kind === 'clean') continue;
    const ws = words(l.text).length; if (ws < 2 || ws > 10) continue;
    let sum = 0, c = 0; for (let t = l.start; t < l.end; t += 0.02) { sum += vocAt(t); c++; }
    if (!c || (!parts && sum / c < 0.42)) continue;               // automatisch: nur laute Zeilen (Screams, Shouts)
    const cand = EV.vocOn.filter(o => o.t > l.start + 0.08 && o.t < l.end - 0.05);
    if (cand.length < ws - 1) continue;
    const pick = cand.slice().sort((a, b) => b.s - a.s).slice(0, ws - 1).sort((a, b) => a.t - b.t);
    l.wordT = [l.start, ...pick.map(o => o.t)]; n++;
  }
  if (n) console.log('Screams Wort für Wort: ' + n + ' Zeilen');
}
const pumpAmt = I => 0.02 + 0.2 * I * I;          // Pulsieren auf Kicks: bis +22 %
const shakeAmt = I => 3 + 34 * I * I;             // Wackeln in Pixel

// ---------- Doppelzeilen: Komma oder TapTool-Marker trennt die Zeile in zwei Teile ----------
const syl = s => (s.toLowerCase().match(/[aeiouyäöü]+/g) || []).length || 1;
const MARKERS = (timing.markers || []).filter(x => typeof x === 'number').sort((a, b) => a - b);
LINES.forEach(l => {
  const ws = words(l.text);
  const m = MARKERS.find(x => x > l.start + 0.15 && x < l.end - 0.15);
  const ci = ws.findIndex(w => /,$/.test(w));
  if ((m == null && ci < 0) || ws.length < 2) return;
  let k;
  if (ci >= 0 && ci < ws.length - 1) k = ci + 1;
  else {
    const want = (m - l.start) / (l.end - l.start) * syl(l.text); let acc = 0; k = 1;
    for (let j = 0; j < ws.length - 1; j++) { acc += syl(ws[j]); if (acc <= want + 0.5) k = j + 1; }
  }
  const est = l.start + (l.end - l.start) * syl(ws.slice(0, k).join(' ')) / syl(l.text);
  l.split = { k, t: m != null ? m : snapBeat(est), marker: m != null };
  l.rows = [ws.slice(0, k).join(' ').replace(/,$/, ''), ws.slice(k).join(' ')];
});

// Zeilenumbruch: zu lange Zeilen gehen auf zwei Reihen statt kleiner zu werden
const LAYOUT = new Map();
function layout(l, fsWant, maxw = MAXW) {
  const key = l.i + '|' + fsWant + '|' + maxw; if (LAYOUT.has(key)) return LAYOUT.get(key);
  let res;
  if (l.rows) res = { rows: l.rows, fs: Math.min(...l.rows.map(r => fitFs(disp(r), fsWant, maxw))), split: l.split.t };
  else {
    const ws = words(l.text), one = disp(l.text);
    if (font.width(one, fsWant) <= maxw || ws.length < 3) res = { rows: [l.text], fs: fitFs(one, fsWant, maxw), split: null };
    else {
      let best = 1, bw = 1e9;
      for (let k = 1; k < ws.length; k++) {
        const w = Math.max(font.width(disp(ws.slice(0, k).join(' ')), fsWant), font.width(disp(ws.slice(k).join(' ')), fsWant));
        if (w < bw) { bw = w; best = k; }
      }
      const rows = [ws.slice(0, best).join(' '), ws.slice(best).join(' ')];
      res = { rows, fs: Math.min(...rows.map(r => fitFs(disp(r), fsWant, maxw))), split: null };
      if (HOCH && ws.length >= 4 && res.fs < fsWant * 0.8) {
        let b3 = null, w3 = 1e9;
        for (let i = 1; i < ws.length - 1; i++) for (let j = i + 1; j < ws.length; j++) {
          const rr = [ws.slice(0, i), ws.slice(i, j), ws.slice(j)].map(x => x.join(' '));
          const w = Math.max(...rr.map(r => font.width(disp(r), fsWant))); if (w < w3) { w3 = w; b3 = rr; }
        }
        const fs3 = Math.min(...b3.map(r => fitFs(disp(r), fsWant, maxw)));
        if (fs3 > res.fs * 1.12) res = { rows: b3, fs: fs3, split: null };
      }
    }
  }
  LAYOUT.set(key, res); return res;
}

// Segmente: pro Wort (optional schrittweise sichtbar) oder pro Buchstabe (Schreibmaschine)
function wordSegs(text, reveal = 1) {
  const ws = words(text), n = ws.length;
  return ws.map((w, j) => ({ t: disp(w) + (j < n - 1 ? ' ' : ''), red: isRed(w), a: clamp(reveal * n * 1.15 - j) }));
}
function charSegs(text, reveal = 1) {
  const out = []; const ws = words(text); const total = disp(text).length; let idx = 0;
  ws.forEach((w, j) => {
    const r = isRed(w);
    for (const ch of disp(w) + (j < ws.length - 1 ? ' ' : '')) { out.push({ t: ch, red: r, a: clamp(reveal * total * 1.1 - idx) }); idx++; }
  });
  return out;
}

// ---------- Ein- und Ausgänge: wechseln von Zeile zu Zeile ----------
const ENTRIES = {
  calm: ['blurin', 'spread', 'rise'],
  normal: ['punch', 'slide', 'zoom', 'flip', 'swing', 'spread', 'words', 'typewriter'],
  heavy: ['slam', 'punch', 'zoom', 'slide', 'glitchin', 'swing', 'flip', 'words'],
};
const EXITS = {
  calm: ['fade', 'blurout', 'rise'],
  normal: ['fade', 'zoomout', 'drop', 'squash', 'blurout'],
  heavy: ['zoomout', 'glitchout', 'drop', 'squash', 'blurout'],
};
{
  let pe = '', px = '';
  LINES.forEach(l => {
    const set = l.kind === 'clean' ? 'calm' : l.I > 0.7 ? 'heavy' : 'normal';
    const a = ENTRIES[set], b = EXITS[set];
    let j = Math.floor(hash(l.i, 71) * a.length); if (a[j] === pe) j = (j + 1) % a.length;
    let q = Math.floor(hash(l.i, 72) * b.length); if (b[q] === px) q = (q + 1) % b.length;
    let j2 = (j + 1 + Math.floor(hash(l.i, 74) * (a.length - 1))) % a.length;
    l.ent = a[j]; l.ent2 = a[j2]; l.ex = b[q]; pe = l.ent; px = l.ex; l.calm = set === 'calm';
    l.dir = hash(l.i, 73) < 0.5 ? -1 : 1;
  });
}
const EXIT_DUR = { fade: 0.12, zoomout: 0.12, drop: 0.18, squash: 0.08, blurout: 0.2, glitchout: 0.14, rise: 0.6 };
const exitDur = (ex, calm) => calm ? 0.65 : EXIT_DUR[ex] || 0.12;

function entry(name, u, dir) {
  const s = { dx: 0, dy: 0, sx: 1, sy: 1, a: clamp(u / 0.04), fsp: 0, fry: 0, frz: 0, blur: 0, glitch: 0, reveal: 1, mode: '', burst: 0, flash: 0 };
  switch (name) {
    case 'punch': s.sx = s.sy = lerp(1.4, 1, clamp(u / 0.05)); s.burst = 1; break;
    case 'slam': { const k = clamp(u / 0.07); s.dy = -380 * (1 - ei(k)); s.sx = s.sy = u < 0.07 ? 1 : 1 + 0.18 * Math.exp(-(u - 0.07) / 0.05); s.burst = u > 0.07 ? 1 : 0; s.flash = u >= 0.07 ? Math.exp(-(u - 0.07) / 0.1) : 0; s.a = clamp(u / 0.03); break; }
    case 'slide': s.dx = dir * 1300 * (1 - eo(u / 0.14)); s.blur = 14 * (1 - clamp(u / 0.14)); s.a = clamp(u / 0.05); break;
    case 'zoom': s.sx = s.sy = lerp(0.2, 1, eo(u / 0.15)); s.blur = 10 * (1 - clamp(u / 0.15)); s.a = clamp(u / 0.08); break;
    case 'flip': s.sy = eo(u / 0.1); s.a = clamp(u / 0.02); break;
    case 'swing': s.fry = dir * 85 * (1 - eo(u / 0.18)); s.a = clamp(u / 0.06); break;
    case 'spread': s.fsp = 110 * (1 - eo(u / 0.2)); s.a = clamp(u / 0.1); break;
    case 'words': s.reveal = clamp(u / 0.32); s.mode = 'w'; s.a = 1; break;
    case 'typewriter': s.reveal = clamp(u / 0.28); s.mode = 'c'; s.a = 1; break;
    case 'glitchin': s.glitch = u < 0.15 ? 1 : 0; s.a = u < 0.15 ? (hash(Math.floor(u * 60), 74) < 0.6 ? 1 : 0.2) : 1; s.burst = 1; break;
    case 'blurin': s.blur = 28 * (1 - eo(u / 0.45)); s.a = clamp(u / 0.45); s.sx = s.sy = lerp(1.08, 1, eo(u / 0.5)); break;
    case 'rise': s.dy = 70 * (1 - eo(u / 0.5)); s.a = clamp(u / 0.45); break;
    case 'zoomhuge': s.sx = s.sy = lerp(2.8, 1, eo(u / 0.08)); s.a = clamp(u / 0.03); s.burst = 1.3; s.flash = Math.exp(-Math.max(0, u) / 0.12); break;
  }
  return s;
}
function exitApply(s, name, v) {
  if (v <= 0) return;
  switch (name) {
    case 'fade': s.a *= 1 - v; break;
    case 'zoomout': s.sx *= 1 + 0.6 * v; s.sy *= 1 + 0.6 * v; s.a *= 1 - v; s.blur += 8 * v; break;
    case 'drop': s.dy += 260 * v * v; s.frz += 8 * v; s.a *= 1 - v; break;
    case 'squash': s.sy *= 1 - v; s.sx *= 1 + 0.15 * v; if (v >= 1) s.a = 0; break;
    case 'blurout': s.blur += 30 * v; s.a *= 1 - v; break;
    case 'glitchout': s.glitch = 1; s.a *= (1 - v) * (hash(Math.floor(v * 20), 75) < 0.6 ? 1 : 0.25); break;
    case 'rise': s.dy -= 50 * v; s.a *= 1 - v; break;
  }
}

// Weisses Aufblitzen in Rot bei sehr starken Kicks in den heftigen Teilen
const redFlashAt = (I, p) => I > 0.85 && p > 0.95 ? clamp((p - 0.95) * 2) : 0;

// ---------- Allgemeine Zeile (ein oder zwei Reihen) ----------
// o: { y, fsWant, maxw, salt, alpha, glow, drift }
function lineItems(l, t, f, out, o) {
  const L = layout(l, o.fsWant, o.maxw || MAXW);
  const calm = l.calm, I = l.I;
  const inT = l.start - 0.03 - (calm ? 0.15 : 0);
  const exd = outWin(l, exitDur(l.ex, calm));
  if (t < inT || t > l.end + exd) return;
  const p = pump(t), v = clamp((t - l.end) / exd);
  const gap = L.fs * 0.98, two = L.rows.length >= 2;
  L.rows.forEach((row, r) => {
    const rStart = two && L.split && r === 1 ? L.split - 0.03 : inT;
    if (t < rStart) return;
    let y = o.y;
    if (two) {
      // Doppelzeile: der zweite (aktuelle) Teil kommt in die Mitte, der erste rückt um eine Zeile nach oben (MITTIG);
      // bisher rückte das Paar um die Mitte
      if (L.split) { const m = eo((t - L.split + 0.03) / 0.12); y += MITTIG ? (r === 0 ? -gap * m : 0) : (r === 0 ? -gap / 2 * m : gap / 2); }
      else y += (r - (L.rows.length - 1) / 2) * gap;
    }
    const s = entry(two && L.split && r === 1 ? l.ent2 : l.ent, t - rStart, l.dir * (r ? -1 : 1));
    exitApply(s, l.ex, v);
    if (s.a <= 0.01) return;
    if (o.drift) { const uu = clamp((t - inT) / (l.end + exd - inT)); s.dy += lerp(28, -28, uu); s.sx *= lerp(1, 1.05, uu); s.sy *= lerp(1, 1.05, uu); }
    const shk = calm ? 0 : shakeAmt(I) * (0.25 + 0.75 * Math.min(1.2, p)) + s.burst * shakeAmt(I) * 1.2 * Math.exp(-(t - rStart) / 0.2);
    const ps = calm ? 1 : 1 + pumpAmt(I) * p;
    let segs = s.mode === 'c' ? charSegs(row, s.reveal) : wordSegs(row, s.mode === 'w' ? s.reveal : 1);
    if (l.wordT) {   // Scream: jedes Wort erscheint mit seinem Einsatz im Gesang und knallt kurz rein
      const off = r ? words(L.rows.slice(0, r).join(' ')).length : 0;
      segs = wordSegs(row, 1).map((sg, j) => { const wt = l.wordT[off + j]; return wt == null ? sg : { ...sg, a: clamp((t - wt + 0.02) / 0.05) }; });
    }
    const salt = o.salt + r * 3;
    out.push({
      segs, x: CX + s.dx + sh(f, salt) * shk, y: y + s.dy + sh(f, salt + 1) * shk, sx: s.sx * ps, sy: s.sy * ps, fs: L.fs,
      a: s.a * (o.alpha == null ? 1 : o.alpha), rot: s.frz + sh(f, salt + 2) * shk * 0.04, fry: s.fry, fsp: s.fsp, blur: s.blur,
      glow: (o.glow == null ? 0.85 : o.glow) + (calm ? 0 : 1.3 * I * Math.min(1.3, p)),
      glitch: Math.max(s.glitch, !calm && I > 0.6 && hash(f, salt + 9) < 0.02 + 0.35 * clamp(p - 0.8) * I ? 0.6 : 0),
      red: calm ? 0 : redFlashAt(I, p), salt,
    });
    if (s.flash > 0.03) out.push({ edge: Math.min(1, 0.9 * I * s.flash) });
  });
}

// ---------- Items pro Bild ----------
function itemsAt(t, f) {
  const out = [];
  intro(t, f, out);
  for (const l of LINES) {
    if (t < l.start - 1.2 || t > l.end + 8) continue;
    ({ chorus: chorusLine, verse: verseLine, break: breakLine, clean: cleanLine, '2step': twoStepLine, breakdown: breakdownLine, schluss: schlussLine })[l.kind](l, t, f, out);
  }
  // Kick-Effekte in den heftigen Teilen: Blitz am Bildrand, Druckwelle
  const act = LINES.find(l => t >= l.start - 0.05 && t <= l.end + 0.1);
  if (act && act.I >= 0.8 && act.kind !== 'clean') {
    const { k, dt } = beatAt(t), kk = BEAT.kick[k] || 0;
    if (kk > 0.75 && dt < 0.4) {
      out.push({ edge: Math.min(1, (act.I - 0.55) * 1.3 * kk * Math.exp(-dt / 0.08)) });
      if (act.I >= 0.95 && kk > 0.95) out.push({ ring: 1 - dt / 0.4, r: 250 + 2900 * eo(dt / 0.4) });
    }
  }
  // Ereignisse aus den Stems (Phase C2b): Snare = Ruck, Becken = Blitz am Rand, Drop = Druckwelle, Gesang = Glow atmet mit
  if (EVON()) {
    const I = act ? act.I : 0.4, calm = act && (act.calm || act.kind === 'clean');
    const sn = calm ? 0 : evPulse(EV.snare, t, 0.07, 1.3), cr = calm ? 0 : evPulse(EV.crash, t, 0.16, 1.2), dr = evPulse(EV.drop, t, 0.3, 1.2);
    const vo = vocAt(t), ch = calm ? 0 : evPulse(EV.chug, t, 0.05, 1.2), gi = calm ? 0 : gitAt(t);
    for (const it of out) {
      if (!it.segs) continue;
      if (sn > 0.02) { const j = (6 + 26 * I) * sn; it.x += sh(f, (it.salt || 0) + 71) * j; it.y += sh(f, (it.salt || 0) + 72) * j * 0.6; it.rot = (it.rot || 0) + sh(f, (it.salt || 0) + 73) * j * 0.05; }
      if (ch > 0.03) { const j = (4 + 16 * I) * ch; it.x += sh(f, (it.salt || 0) + 81) * j; it.sy *= 1 - 0.02 * ch; }
      if (gi > 0.15) { const j = (0.5 + 5 * I) * gi; it.x += sh(f, (it.salt || 0) + 83) * j; it.y += sh(f, (it.salt || 0) + 84) * j; }
      if (vo > 0.05 && it.glow != null) { it.glow *= 1 + 0.55 * vo; it.sx *= 1 + 0.025 * vo * (calm ? 0.4 : 1); it.sy *= 1 + 0.025 * vo * (calm ? 0.4 : 1); }
    }
    if (cr > 0.25 && I >= 0.5) out.push({ edge: Math.min(1, 0.55 * I * cr) });
    if (dr > 0.05 && act) {   // Instrumentalteile bleiben leer (Regelwerk-Vorschlag Lyricvideos)
      out.push({ edge: Math.min(1, 0.8 * dr) });
      const k = EV.drop.filter(x => x.t <= t).pop();
      if (k && t - k.t < 0.6) out.push({ ring: 1 - (t - k.t) / 0.6, r: 300 + 3200 * eo((t - k.t) / 0.6) });
    }
  }
  return out;
}

// Intro: zuerst Housis Logo, danach der Titel als flackernde Neonröhre (kurz)
const LOGO_FILE = path.join(__dirname, 'logo', 'Housi Logo Weiss.svg');
// Eigenes Logo (Build 97): --logo <Bild> (PNG, JPG oder WebP, am besten mit transparentem Hintergrund) statt Housis Logo,
// --logo aus = ohne Logo. Ein Bild-Logo kommt als Ebene ins Video (weich ein- und ausgeblendet, mit Schein); Housis Logo ist eine
// Vektor-Zeichnung in der Textspur (flackert an, glitcht weg)
const LOGO_ARG = typeof opt('logo') === 'string' ? opt('logo') : null;
const LOGO_PNG = FX.logo !== false && LOGO_ARG && LOGO_ARG !== 'aus' && /.(png|jpe?g|webp)$/i.test(LOGO_ARG) && fs.existsSync(LOGO_ARG) ? path.resolve(LOGO_ARG) : null;
const LOGO = FX.logo !== false && !LOGO_PNG && LOGO_ARG !== 'aus' && fs.existsSync(LOGO_FILE) ? require('./svg2ass.js').svgToAss(LOGO_FILE, 1900) : null;
const HAS_LOGO = !!(LOGO || LOGO_PNG);
if (LOGO_ARG && LOGO_ARG !== 'aus' && !LOGO_PNG && FX.logo !== false) console.log('Eigenes Logo nicht gefunden oder kein Bild (PNG, JPG, WebP): ' + LOGO_ARG);
// Logo am Anfang oder als Abspann (Build 96, Housi 06.12.2026): Drehbuch "logo": true (automatisch) | "anfang" | "ende" | false.
// Automatisch: Beginnt der Gesang vor 7 s, ist vorne kein Platz (Logo 0,5 bis 6 s) und Logo und Titel kommen nach der letzten
// Zeile als Abspann: Titel 1,6 s, dann das Logo 4,2 s. Reicht der Song danach nicht, wird das Video verlängert (Ton: Stille)
const FIRST = LINES[0] ? LINES[0].start : 13, LASTL = LINES[LINES.length - 1], LASTE = LASTL ? LASTL.end : 0;
const LOGO_MODE = !HAS_LOGO ? "aus" : FX.logo === "anfang" || FX.logo === "ende" ? FX.logo : FIRST >= 7 ? "anfang" : "ende";
const LOGO_T = { from: 0.5, to: 6.0 };
const TITLE = { from: Math.min(8.4, Math.max(1, FIRST - 5)), to: Math.max(2, FIRST - 0.12) };
const TITLE_END = FIRST < 2.5, TITLE_START = !TITLE_END;              // Titel vorne nur, wenn er nicht in den Gesang fällt, sonst im Abspann
// Links im Abspann (Build 96, Housi: «funktioniert nur optisch»): Drehbuch "links": ["youtube.com/@…", …], höchstens 4 Zeilen
// unter dem Logo; das Logo rückt dafür nach oben und wird kleiner. Ohne Logo im Abspann stehen die Links allein da
const LINKS = (Array.isArray(FX.links) ? FX.links : []).map(x => String(x).trim()).filter(Boolean).slice(0, 4);
const ABS = LASTL && (LOGO_MODE === "ende" || LINKS.length || TITLE_END) ? (() => {
  const from = LASTE + (LASTL.kind === "schluss" ? 3.0 : 1.0);       // nach dem Zerfallen der letzten Zeile
  const withLogo = LOGO_MODE === "ende";
  const t = TITLE_END ? { from, to: from + 1.6 } : null;
  const s = t ? t.to - 0.2 : from;
  const lg = withLogo ? { from: s, to: s + (LINKS.length ? 6.2 : 4.2), links: LINKS.length > 0 } : null;
  const ln = LINKS.length ? { from: withLogo ? s + 1.8 : s, to: withLogo ? lg.to : s + 4.2 } : null;
  return { title: t, logo: lg, links: ln, end: (lg ? lg.to : ln ? ln.to : t.to) + 0.5 };
})() : null;
// Bild-Logo: Zeitfenster (am Anfang oder im Abspann)
const LOGO_WIN = LOGO_PNG ? (LOGO_MODE === "anfang" ? LOGO_T : ABS && ABS.logo) || null : null;
// Ende der Zeitachse: Song oder Abspann, was später kommt
const TLEND = ABS ? Math.max(DUR, ABS.end) : DUR;
function intro(t, f, out) {
  if (LOGO && LOGO_MODE === "anfang") logoAt(LOGO_T, t, f, out);
  if (ABS) { if (ABS.logo && LOGO) logoAt(ABS.logo, t, f, out); if (ABS.title) titleAt(ABS.title, t, f, out); if (ABS.links) linksAt(ABS.links, t, f, out); }
  if (TITLE_START) titleAt(TITLE, t, f, out);
}
function logoAt(W0, t, f, out) {
  if (t >= W0.from && t <= W0.to) {
    const u = t - W0.from, left = W0.to - t, p = pump(t);
    let a = clamp(u / 0.9);
    if (u < 0.5 && hash(Math.floor(t * 30), 16) < 0.35) a *= 0.2;           // zündet flackernd
    const out1 = left < 0.45;                                                // glitcht weg
    if (out1 && hash(Math.floor(t * 30), 17) < 0.4) a *= 0.15;
    const up = W0.links ? eo(clamp((u - 1.4) / 0.8)) : 0;                    // mit Links: nach oben und kleiner
    const sc = (HOCH ? 0.9 : 1) * lerp(1.1, 1, eo(u / 1.2)) * (1 + 0.03 * p) * (out1 ? 1 + 0.25 * (1 - left / 0.45) : 1) * (1 - 0.4 * up);
    out.push({ segs: [{ t: `{\\p1}${LOGO.drawing}{\\p0}` }], x: CX + (out1 ? sh(f, 18) * 30 : 0), y: CY - 360 * up, sx: sc, sy: sc, fs: 600, a: a * (out1 ? left / 0.45 : 1), rot: 0, blur: 12 * (1 - eo(u / 0.9)), glow: 0.9 + 0.35 * Math.sin(u * 2.2) + 0.6 * p, glitch: out1 ? 0.8 : (hash(Math.floor(t * 20), 19) < 0.03 ? 0.5 : 0), salt: 2 });
  }
}
function linksAt(W0, t, f, out) {
  if (t < W0.from || t > W0.to) return;
  const left = W0.to - t, out1 = left < 0.45, n = LINKS.length;
  const fsz = Math.min(...LINKS.map(s => fitFs(s, 130, Math.min(3000, MAXW))));
  const y0 = ABS.logo ? CY + 330 : CY - (n - 1) * 95;
  LINKS.forEach((s, i) => {
    const u = t - W0.from - 0.22 * i; if (u <= 0) return;                    // eine Zeile nach der anderen
    let a = clamp(u / 0.5) * (out1 ? left / 0.45 : 1);
    if (u < 0.35 && hash(Math.floor(t * 30) + i * 7, 41) < 0.3) a *= 0.25;   // flackert an
    if (out1 && hash(Math.floor(t * 30) + i * 5, 42) < 0.4) a *= 0.15;
    out.push({ segs: [{ t: s }], x: CX + (out1 ? sh(f, 43 + i) * 24 : 0), y: y0 + i * 190 + 40 * (1 - eo(clamp(u / 0.6))), sx: 1, sy: 1, fs: fsz,
      a, rot: 0, blur: 6 * (1 - eo(clamp(u / 0.5))), glow: 0.8, glitch: out1 ? 0.7 : 0, salt: 30 + i });
  });
}
function titleAt(TITLE, t, f, out) {
  if (t < TITLE.from || t > TITLE.to) return;
  const u = (t - TITLE.from) / (TITLE.to - TITLE.from);
  const blk = Math.floor(t * 20);
  let on;
  if (u < 0.25) on = hash(blk, 11) < 0.18 + u;
  else if (u < 0.8) on = hash(blk, 12) > 0.07;
  else on = hash(blk, 13) > 0.03 + ei((u - 0.8) / 0.2) * 0.6;
  if (!on) return;
  const end = t > TITLE.to - 0.45;
  const TITEL = disp(FX.titel || song), fsz = fitFs(TITEL, 660);
  out.push({ segs: [{ t: TITEL }], x: CX, y: CY, sx: 1 + 0.04 * u, sy: 1 + 0.04 * u, fs: fsz, a: 0.82 + 0.18 * hash(f, 14), rot: 0, glow: 1.4, glitch: end ? 0.9 : (hash(blk, 15) < 0.05 ? 0.6 : 0), salt: 1 });
}

// Hook: wechselnder Auftritt je nach Chorus, immer stärker
function hookEntry(l) {
  const hk = (() => { let n = 0; for (let p = l.prev; p && p.section === l.section; p = p.prev) if (p.hook) n++; return n; })();
  if (l.kind === 'schluss') return ['slam', 'swing', 'zoomhuge'][Math.min(2, LINES.filter(x => x.kind === 'schluss' && x.hook && x.start < l.start).length)];
  if (l.num === 1) return hk % 2 ? 'slam' : 'punch';
  if (l.num === 2) return hk % 2 ? 'swing' : 'spread';
  return hk % 2 ? 'slam' : 'zoomhuge';
}
function hookItem(l, t, f, salt, y = CY - 60) {
  const L = layout(l, 540, 3000), u = t - (l.start - 0.03), s = entry(hookEntry(l), u, l.dir), I = l.I, p = pump(t);
  const shk = shakeAmt(I) * (0.3 + 0.7 * Math.min(1.2, p)) + shakeAmt(I) * 1.5 * Math.exp(-Math.max(0, u) / 0.28) * Math.max(0.6, s.burst);
  const ps = 1 + pumpAmt(I) * 1.2 * p;
  return {
    segs: wordSegs(L.rows.join(' ')), x: CX + s.dx + sh(f, salt) * shk, y: y + s.dy + sh(f, salt + 1) * shk, sx: s.sx * ps, sy: s.sy * ps, fs: L.fs, a: s.a,
    rot: s.frz + sh(f, salt + 2) * shk * 0.03, fry: s.fry, fsp: s.fsp, blur: s.blur,
    glow: 1 + 1.0 * Math.exp(-Math.max(0, u) / 0.18) + 1.4 * I * Math.min(1.3, p),
    glitch: s.glitch || (I > 0.9 && hash(f, salt + 5) < 0.3 * clamp(p - 0.7) ? 0.7 : 0), red: redFlashAt(I, p), salt, flash: s.flash,
  };
}

// Chorus: Hook knallt rein, wird dann klein oben (Kopfzeile), die anderen Zeilen kommen darunter
function chorusLine(l, t, f, out) {
  if (l.hook) {
    const fol = []; for (let n = l.next; n && n.section === l.section && !n.hook; n = n.next) fol.push(n);
    let nh = l.next; while (nh && nh.section === l.section && !nh.hook) nh = nh.next;
    const nextHook = nh && nh.section === l.section ? nh : null;
    if (t < l.start - 0.03) return;
    const it = hookItem(l, t, f, 100 + l.i * 7);
    if (it.flash > 0.03) out.push({ edge: Math.min(1, it.flash * l.I) });
    if (!fol.length) { it.a *= 1 - clamp((t - l.end) / outWin(l, 0.15)); if (it.a > 0) out.push(it); return; }
    const hEnd = nextHook && nextHook.start - fol[fol.length - 1].end < 1.2 ? nextHook.start : fol[fol.length - 1].end + 0.1;
    if (t >= l.end) {
      const u = eo((t - l.end) / 0.18), p = pump(t);
      it.y = lerp(it.y, MITTIG ? CY - 760 : CY - 600, u); it.x = lerp(it.x, CX + sh(f, 9) * 4 * l.I, u);
      it.sx = it.sy = lerp(it.sx, 0.5 * (1 + 0.05 * l.I * p), u); it.rot *= 1 - u; it.fry *= 1 - u; it.fsp *= 1 - u;
      it.a = lerp(1, 0.45, u) * (1 - clamp((t - hEnd) / 0.12));
      it.glow = lerp(it.glow, 0.7, u); it.glitch = 0; it.red *= 1 - u;
    }
    if (t < hEnd + 0.12) out.push(it);
    return;
  }
  let hasHook = false; for (let p = l.prev; p && p.section === l.section; p = p.prev) if (p.hook) { hasHook = true; break; }
  // Housi 29.11.2026: Sind zwei Zeilen zu sehen, steht die aktuelle in der Mitte (vorher Mitte + 260); die Hook liegt darüber
  lineItems(l, t, f, out, { y: hasHook && !MITTIG ? CY + 260 : CY, fsWant: 400, salt: 200 + l.i * 5 });
}

// Verse: Zeile für Zeile, wechselnde Auftritte
function verseLine(l, t, f, out) { lineItems(l, t, f, out, { y: CY, fsWant: 440, salt: 300 + l.i * 5 }); }

// Break: erste Zeilen bauen auf (kommen näher, Flackern nimmt zu bis zum Schlag), danach hart
function breakLine(l, t, f, out) {
  const first = LINES.find(x => x.kind === 'break');
  const slam = LINES.find(x => x.kind === 'break' && x.prev && x.prev.kind === 'break' && x.start - x.prev.end > 1.5);
  if (slam && l.start >= slam.start) {
    if (l === slam) { l.ent = 'slam'; l.I = Math.max(l.I, 0.9); }
    lineItems(l, t, f, out, { y: CY, fsWant: 460, salt: 380 + l.i * 5 });
    return;
  }
  const tEnd = slam ? slam.start - 0.02 : LINES.filter(x => x.kind === 'break').pop().end;
  const T = clamp((t - first.start) / (tEnd - first.start));
  const last = !(l.next && l.next.kind === 'break' && (!slam || l.next.start < slam.start));
  const hold = last ? tEnd : l.end;
  const inT = l.start - 0.2; if (t < inT || t > hold + 0.15) return;
  let a = fadeA(t, inT, 0.3, hold, last ? 0.02 : outWin(l, 0.2));
  if (hash(Math.floor(t * 30), 20 + l.i) < 0.04 + 0.55 * T * T) a *= 0.15 + 0.35 * hash(f, 21);
  if (a <= 0) return;
  const u = clamp((t - inT) / (hold - inT)), j = 2 + 14 * T * T;
  const L = layout(l, 440, MAXW / 1.25), gap = L.fs * 0.98, sc = lerp(0.75, 1.02, u) + 0.2 * T * u;
  L.rows.forEach((row, r) => out.push({
    segs: wordSegs(row), x: CX + sh(f, 22) * j, y: CY + (r - (L.rows.length - 1) / 2) * gap * sc + sh(f, 23) * j, sx: sc, sy: sc, fs: L.fs, a, rot: 0,
    glow: 0.6 + 1.2 * T, glitch: T > 0.8 && hash(f, 24) < 0.25 ? 0.5 : 0, salt: 400 + l.i * 3 + r,
  }));
}

// Clean: ruhig, langsam ein und aus, Text treibt leicht
// Bis Build 54 war «ohni dini Seel» fest als leise Zeile eingetragen (kleiner, halb durchsichtig); Housi 29.11.2026: alle gleich gross
function cleanLine(l, t, f, out) {
  lineItems(l, t, f, out, { y: CY, fsWant: 360, salt: 500 + l.i * 5, alpha: 1, glow: 0.6, drift: true });
}

// Wortlayout in einer Reihe (Mittelpunkte)
function rowLayout(ws, fsz, spMul = 1) {
  const sp = font.width(' ', fsz) * spMul, wd = ws.map(w => font.width(w, fsz)), tot = wd.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  let x = CX - tot / 2; return wd.map(w => { const c = x + w / 2; x += w + sp; return c; });
}

// 2Step: Wörter in einer Reihe, hüpfen abwechselnd auf den Takt, Glitch
function twoStepLine(l, t, f, out) {
  const inT = l.start - 0.03, d = t - inT; if (d < 0) return;
  const a = fadeA(t, inT, 0.04, l.end, outWin(l, 0.08)); if (a <= 0) return;
  const ws = words(l.text).map(disp), fsz = fitFs(ws.join('   '), 440), xs = rowLayout(ws, fsz, 3);
  const { k, dt } = beatAt(t), p = pump(t), I = l.I, j = shakeAmt(I) * (0.3 + 0.7 * p);
  const gl = hash(f, 30) < 0.06 + 0.3 * clamp(p - 0.6) ? 0.7 : 0;
  ws.forEach((w, wi) => {
    const mine = (wi + k) % 2 === 0, e = Math.exp(-dt / 0.09) * (BEAT.kick[k] || 0.5);
    const hop = mine ? -90 * e : 0, bump = mine ? 1 + 0.12 * e : 1;
    out.push({ segs: [{ t: w, red: isRed(w) }], x: xs[wi] + sh(f, 31 + wi) * j, y: CY + hop + sh(f, 32 + wi) * j, sx: lerp(1.3, 1, eo(d / 0.07)) * bump * (1 + pumpAmt(I) * 0.5 * p), sy: lerp(1.3, 1, eo(d / 0.07)) * bump * (1 + pumpAmt(I) * 0.5 * p), fs: fsz, a, rot: sh(f, 33 + wi) * j * 0.06, glow: 0.9 + (mine ? 1.2 * e : 0) + 0.6 * p, glitch: gl, red: redFlashAt(I, p), salt: 600 + l.i * 10 + wi });
  });
}

// Breakdown: Wörter verstreut, springen auf starken Schlägen an neue Plätze
function breakdownLine(l, t, f, out) {
  const inT = l.start - 0.03, d = t - inT; if (d < 0) return;
  const a = fadeA(t, inT, 0.03, l.end, outWin(l, 0.06)); if (a <= 0) return;
  const ws = words(l.text).map(disp), n = ws.length;
  const { k } = beatAt(t);
  let lk = k; while (lk > 0 && (BEAT.kick[lk] || 0) < 0.55 && BEAT.beats[lk] > l.start) lk--;
  if (BEAT.beats[lk] < l.start - 0.05) lk = -1 - l.i;
  const p = pump(t), I = l.I, j = shakeAmt(I) * (0.3 + 0.8 * p);
  const since = t - Math.max(l.start, lk >= 0 ? BEAT.beats[lk] : l.start);
  const rowH = Math.min(420, 1650 / Math.max(1, n - 1));
  ws.forEach((w, wi) => {
    const sc = 0.8 + 0.4 * hash(lk, wi, 41), fsz = fitFs(w, Math.min(520 * sc, rowH * 1.05), 1900);
    const half = font.width(w, fsz) / 2 + 140;
    const x = clamp(CX + sh(lk * 17 + wi * 5, 42) * 950, half, W - half);
    const y = clamp(CY + (wi - (n - 1) / 2) * rowH + sh(lk * 13 + wi, 43) * 40, 260, H - 260);
    const ps = lerp(1.35, 1, eo(since / 0.06)) * (1 + pumpAmt(I) * p);
    out.push({ segs: [{ t: w, red: isRed(w) }], x: x + sh(f, 44 + wi) * j, y: y + sh(f, 45 + wi) * j, sx: ps, sy: ps, fs: fsz, a, rot: sh(lk * 7 + wi, 46) * 9, glow: 1 + 1.5 * Math.min(1.3, p), glitch: hash(f, 47 + wi) < 0.1 + 0.5 * clamp(p - 0.6) ? 0.8 : 0, red: redFlashAt(I, p), salt: 700 + l.i * 10 + wi });
  });
}

// Schluss: Hooks mit wechselndem Auftritt, Silbenzeilen aus dem Drehbuch (Scheissegal: «So scheiss e-gal») Silbe für Silbe, letzte Hook bleibt stehen und zerfällt
function schlussLine(l, t, f, out) {
  const finalLine = !l.next;
  if ((FX.silben || []).some(x => normTxt(x).replace(/-/g, '') === normTxt(l.text).replace(/-/g, ''))) {
    // Silben aus dem Drehbuch: Leerzeichen trennt Wörter, Bindestrich trennt Silben (der Bindestrich bleibt sichtbar)
    const src = (FX.silben || []).find(x => normTxt(x).replace(/-/g, '') === normTxt(l.text).replace(/-/g, ''));
    const parts = disp(src).replace(/-/g, '-|').split(/\s+|\|/).filter(Boolean);
    const full = disp(l.text), fsz = fitFs(full, 640);
    const sp = font.width(' ', fsz) * 1.8; let x = CX - (font.width(full, fsz) + 0.8 * font.width(' ', fsz) * (parts.length - 2)) / 2; const xs = [];
    for (const pt of parts) { const w = font.width(pt, fsz); xs.push(x + w / 2); x += w + (pt.endsWith('-') ? 0 : sp); }
    const dur = l.end - l.start, on = parts.map((_, i) => i ? Math.max(l.start + 0.1, snapBeat(l.start + dur * i / parts.length)) : l.start);
    const aOut = 1 - clamp((t - l.end) / outWin(l, 0.25)), p = pump(t);
    parts.forEach((pt, i) => {
      const dt = t - on[i]; if (dt < -0.03 || aOut <= 0) return;
      const shk = 50 * Math.exp(-Math.max(0, dt) / 0.25) + shakeAmt(l.I) * 0.4 * p;
      if (dt >= 0 && dt < 0.4) { out.push({ edge: Math.exp(-dt / 0.1) }); out.push({ ring: 1 - dt / 0.4, r: 250 + 2900 * eo(dt / 0.4) }); }
      const ps = lerp(1.6, 1, clamp(dt / 0.06)) * (1 + pumpAmt(l.I) * p);
      out.push({ segs: [{ t: pt }], x: xs[i] + sh(f, 50 + i) * shk, y: CY + sh(f, 51 + i) * shk, sx: ps, sy: ps, fs: fsz, a: aOut, rot: sh(f, 52 + i) * shk * 0.03, glow: 1 + 1.2 * Math.exp(-Math.max(0, dt) / 0.2), glitch: 0, red: dt >= 0 && dt < 0.08 ? 1 : 0, salt: 800 + i });
    });
    return;
  }
  if (t < l.start - 0.03) return;
  const it = hookItem(l, t, f, 900 + l.i);
  if (it.flash > 0.03) out.push({ edge: Math.min(1, it.flash) });
  if (!finalLine) { it.a *= 1 - clamp((t - l.end) / outWin(l, 0.3)); if (it.a > 0) out.push(it); return; }
  const brk = ABS ? l.end + 1.2 : Math.min(l.end + 3, DUR - 4.5);
  if (t < brk) {
    if (t > l.end) { const calm = clamp((t - l.end) / 1.5); it.x = lerp(it.x, CX, calm); it.y = lerp(it.y, CY - 60, calm); it.sx = it.sy = lerp(it.sx, 1, calm); it.glow = lerp(it.glow, 1, calm); it.red = 0; it.glitch = 0; }
    out.push(it); return;
  }
  const str = disp(l.text), fsz = it.fs; let x = CX - font.width(str, fsz) / 2; let ci = 0;
  for (const ch of str) {
    const w = font.width(ch, fsz), cx = x + w / 2; x += w; ci++;
    if (ch === ' ') continue;
    const t0 = brk + 1.3 * hash(ci, 61), u = clamp((t - t0) / 1.8);
    if (u >= 1) continue;
    const shake = t < t0 ? 6 * clamp((t - brk) / 0.5) : 0;
    out.push({ segs: [{ t: ch }], x: cx + sh(ci, 62) * 220 * u + sh(f, 63 + ci) * shake, y: CY - 60 + 700 * u * u + sh(f, 64 + ci) * shake, sx: 1 - 0.25 * u, sy: 1 - 0.25 * u, fs: fsz, a: 1 - ei(u), rot: sh(ci, 65) * 60 * u, glow: 0.9 * (1 - u), glitch: t - brk < 0.35 ? 0.8 : 0, salt: 1000 + ci });
  }
}

// ---------- ASS schreiben ----------
const hx = v => Math.round(clamp(v) * 255).toString(16).toUpperCase().padStart(2, '0');
const alphaTag = a => `&H${hx(1 - a)}&`;
const cs = ms => { const c = Math.round(ms / 10); const h = Math.floor(c / 360000), m = Math.floor(c / 6000) % 60, s = Math.floor(c / 100) % 60; return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
// Farbe der «roten» Wörter (Housi 05.12.2026): Drehbuch "rotfarbe": "#rrggbb", Standard Rot wie bisher; der Glow etwas dunkler
const ROTF = /^#[0-9a-f]{6}$/i.test(FX.rotfarbe || '') ? FX.rotfarbe : '#ff2a1a';
const ROTG = '#' + [1, 3, 5].map(i => Math.round(parseInt(ROTF.slice(i, i + 2), 16) * 0.88).toString(16).padStart(2, '0')).join('');
const WHITE = '&HFFFFFF&', REDC = assCol(ROTF), GLOWC = '&HFFE2C4&', GLOWR = assCol(ROTG);
const r1 = v => Math.round(v * 10) / 10;
const bgr = (r, g, b) => `&H${[b, g, r].map(v => Math.round(clamp(v / 255) * 255).toString(16).toUpperCase().padStart(2, '0')).join('')}&`;

function segText(segs, glowLayer, aMul, red = 0) {
  const fill = red > 0 ? bgr(255, 255 * (1 - 0.82 * red), 255 * (1 - 0.88 * red)) : WHITE;
  const gfill = red > 0 ? bgr(lerp(196, 255, red), lerp(226, 40, red), lerp(255, 30, red)) : GLOWC;
  return segs.map(s => {
    const c = s.red ? (glowLayer ? GLOWR : REDC) : (glowLayer ? gfill : fill);
    const a = aMul * (s.a == null ? 1 : s.a);
    return `{\\1c${c}\\3c${c}\\alpha${alphaTag(a)}}${s.t}`;
  }).join('');
}

function emit(it, f, st, en, lines) {
  const D = (layer, tags, txt) => lines.push(`Dialogue: ${layer},${st},${en},T,,0,0,0,,{\\an5${tags}}${txt}`);
  if (it.edge != null) {
    if (it.edge < 0.03) return;
    const a = alphaTag(0.55 * clamp(it.edge)), base = `\\pos(0,0)\\an7\\bord0\\shad0\\blur50\\1c${GLOWC}\\1a${a}\\p1`;
    const r = (x1, y1, x2, y2) => `m ${x1} ${y1} l ${x2} ${y1} l ${x2} ${y2} l ${x1} ${y2}`;
    lines.push(`Dialogue: 0,${st},${en},T,,0,0,0,,{${base}}${r(-80, -80, W + 80, 60)} ${r(-80, H - 60, W + 80, H + 80)} ${r(-80, -80, 60, H + 80)} ${r(W - 60, -80, W + 80, H + 80)}{\\p0}`);
    return;
  }
  if (it.ring != null) {
    if (it.ring < 0.03) return;
    const sc = r1(it.r);
    lines.push(`Dialogue: 0,${st},${en},T,,0,0,0,,{\\an5\\pos(${CX},${CY})\\fscx${sc}\\fscy${sc}\\bord${r1(8 + 22 * it.ring)}\\blur16\\shad0\\1a&HFF&\\3c${GLOWC}\\3a${alphaTag(0.55 * it.ring)}\\p1}m 0 -100 b 55 -100 100 -55 100 0 b 100 55 55 100 0 100 b -55 100 -100 55 -100 0 b -100 -55 -55 -100 0 -100{\\p0}`);
    return;
  }
  if (it.a <= 0.01) return;
  const sx = it.sx == null ? 1 : it.sx, sy = it.sy == null ? sx : it.sy, k = it.fs / 300;
  const x = Math.round(it.x), y = Math.round(it.y);
  const rot = (it.rot ? `\\frz${it.rot.toFixed(2)}` : '') + (it.fry ? `\\fry${it.fry.toFixed(1)}` : '') + (it.fsp ? `\\fsp${r1(it.fsp)}` : '');
  const geoAt = xx => `\\pos(${xx},${y})\\fs${r1(it.fs)}\\fscx${r1(sx * 100)}\\fscy${r1(sy * 100)}${rot}\\shad0`;
  const geo = geoAt(x);
  const g = clamp(it.glow * it.a, 0, 2.5), red = it.red || 0;
  if (g > 0.02) {
    D(0, `${geo}\\bord${r1(18 * k * sx)}\\blur${r1(34 * k)}`, segText(it.segs, true, Math.min(1, 0.4 * g), red));
    D(1, `${geo}\\bord${r1(5 * k * sx)}\\blur${r1(9 * k)}`, segText(it.segs, true, Math.min(1, 0.52 * g), red));
  }
  const mblur = `\\bord0\\blur${r1(0.6 + (it.blur || 0))}`;
  if (it.glitch > 0) {
    const dx = Math.round((18 + 40 * hash(f, it.salt, 1)) * it.glitch * sx * k * 1.5);
    const plain = it.segs.map(s => `{\\alpha${alphaTag(0.7 * it.a * (s.a == null ? 1 : s.a))}}${s.t}`).join('');
    D(2, `${geoAt(x - dx)}\\bord0\\blur1\\1c&H0000FF&`, plain);
    D(2, `${geoAt(x + dx)}\\bord0\\blur1\\1c&HFFFF00&`, plain);
    const hh = it.fs * sy * 0.42, y1 = Math.round(y - hh + 2 * hh * hash(f, it.salt, 2)), y2 = Math.round(y1 + hh * (0.25 + 0.4 * hash(f, it.salt, 3)));
    const cut = Math.round(sh(f, it.salt + 4) * 90 * it.glitch * sx * k * 1.5);
    D(3, `${geo}${mblur}\\iclip(0,${y1},${W},${y2})`, segText(it.segs, false, it.a, red));
    D(3, `${geoAt(x + cut)}${mblur}\\clip(0,${y1},${W},${y2})`, segText(it.segs, false, it.a, red));
    return;
  }
  D(3, `${geo}${mblur}`, segText(it.segs, false, it.a, red));
}

function buildAss(file) {
  const head = `[Script Info]
; Lyricster · Textspur ${song} · v0.2.0.0 · Build 22 · erzeugt ${new Date().toISOString()}
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 2
ScaledBorderAndShadow: yes
YCbCr Matrix: None

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: T,Antonio,200,&H00FFFFFF,&H00FFFFFF,&H00FFFFFF,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const lines = []; const nF = Math.ceil(TLEND * FPS); let used = 0;
  const fmt = n => cs(Math.max(0, (n + 0.5) * 1000 / FPS));      // Grenzen in der Mitte zwischen zwei Bildern
  for (let f = 0; f < nF; f++) {
    const t = f / FPS, its = itemsAt(t, f); if (!its.length) continue; used++;
    const st = fmt(f - 1), en = fmt(f);
    for (const it of its) emit(it, f, st, en, lines);
  }
  fs.writeFileSync(file, head + lines.join('\n') + '\n', 'utf8');
  return { events: lines.length, frames: nF, used };
}

// ---------- ffmpeg ----------
function run(ff, args, cwd, label, total = DUR) {
  return new Promise((res, rej) => {
    const p = spawn(ff, args, { cwd }); let last = '', tail = '';
    p.stderr.on('data', d => { const s = d.toString(); tail = (tail + s).slice(-3000); const m = s.match(/time=(\S+).*speed=\s*(\S+)/); if (m && m[1] !== last) { last = m[1];
      if (process.env.LYR_PROGRESS) { const t = m[1].split(':').map(Number); process.stdout.write(`@@progress ${label.trim()} ${(t[0] * 3600 + t[1] * 60 + t[2]).toFixed(2)} ${total.toFixed(2)} ${m[2]}\n`); }
      else process.stdout.write(`\r${label} ${m[1]} von ${cs(total * 1000)}  (${m[2]})   `); } });
    p.on('close', c => { process.stdout.write('\n'); c ? rej(new Error(`ffmpeg ${label} Fehler ${c}\n${tail}`)) : res(); });
  });
}
// Mehrere ffmpeg gleichzeitig (Build 76): Fortschritt = Summe der fertigen Zeit aller Stücke. Schlägt eines fehl, werden die anderen beendet
function runPar(ff, jobs, cwd, label, total) {
  const done = jobs.map(() => 0), t0 = Date.now(), kids = [];
  let last = 0;
  const report = () => {
    const sum = done.reduce((a, b) => a + b, 0), now = Date.now();
    if (now - last < 400) return; last = now;
    const speed = (sum / Math.max(0.001, (now - t0) / 1000)).toFixed(3) + 'x';
    if (process.env.LYR_PROGRESS) process.stdout.write(`@@progress ${label.trim()} ${sum.toFixed(2)} ${total.toFixed(2)} ${speed}\n`);
    else process.stdout.write(`\r${label} ${cs(sum * 1000)} von ${cs(total * 1000)}  (${speed}, ${jobs.length} Stücke gleichzeitig)   `);
  };
  return Promise.all(jobs.map((args, i) => new Promise((res, rej) => {
    const p = spawn(ff, args, { cwd }); kids.push(p); let tail = '';
    p.stderr.on('data', d => { const s = d.toString(); tail = (tail + s).slice(-3000); const m = s.match(/time=(\d+):(\d+):([\d.]+)/); if (m) { done[i] = +m[1] * 3600 + +m[2] * 60 + +m[3]; report(); } });
    p.on('close', c => c ? rej(new Error(`ffmpeg ${label} Stück ${i + 1} Fehler ${c}\n${tail}`)) : res());
  }))).then(() => process.stdout.write('\n'), e => { for (const k of kids) try { k.kill(); } catch (_) {} throw e; });
}
// Schriften relativ zum Render-Ordner; liegt der Song auf einem anderen Laufwerk, absolut mit maskiertem Doppelpunkt
const fontsRel = (() => { const r = path.relative(OUT_DIR, path.join(__dirname, 'fonts')).replace(/\\/g, '/'); return path.isAbsolute(r) ? "'" + r.replace(':', '\\:') + "'" : r; })();
const subF = assName => `subtitles=${assName}:fontsdir=${fontsRel}`;
// Bild-Logo als Ebene (Build 97): src = Eingang samt Zeitversatz (mit Komma am Ende), cur = bisheriges Bild, out = neuer Name
let LOGO_DIM = null;
function logoPng(src, cur, out, w, h) {
  if (!LOGO_DIM) { const r = spawnSync(findFfmpeg(), ['-hide_banner', '-i', LOGO_PNG], { encoding: 'utf8' }); const m = /, (\d+)x(\d+)/.exec(String(r.stderr || '').split(/\r?\n/).find(l => /Video:/.test(l)) || ''); LOGO_DIM = m ? [Number(m[1]), Number(m[2])] : [1000, 600]; }
  const W0 = LOGO_WIN, [iw, ih] = LOGO_DIM, s = Math.min((HOCH ? 0.8 : 0.5) * w / iw, (HOCH ? 0.25 : 0.42) * h / ih) * (W0.links ? 0.6 : 1);
  const lw = Math.max(2, Math.round(iw * s / 2) * 2), lh = Math.max(2, Math.round(ih * s / 2) * 2);
  const x = Math.round((w - lw) / 2), y = Math.round((W0.links ? CY - 360 : CY) / H * h - lh / 2), sg = Math.max(2, w * 0.004).toFixed(1);
  return `${src}scale=${lw}:${lh}:flags=lanczos,format=rgba,fade=t=in:st=${W0.from.toFixed(3)}:d=0.9:alpha=1,fade=t=out:st=${(W0.to - 0.45).toFixed(3)}:d=0.45:alpha=1,split[${out}a][${out}b];` +
    `[${out}b]gblur=sigma=${sg}[${out}g];[${cur}][${out}g]overlay=x=${x}:y=${y}:format=rgb[${out}c];[${out}c][${out}a]overlay=x=${x}:y=${y}:format=rgb[${out}]`;
}
// Ohne Hintergrund (Textspur, Video auf Schwarz): gleiche Schnittstelle wie layers(); alpha = durchsichtig statt Schwarz (ProRes 4444)
// Durchsichtige Ausgabe (Build 98): libass und overlay mischen auf durchsichtigem Grund «vormultipliert» (Farbe schon mal Deckkraft);
// Schnittprogramme erwarten aber gerade Farben. Ohne Umrechnung wirken halbdurchsichtige Lichter, Nebel und Glow-Ränder zu dunkel.
// Umrechnen: Farbe = Farbe × 255 / Deckkraft, als Tabelle (lut2), darum schnell (4K rund 40 Bilder pro Sekunde)
const UNPM_E = "'if(y,min(255,x*255/y),0)'";
const UNPM = `format=gbrap,split[uc][ud];[ud]alphaextract,format=gbrap[ua];[uc][ua]lut2=c0=${UNPM_E}:c1=${UNPM_E}:c2=${UNPM_E}:c3=x,format=rgba`;
function plainLayers(w, h, alpha) {
  const files = LOGO_WIN ? [LOGO_PNG] : [];
  return {
    count: files.length,
    inputs: fps => files.flatMap(x => ['-framerate', String(fps), '-i', x]),
    graph: (pre, assName, post, fps, dur) => {
      const g = [`color=c=black${alpha ? '@0.0' : ''}:s=${w}x${h}:r=${fps}:d=${dur.toFixed(3)},format=${alpha ? 'rgba' : 'rgb24'},${pre}${subF(assName)}${alpha ? ':alpha=1' : ''}[t]`];
      let cur = 't';
      if (files.length) { g.push(logoPng(`[0:v]loop=loop=-1:size=1:start=0,setpts=N,trim=duration=${dur.toFixed(3)},${pre}`, cur, 'lo', w, h)); cur = 'lo'; }
      g.push(`[${cur}]${alpha ? UNPM : 'null'}${post}`);
      return g.join(';');
    }
  };
}
const COLOR = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];

// ---------- Ebenen für das fertige Video (Phase E) ----------
// Einmal vorbereitet (Render/Ebenen): Hintergrund in Zielgrösse, und der Vordergrund = dasselbe Bild, ausgeschnitten mit der
// Tiefenkarte (hell = nah). Pro Bild legt ffmpeg nur noch: Hintergrund → Text (libass, echte Transparenz) → Vordergrund.
// Hintergrund pro Songteil (Build 87): der Song wird in Abschnitte geteilt (Wechsel 0,8 s vor der ersten Zeile des Songteils,
// 1 s weich überblendet); jeder Abschnitt ist eine eigene Ebene, die nur in ihrem Zeitfenster da ist (trim), Hintergrund
// und Vordergrund blenden gleichzeitig über. Gleiche Bilder hintereinander werden ein Abschnitt
const BG_FD = 1.0;
function bgSegments() {
  const imgs = [{ bg: BG_FILE, depth: DEPTH_FILE }], idx = (bg, depth) => { let k = imgs.findIndex(m => m.bg === bg && m.depth === depth); if (k < 0) { imgs.push({ bg, depth }); k = imgs.length - 1; } return k; };
  if (!BG_TEILE.length) return { imgs, segs: [{ img: 0, a: -1e9, b: 1e9 }] };
  const names = new Set([...LINES, ...EMPTY_PARTS].map(l => l.section.toLowerCase()));
  const pick = sec => { const s = sec.toLowerCase(); return BG_TEILE.find(x => x.teil === s) || BG_TEILE.find(x => !names.has(x.teil) && s.startsWith(x.teil)); };
  const segs = [{ img: 0, a: -1e9, b: 1e9 }];
  let prevSec = null;
  // Songteile mit Text: Wechsel 0,8 s vor der ersten Zeile; leere Songteile (Build 96): Wechsel am Anfang ihrer Lücke
  const starts = [...LINES.map(l => ({ section: l.section, start: l.start, lead: 0.8 })), ...EMPTY_PARTS.map(p => ({ section: p.section, start: p.start, lead: 0 }))].sort((x, y) => x.start - y.start);
  for (const l of starts) {
    if (l.section === prevSec) continue; prevSec = l.section;
    const p = pick(l.section), img = p ? idx(p.bg, p.depth) : 0, last = segs[segs.length - 1];
    if (img === last.img) continue;
    const sw = Math.max(l.start - l.lead, last.a + BG_FD + 0.2, 0);
    if (sw >= DUR - 0.5) break;
    last.b = sw; segs.push({ img, a: sw, b: 1e9, teil: l.section });
  }
  return { imgs, segs };
}
// o.bg = false (Build 98): Text und Atmosphäre ohne Hintergrund, auf Schwarz oder (o.alpha) durchsichtig
async function layers(ff, w, h, o = { bg: true, alpha: false }) {
  const dir = path.join(OUT_DIR, 'Ebenen'); fs.mkdirSync(dir, { recursive: true });
  const fit = `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},setsar=1`;
  const { imgs, segs } = o.bg ? bgSegments() : { imgs: [], segs: [] };
  const SA = o.alpha ? ':alpha=1' : '';   // Text und Teilchen auf durchsichtigem Grund
  // pro Bild: Hintergrund und (mit Tiefenkarte) Vordergrund; Namen mit Nummer, ab dem zweiten Bild
  for (const [k, m] of imgs.entries()) {
    const sx = k ? `_${k + 1}` : '';
    m.bgPng = path.join(dir, `hintergrund${sx}_${w}x${h}.png`);
    await run(ff, ['-y', '-hide_banner', '-loglevel', 'error', '-i', m.bg, '-vf', `${fit},format=rgb24`, '-frames:v', '1', '-update', '1', m.bgPng], OUT_DIR, 'Hintergrund');
    m.fgPng = null;
    if (TIEFE && m.depth) {
      const lo = TIEFE.von * 2.55, span = Math.max(1, (TIEFE.bis - TIEFE.von) * 2.55);
      m.fgPng = path.join(dir, `vordergrund${sx}_${w}x${h}.png`);
      await run(ff, ['-y', '-hide_banner', '-loglevel', 'error', '-i', m.bg, '-i', m.depth, '-filter_complex',
        `[0:v]${fit},format=rgb24[b];[1:v]${fit},format=gray,lut=y='clip((val-${lo.toFixed(2)})*255/${span.toFixed(2)},0,255)'[m];[b][m]alphamerge,format=rgba`,
        '-frames:v', '1', '-update', '1', m.fgPng], OUT_DIR, 'Vordergrund');
    }
  }
  if (o.bg && segs.length > 1 && !layers.logged) { layers.logged = true; console.log('Hintergrund pro Songteil: ' + segs.slice(1).map(s => `${s.teil} ab ${cs(s.a * 1000)} → ${path.basename(imgs[s.img].bg)}`).join(', ')); }
  // Eingänge: pro Abschnitt Hintergrund und (falls vorhanden) Vordergrund
  const files = [];
  for (const s of segs) { s.bgIn = files.push(imgs[s.img].bgPng) - 1; s.fgIn = imgs[s.img].fgPng ? files.push(imgs[s.img].fgPng) - 1 : -1; }
  // Nebel (Phase E2): Rauschtextur klein (640x360), weich, nahtlos gespiegelt gekachelt; Gewichtung: dichter in der Ferne
  // (dunkel in der Tiefenkarte) und gegen unten. Pro Bild ziehen zwei Lagen verschieden schnell durch, die Stärke folgt den Songteilen
  const N = ATMO.nebel;
  const FGW = HOCH ? 360 : 640, FGH = HOCH ? 640 : 360, FG = FGW + ':' + FGH, FGX = FGW + 'x' + FGH;   // Nebelraster (Build 98: hoch im Hochformat)
  let fogIdx = -1;
  if (N) {
    const tile = path.join(dir, 'nebel_textur.png'), wgt = path.join(dir, `nebel_gewicht_${N.lage}.png`);
    // Wolken aus zwei Grössen Rauschen (klein gerechnet, dann weich vergrössert, breiter als hoch = Schwaden), auf vollen Kontrast gestreckt
    await run(ff, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=20x24:d=0.04', '-f', 'lavfi', '-i', 'color=c=gray:s=64x60:d=0.04', '-filter_complex',
      `[0:v]noise=alls=100:allf=u,format=gray,scale=${FG}:flags=bicubic,gblur=sigma=12[o1];[1:v]noise=alls=100:allf=u,format=gray,scale=${FG}:flags=bicubic,gblur=sigma=5[o2];` +
      `[o1][o2]blend=all_expr='A*0.72+B*0.28',normalize=blackpt=black:whitept=white:smoothing=0,format=gray,split=3[a][b][c];[b]hflip[b2];[a][b2][c]hstack=3`,
      '-frames:v', '1', '-update', '1', tile], OUT_DIR, 'Nebel');
    const ramp = N.lage === 'vorne' ? 'clip(Y/H*1.8-0.6,0,1)' : 'clip(Y/H*1.7-0.35,0,1)';   // oben kaum, gegen unten dichter (Nebel liegt am Boden und am Horizont)
    if (o.bg && DEPTH_FILE && N.lage === 'hinten')
      await run(ff, ['-y', '-hide_banner', '-loglevel', 'error', '-i', DEPTH_FILE, '-vf', `scale=${FG}:force_original_aspect_ratio=increase,crop=${FG},format=gray,geq=lum='(255-0.8*p(X,Y))*${ramp}'`, '-frames:v', '1', '-update', '1', wgt], OUT_DIR, 'Nebel');
    else
      await run(ff, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=white:s=${FGX}:d=0.04`, '-vf', `format=gray,geq=lum='255*${ramp}'`, '-frames:v', '1', '-update', '1', wgt], OUT_DIR, 'Nebel');
    fogIdx = files.length; files.push(tile, wgt);
  }
  const logoIdx = LOGO_WIN ? files.push(LOGO_PNG) - 1 : -1;   // eigenes Bild-Logo (Build 97)
  const win = (s, i) => (i > 0 ? `trim=start=${s.a.toFixed(3)}` : 'trim=start=0') + (i < segs.length - 1 ? `:end=${(s.b + BG_FD).toFixed(3)}` : '') + ',';
  const fadeIn = (s, i) => i > 0 ? `fade=t=in:st=${s.a.toFixed(3)}:d=${BG_FD}:alpha=1,` : '';
  const fadeOut = (s, i) => i < segs.length - 1 ? `fade=t=out:st=${s.b.toFixed(3)}:d=${BG_FD}:alpha=1,` : '';
  return {
    count: files.length,
    // Jedes Bild nur einmal lesen (Build 76): früher «-loop 1» = PNG in jedem Bild neu dekodiert (4K: rund 25 ms pro Bild und Ebene).
    // Jetzt eine Datei, im Filter wiederholt (src); Zeitstempel wie vorher N/fps, darum gleiche Bilder
    inputs: (fps, dur) => files.flatMap(f => ['-framerate', String(fps), '-i', f]),
    // pre: Filter vor dem Text (z. B. Zeitversatz für Prüfbilder, mit Komma am Ende), post: danach (mit Komma am Anfang)
    // Reihenfolge: Hintergrund → Atmosphäre hinten → Text → Vordergrund (Tiefenkarte) → Atmosphäre vorne
    graph: (pre, assName, post, fps, dur) => {
      const I = k => `[${k}:v]loop=loop=-1:size=1:start=0,setpts=N,trim=duration=${dur.toFixed(3)},`;
      const g = [o.bg ? `${I(segs[0].bgIn)}${pre}format=rgb24[b0]` : `color=c=black${o.alpha ? '@0.0' : ''}:s=${w}x${h}:r=${fps}:d=${dur.toFixed(3)},${pre}format=${o.alpha ? 'rgba' : 'rgb24'}[b0]`]; let cur = 'b0';
      // weitere Hintergründe: im Zeitfenster eingeblendet über den vorherigen
      segs.forEach((s, i) => { if (!i) return; g.push(`${I(s.bgIn)}${pre}format=rgba,${win(s, i)}${fadeIn(s, i)}null[bs${i}];[${cur}][bs${i}]overlay=eof_action=pass:format=rgb[bg${i}]`); cur = `bg${i}`; });
      if (N) {
        const S = `${(0.8 * N.staerke).toFixed(3)}*${spanExpr(atmoSpans(N.teile))}`;
        g.push(`${I(fogIdx)}${pre}format=gray,split[n1][n2];[n1]crop=${FG}:x='mod(t*16,${2 * FGW})':y=0[c1];[n2]crop=${FG}:x='mod(t*7+500,${2 * FGW})':y=0[c2];` +
          `[c1][c2]blend=all_mode=lighten[nz];${I(fogIdx + 1)}${pre}format=gray[wg];[nz][wg]blend=all_mode=multiply,geq=lum='clip((lum(X,Y)-40)*1.5,0,255)*${S}',format=gray[fa];` +
          `color=c=0x${N.farbe.slice(1)}:s=${FGX}:r=${fps}:d=${dur.toFixed(3)},${pre}format=rgb24[fc];[fc][fa]alphamerge,scale=${w}:${h}:flags=bicubic,format=rgba[fog]`);
        if (N.lage === 'hinten') { g.push(`[${cur}][fog]overlay=format=rgb[b1]`); cur = 'b1'; }
      }
      g.push(`[${cur}]${ATMO_ASS.hinten ? subF(ATMO_ASS.hinten) + SA + ',' : ''}${subF(assName)}${SA}${ATMO_ASS.mitte ? ',' + subF(ATMO_ASS.mitte) + SA : ''}[t]`); cur = 't';
      if (N && N.lage === 'mitte') { g.push(`[${cur}][fog]overlay=format=rgb[tm]`); cur = 'tm'; }
      if (logoIdx >= 0) { g.push(logoPng(I(logoIdx) + pre, cur, 'lo', w, h)); cur = 'lo'; }
      // Vordergründe: ein Abschnitt allein wie bisher; mehrere blenden im Zeitfenster ein und aus
      segs.forEach((s, i) => {
        if (s.fgIn < 0) return;
        const tw = segs.length > 1 ? `${win(s, i)}${fadeIn(s, i)}${fadeOut(s, i)}` : '';
        g.push(`${I(s.fgIn)}${pre}format=rgba,${tw}null[f${i}];[${cur}][f${i}]overlay=${segs.length > 1 ? 'eof_action=pass:' : ''}format=rgb[fg${i}]`); cur = `fg${i}`;
      });
      if (N && N.lage === 'vorne') { g.push(`[${cur}][fog]overlay=format=rgb[t3]`); cur = 't3'; }
      g.push(`[${cur}]${ATMO_ASS.vorne ? subF(ATMO_ASS.vorne) + SA : 'null'}${o.alpha ? '[pm];[pm]' + UNPM : ''}${post}`);
      return g.join(';');
    }
  };
}
// ---------- Schnitt (Housi 29.11.2026) ----------
// Drehbuch "schnitt": {"auto": true, "start": null, "ende": null, "ein": 0, "aus": 2}
// auto = Stille am Anfang und Ende abschneiden (ffmpeg silencedetect, unter -50 dB länger als 0,4 s), mit Reserve 0,25 s vorne
// und 0,8 s hinten (Ausklingen); start/ende in Sekunden überschreiben die Messung. ein/aus = Ein- und Ausblenden in Sekunden.
// Das Timing bleibt unverändert: Bild und Ton werden gleich verschoben.
function silenceRange(ff, file) {
  const r = spawnSync(ff, ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-50dB:d=0.4', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const e = r.stderr || '', starts = [...e.matchAll(/silence_start: ([\d.]+)/g)].map(m => Number(m[1])), ends = [...e.matchAll(/silence_end: ([\d.]+)/g)].map(m => Number(m[1]));
  let a = 0, b = DUR;
  if (starts.length && starts[0] < 0.05 && ends.length) a = ends[0];                       // Stille gleich am Anfang
  if (starts.length && (ends.length < starts.length || ends[ends.length - 1] >= DUR - 0.05)) b = starts[starts.length - 1];   // Stille bis zum Schluss
  return { a, b };
}
function cutRange(ff) {
  const c = FX.schnitt && typeof FX.schnitt === 'object' ? FX.schnitt : {};
  const num = v => v === null || v === undefined || String(v).trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  let t0 = 0, t1 = DUR, how = 'ganzer Song';
  if (c.auto) { const s = silenceRange(ff, wavPath); t0 = Math.max(0, s.a - 0.25); t1 = Math.min(DUR, s.b + 0.8); how = 'Stille abgeschnitten'; }
  if (num(c.start) !== null) { t0 = Math.max(0, Math.min(DUR - 1, num(c.start))); how = c.auto ? 'Start von Hand, Ende gemessen' : 'von Hand'; }
  if (num(c.ende) !== null) { t1 = Math.max(t0 + 1, Math.min(DUR, num(c.ende))); how = num(c.start) !== null || !c.auto ? 'von Hand' : 'Ende von Hand, Start gemessen'; }
  if (t1 - t0 < 1) { t0 = 0; t1 = DUR; how = 'ganzer Song (Schnitt ungültig)'; }
  const fade = v => { const n = num(v); return n === null ? 0 : Math.max(0, Math.min(10, Math.round(n * 100) / 100)); };
  return { t0, t1, ein: fade(c.ein), aus: fade(c.aus), how };
}
// Effektdateien der Atmosphäre (Glut, Asche) pro Lage; werden im Hauptteil geschrieben, wenn ein Hintergrund da ist
const ATMO_ASS = { hinten: null, mitte: null, vorne: null };

(async () => {
  const assName = `${song}_Textspur.ass`, assFile = path.join(OUT_DIR, assName);
  console.log(`Lyricster Renderer · ${song} · ${LINES.length} Zeilen · ${timing.bpm} bpm, erster Schlag ${BEAT.phase.toFixed(3)} s · Länge ${cs(DUR * 1000)}`);
  const mm = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
  LINES.filter(l => l.split).forEach(l => console.log(`  Doppelzeile ${l.i + 1} (${mm(l.start)}): «${l.rows[0]}» / «${l.rows[1]}», zweiter Teil ab ${mm(l.split.t)} ${l.split.marker ? '(Marker)' : '(geschätzt)'}`));
  if (opt('list')) {
    LINES.filter(l => !l.split).forEach(l => { const L = layout(l, 440); if (L.rows.length >= 2) console.log(`  Umbruch ${l.i + 1}: «${L.rows.join('» / «')}» (gleichzeitig)`); });
    return;
  }
  const st = buildAss(assFile);
  console.log(`Effektdatei: ${assName} (${st.events} Ereignisse, Text in ${st.used} von ${st.frames} Bildern)`);
  if (opt('ass')) return;
  const ff = findFfmpeg();
  const FORMAT = typeof opt('format') === 'string' ? opt('format') : 'final';
  // Inhalt (Build 98, Housi: drei Exportmöglichkeiten): --inhalt text (nur Text) | atmo (Text und Atmosphäre) | bild (Text,
  // Atmosphäre und Hintergrund); --ton an | aus. Ohne --inhalt wie bisher: «textspur» = nur Text ohne Ton, sonst mit Hintergrund (falls da)
  const INHALT = ['text', 'atmo', 'bild'].includes(opt('inhalt')) ? opt('inhalt') : FORMAT === 'textspur' ? 'text' : BG_FILE ? 'bild' : 'text';
  if (INHALT === 'bild' && !BG_FILE) throw new Error('Für «Text, Atmosphäre und Hintergrund» braucht es einen Hintergrund (unter Bilder)');
  const TON = opt('ton') === 'an' ? true : opt('ton') === 'aus' ? false : FORMAT !== 'textspur';
  // Mit Hintergrund (Phase E): Text direkt auf das Bild statt auf Schwarz
  const withBg = INHALT === 'bild', withAtmo = INHALT !== 'text';
  if (withBg) console.log('Hintergrund: ' + path.basename(BG_FILE) + (TIEFE && DEPTH_FILE ? ` · Tiefenkarte ${path.basename(DEPTH_FILE)}` : '') + (TIEFE ? ` (Tiefe ${TIEFE.von} bis ${TIEFE.bis})` : '') + (BG_TEILE.length ? ` · ${BG_TEILE.length} Songteil(e) mit eigenem Bild` : ''));
  if (withAtmo) for (const lage of LAGEN) {
    const name = `${song}_Atmo_${lage}.ass`, n = buildAtmoAss(lage, path.join(OUT_DIR, name));
    if (n) { ATMO_ASS[lage] = name; console.log(`Atmosphäre ${lage}: ${name} (${n} Teilchen-Stücke)`); }
  }
  if (withAtmo) { const on = Object.entries(ATMO).filter(([, v]) => v).map(([k, v]) => `${k} ${Math.round(v.staerke * 100)} % ${v.lage}`); if (on.length) console.log('Atmosphäre: ' + on.join(', ')); }
  // Schnitt (Housi 29.11.2026): Ausschnitt [t0, t1] des Songs, Ein- und Ausblenden. Gilt für Entwurf und Video, nicht für die Textspur (Magix)
  const CUT = cutRange(ff);
  if (CUT.t0 > 0.01 || CUT.t1 < DUR - 0.01 || CUT.ein || CUT.aus) console.log(`Schnitt: ${cs(CUT.t0 * 1000)} bis ${cs(CUT.t1 * 1000)} (${CUT.how})${CUT.ein ? ', einblenden ' + CUT.ein + ' s' : ''}${CUT.aus ? ', ausblenden ' + CUT.aus + ' s' : ''}`);
  // Abspann (Build 96): das Video läuft bis zum Ende des Abspanns; der Ton endet (mit Ausblenden) wie geschnitten, danach Stille
  const AT1 = CUT.t1;
  if (ABS && CUT.t1 < ABS.end) { CUT.t1 = ABS.end; console.log(`Abspann: Logo ${cs(ABS.logo.from * 1000)} bis ${cs(ABS.logo.to * 1000)}${ABS.title ? ", Titel davor" : ""}; Video bis ${cs(CUT.t1 * 1000)}, Ton bis ${cs(AT1 * 1000)}`); }
  else if (ABS) console.log(`Abspann: Logo ${cs(ABS.logo.from * 1000)} bis ${cs(ABS.logo.to * 1000)}${ABS.title ? ", Titel davor" : ""}`);
  const AD = AT1 - CUT.t0;
  const CD = CUT.t1 - CUT.t0, CPRE = CUT.t0 > 0.001 ? `setpts=PTS+${CUT.t0.toFixed(3)}/TB,` : '';
  const vFades = d => `${CUT.ein ? `,fade=t=in:st=0:d=${CUT.ein}` : ''}${CUT.aus ? `,fade=t=out:st=${Math.max(0, d - CUT.aus).toFixed(3)}:d=${CUT.aus}` : ''}`;
  const aFades = d => [CUT.ein ? `afade=t=in:st=0:d=${CUT.ein}` : '', CUT.aus ? `afade=t=out:st=${Math.max(0, d - CUT.aus).toFixed(3)}:d=${CUT.aus}` : ''].filter(Boolean).join(',');
  const AIN = () => [...(CUT.t0 > 0.001 ? ['-ss', CUT.t0.toFixed(3)] : []), '-t', AD.toFixed(3), '-i', path.relative(OUT_DIR, wavPath)];
  const AF = () => { const a = [aFades(AD), AD < CD - 0.01 ? 'apad' : ''].filter(Boolean).join(','); return a ? ['-af', a] : []; };
  const frames = opt('frames');
  if (frames) {
    const dir = path.join(OUT_DIR, 'Pruefbilder'); fs.mkdirSync(dir, { recursive: true });
    const L = withAtmo ? await layers(ff, W, H, { bg: withBg, alpha: false }) : plainLayers(W, H, false);
    for (const s of String(frames).split(',').map(Number)) {
      const f = Math.round(s * FPS), T = (f / FPS).toFixed(4), name = `bild_${s.toFixed(2).padStart(7, '0')}.png`;
      const out = path.relative(OUT_DIR, path.join(dir, name));
      if (L) await run(ff, ['-y', '-hide_banner', '-loglevel', 'error', ...L.inputs(FPS, 0.05), '-filter_complex', L.graph(`setpts=PTS+${T}/TB,`, assName, ',scale=' + (HOCH ? '720:1280' : '1280:720'), FPS, 0.05), '-frames:v', '1', '-update', '1', out], OUT_DIR, name);
      else await run(ff, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=black:s=${W}x${H}:r=${FPS}:d=0.05,format=rgb24`, '-vf', `setpts=PTS+${T}/TB,${subF(assName)},scale=${HOCH ? '720:1280' : '1280:720'}`, '-frames:v', '1', '-update', '1', out], OUT_DIR, name);
    }
    console.log('Prüfbilder in ' + dir); return;
  }
  // Build-Nummer im Namen: alte Fassungen bleiben unberührt (auch wenn sie gerade in Magix offen sind).
  // Gibt es die Datei schon, kommt -2, -3 … dazu: es wird nie etwas überschrieben
  const BUILD = typeof opt('build') === 'string' ? opt('build').replace(/[^A-Za-z0-9-]/g, '') : 'B22';
  // Ausgabe wählbar (Build 97, Housi: ein Knopf «Rendern», Format und Auflösung im Fenster):
  //   --format video (mit Hintergrund, sonst auf Schwarz; mit Ton und Schnitt) | textspur (nur Text, ganzer Song, ohne Ton, für Schnittprogramme)
  //            | entwurf (= video, 720p30, schnell; wie früher)
  //   --res 2160 | 1440 | 1080 | 720     --fps 24 | 25 | 30 | 50 | 60     --qualitaet hoch | schnell
  //   --codec h264 (MP4) | h265 (MP4, HEVC) | prores (MOV, ProRes 422) | vp9 (WebM) | prores4444 (MOV mit Transparenz, nur Textspur)
  const RES = { 2160: [3840, 2160, '4K'], 1440: [2560, 1440, '1440p'], 1080: [1920, 1080, '1080p'], 720: [1280, 720, '720p'] };
  const DRAFT = FORMAT === 'entwurf', TRACK = INHALT === 'text';   // TRACK: reine Textspur (sauberes Schwarz, libx264)
  const [RW, RH, RL] = RES[String(opt('res') || (DRAFT ? 720 : 2160))] || RES[2160];
  const OW = HOCH ? RH : RW, OH = HOCH ? RW : RH;   // Hochformat: 2160x3840, 1440x2560, 1080x1920, 720x1280
  const OFPS = [24, 25, 30, 50, 60].includes(Number(opt('fps'))) ? Number(opt('fps')) : DRAFT ? 30 : 60;
  let CODEC = ['h264', 'h265', 'prores', 'vp9', 'prores4444'].includes(opt('codec')) ? opt('codec') : 'h264';
  if (CODEC === 'prores4444' && withBg) CODEC = 'prores';   // transparent nur ohne Hintergrund
  const HQ = !DRAFT && opt('qualitaet') !== 'schnell';
  const ALPHA = CODEC === 'prores4444';
  const EXT = CODEC === 'vp9' ? '.webm' : CODEC.startsWith('prores') ? '.mov' : '.mp4';
  const CODEC_NAME = { h264: 'H.264', h265: 'H.265', prores: 'ProRes 422', vp9: 'VP9', prores4444: 'ProRes 4444 mit Transparenz' }[CODEC];
  // Kodieren mit der Grafikkarte (Build 76): NVIDIA NVENC, sonst AMD AMF, sonst Intel QSV, sonst Prozessor. Jede Karte wird mit
  // einem winzigen Test-Kodieren geprüft; LYR_GPU=0 (oder --gpu aus) erzwingt den Prozessor. Gilt für H.264 und H.265
  const gpuFor = encs => {
    if (process.env.LYR_GPU === '0' || opt('gpu') === 'aus') return null;
    for (const enc of encs) {
      const r = spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=1280x720:r=30:d=0.2', '-pix_fmt', 'yuv420p', '-c:v', enc, '-f', 'null', '-'], { encoding: 'utf8', timeout: 20000 });
      if (!r.error && r.status === 0) return enc;
    }
    return null;
  };
  // Die Textspur in H.264 bleibt bei libx264 (bitgenau wie bisher, sauberes Schwarz für Chroma Key)
  const GPU = CODEC === 'h264' && !TRACK ? gpuFor(['h264_nvenc', 'h264_amf', 'h264_qsv']) : CODEC === 'h265' ? gpuFor(['hevc_nvenc', 'hevc_amf', 'hevc_qsv']) : null;
  // q = Qualitätsstufe wie CRF bei libx264 (kleiner = besser). NVENC: cq = q + 4 ergibt dieselbe Qualität wie libx264 mit crf q
  // (gemessen an Scheissegal 4K60: x264 crf 17 SSIM 0.9958, NVENC cq 21 SSIM 0.9956; die Datei wird etwa doppelt so gross)
  const q = TRACK ? 16 : HQ ? 17 : 22, preset = HQ || TRACK ? 'medium' : 'veryfast';
  const ENC = CODEC === 'h264'
    ? (GPU === 'h264_nvenc' ? ['-c:v', 'h264_nvenc', '-preset', 'p6', '-tune', 'hq', '-rc', 'vbr', '-cq', String(q + 4), '-b:v', '0', '-spatial-aq', '1', '-profile:v', 'high']
      : GPU === 'h264_amf' ? ['-c:v', 'h264_amf', '-quality', 'quality', '-rc', 'cqp', '-qp_i', String(q), '-qp_p', String(q + 2), '-qp_b', String(q + 4)]
      : GPU === 'h264_qsv' ? ['-c:v', 'h264_qsv', '-preset', 'slow', '-global_quality', String(q)]
      : ['-c:v', 'libx264', '-preset', preset, '-crf', String(q)])
    : CODEC === 'h265'
    ? (GPU === 'hevc_nvenc' ? ['-c:v', 'hevc_nvenc', '-preset', 'p6', '-tune', 'hq', '-rc', 'vbr', '-cq', String(q + 6), '-b:v', '0', '-spatial-aq', '1', '-tag:v', 'hvc1']
      : GPU === 'hevc_amf' ? ['-c:v', 'hevc_amf', '-quality', 'quality', '-rc', 'cqp', '-qp_i', String(q + 2), '-qp_p', String(q + 4), '-tag:v', 'hvc1']
      : GPU === 'hevc_qsv' ? ['-c:v', 'hevc_qsv', '-preset', 'slow', '-global_quality', String(q + 2), '-tag:v', 'hvc1']
      : ['-c:v', 'libx265', '-preset', HQ ? 'medium' : 'fast', '-crf', String(q + 4), '-tag:v', 'hvc1', '-x265-params', 'log-level=error'])
    : CODEC === 'prores' ? ['-c:v', 'prores_ks', '-profile:v', HQ ? '3' : '2', '-vendor', 'apl0']
    : CODEC === 'prores4444' ? ['-c:v', 'prores_ks', '-profile:v', '4', '-alpha_bits', '16', '-vendor', 'apl0']
    : ['-c:v', 'libvpx-vp9', '-crf', HQ ? '24' : '34', '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', HQ ? '2' : '5'];
  const GOP = ['h264', 'h265'].includes(CODEC) ? ['-g', String(OFPS * 2)] : CODEC === 'vp9' ? ['-g', String(OFPS * 4)] : [];
  const PIXF = `scale=out_color_matrix=bt709:out_range=tv,format=${ALPHA ? 'yuva444p10le' : CODEC === 'prores' ? 'yuv422p10le' : 'yuv420p'}`;
  const AUD = EXT === '.webm' ? ['-c:a', 'libopus', '-b:a', HQ ? '256k' : '160k'] : ['-c:a', 'aac', '-b:a', HQ ? '320k' : '160k'];
  const FAST = EXT === '.webm' ? [] : ['-movflags', '+faststart'];
  console.log(`Ausgabe: ${{ text: 'nur Text', atmo: 'Text und Atmosphäre', bild: 'Text, Atmosphäre und Hintergrund' }[INHALT]}${ALPHA ? ' (durchsichtig)' : withBg ? '' : ' auf Schwarz'}, ${TON ? 'mit Ton' : 'ohne Ton'}, ${OW}x${OH}${HOCH ? ' (9:16 hoch)' : ''}, ${OFPS} Bilder/s, ${CODEC_NAME}${HQ ? '' : ', schnell'}` +
    (['h264', 'h265'].includes(CODEC) ? ' · Kodieren: ' + (GPU ? 'Grafikkarte (' + GPU + ')' : 'Prozessor') : ''));
  // In Stücken gleichzeitig rendern (Build 76): libass zeichnet den Text mit Glow pro Bild auf einem einzigen Kern; das ist der
  // grösste Teil der Renderzeit. Darum wird das Video in K gleich lange Stücke geteilt, die gleichzeitig laufen (jedes mit
  // seinem Zeitversatz, darum gleiche Bilder wie in einem Stück), danach ohne neues Kodieren aneinandergehängt und der Ton dazu.
  // K: halb so viele wie logische Prozessoren, höchstens 4, höchstens 1 pro 3 GB Arbeitsspeicher; LYR_PAR setzt K fest
  const os = require('os');
  const PAR = Math.max(1, Number(process.env.LYR_PAR) || Math.min(4, Math.floor(os.cpus().length / 2), Math.floor(os.totalmem() / 3e9)));
  // R = Ausschnitt: { t0 Start im Song, d Länge, audio mit Ton, fades Ein- und Ausblenden des Schnitts }
  async function videoInParts(L, out, label, R) {
    const fps = OFPS, nF = Math.round(R.d * fps);
    let K = Math.max(1, Math.min(PAR, Math.floor(nF / (fps * 4))));   // Stücke mindestens 4 s
    // Ein- und Ausblenden dürfen nicht über eine Stückgrenze gehen
    while (K > 1 && R.fades && (CUT.ein > R.d / K - 0.1 || CUT.aus > R.d / K - 0.1)) K--;
    const bounds = [...Array(K + 1).keys()].map(i => Math.round(i * nF / K));
    const parts = bounds.slice(0, -1).map((_, i) => out.replace(/(\.\w+)$/, `.teil${i + 1}$1`));
    const clean = () => { for (const p of [...parts, out + '.liste.txt']) try { fs.rmSync(path.join(OUT_DIR, p), { force: true }); } catch (_) {} };
    if (process.env.LYR_PROGRESS) console.log('@@parts ' + JSON.stringify(parts));
    if (K > 1) console.log(`${label}: ${K} Stücke gleichzeitig`);
    const jobs = parts.map((p, i) => {
      const f0 = bounds[i], n = bounds[i + 1] - f0, s = f0 / fps, dur = n / fps;
      const fades = !R.fades ? '' : `${CUT.ein && i === 0 ? `,fade=t=in:st=0:d=${CUT.ein}` : ''}${CUT.aus && i === K - 1 ? `,fade=t=out:st=${Math.max(0, R.d - CUT.aus - s).toFixed(3)}:d=${CUT.aus}` : ''}`;
      return ['-y', '-hide_banner', ...L.inputs(fps, dur), '-filter_complex', L.graph(`setpts=PTS+${(R.t0 + s).toFixed(6)}/TB,`, assName, ',setpts=PTS-STARTPTS' + fades + ',' + PIXF + '[v]', fps, dur + 1 / fps),
        '-map', '[v]', ...ENC, ...GOP, ...COLOR, '-frames:v', String(n), '-an', '-map_chapters', '-1', p];
    });
    try {
      await runPar(ff, jobs, OUT_DIR, label, R.d);
      fs.writeFileSync(path.join(OUT_DIR, out + '.liste.txt'), parts.map(p => `file '${p.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
      const meta = KI && withBg ? ['-metadata', 'comment=' + KI, '-metadata', 'description=' + KI] : [];
      if (R.audio) await run(ff, ['-n', '-hide_banner', '-f', 'concat', '-safe', '0', '-i', out + '.liste.txt', ...AIN(), '-map', '0:v', '-map', '1:a', ...AF(),
        '-c:v', 'copy', ...AUD, '-t', R.d.toFixed(3), '-map_chapters', '-1', ...meta, ...FAST, out], OUT_DIR, 'Ton', R.d);
      else await run(ff, ['-n', '-hide_banner', '-f', 'concat', '-safe', '0', '-i', out + '.liste.txt', '-map', '0:v', '-c:v', 'copy', '-t', R.d.toFixed(3), '-map_chapters', '-1', ...meta, ...FAST, out], OUT_DIR, 'Zusammensetzen', R.d);
    } finally { clean(); }
  }
  // Name: Art, Auflösung und Bildrate, Format (ausser H.264), Build; nie überschreiben
  const kindName = INHALT === 'text' ? 'Textspur' : INHALT === 'atmo' ? 'Textspur-Atmo' : HQ ? 'Video' : 'Entwurf';
  const tonTag = withBg ? (TON ? '' : '_ohneTon') : (TON ? '_mitTon' : '');
  const codecTag = { h264: '', h265: '_H265', prores: '_ProRes', vp9: '_VP9', prores4444: '_ProRes4444' }[CODEC];
  const base = `${song}_${kindName}_${RL}${OFPS}${HOCH ? '_9x16' : ''}${codecTag}${tonTag}_${BUILD}`;
  let sx = '';
  for (let i = 2; fs.existsSync(path.join(OUT_DIR, `${base}${sx}${EXT}`)); i++) sx = '-' + i;
  const master = `${base}${sx}${EXT}`;
  if (process.env.LYR_PROGRESS) console.log('@@files ' + JSON.stringify({ master, fps: OFPS, video: !TRACK || ALPHA || CODEC !== 'h264', width: OW, height: OH }));
  const L = withAtmo ? await layers(ff, OW, OH, { bg: withBg, alpha: ALPHA }) : plainLayers(OW, OH, ALPHA);
  // Ohne Ton: ganzer Song ohne Schnitt (passt im Schnittprogramm genau auf die Musik); mit Ton: Schnitt, Ein- und Ausblenden
  await videoInParts(L, master, TRACK ? 'Textspur' : 'Video', TON ? { t0: CUT.t0, d: CD, audio: true, fades: true } : { t0: 0, d: TLEND, audio: false, fades: false });
  console.log(`Fertig:\n  ${path.join(OUT_DIR, master)}`);
})().catch(e => { console.error(e.message); process.exit(1); });
