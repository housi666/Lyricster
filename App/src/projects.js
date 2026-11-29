// Lyricster · v0.2.4.0 · Build 39 · 2026-11-29
// Projekte pro Song (Phase B, Konzept.md 2.2 und 2.3). Housi wählt für jeden Song einen eigenen Ordner, egal wo
// (Entscheid 2026-11-29, F10): Lyricster merkt sich nur die Liste der Ordner und findet Audio, Bilder, Videos und
// Textdateien auch in Unterordnern. Renders kommen später in den Unterordner Render.
// Grundsatz: Lyricster schreibt nur <Song>_Projekt.json und kopiert importierte Dateien hinein. Alles andere wird nur
// gelesen. Nichts wird verschoben oder gelöscht; «Aus Liste entfernen» vergisst nur den Ordner.
'use strict';
const fs = require('fs'), fsp = fs.promises, path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');

const EXT = {
  audio: ['.wav', '.mp3', '.flac', '.aif', '.aiff', '.ogg', '.m4a'],
  image: ['.png', '.jpg', '.jpeg', '.webp'],
  video: ['.mp4', '.mov', '.mkv', '.webm'],
  text: ['.txt']
};
const kindOf = f => Object.keys(EXT).find(k => EXT[k].includes(path.extname(f).toLowerCase())) || null;
const MEDIA = 'Medien';
const SKIP_DIRS = new Set(['sicherung', 'gespeichert', 'render', 'pruefbilder', 'node_modules', '.git']);
const MAX_DEPTH = 3, MAX_FILES = 4000;

let FFMPEG = null, REG = null;   // REG: { get: () => [{ id, dir }], save: list => void }
function setup(opts) { FFMPEG = opts.ffmpeg; REG = opts.registry; }

const norm = d => path.resolve(String(d || ''));
const idFor = d => crypto.createHash('sha1').update(norm(d).toLowerCase()).digest('hex').slice(0, 12);
function entries() { return (REG && REG.get()) || []; }
function dirOf(id) { const e = entries().find(x => x.id === id); return e ? e.dir : null; }
function need(id) {
  const d = dirOf(id);
  if (!d) throw new Error('Projekt nicht in der Liste');
  if (!fs.existsSync(d)) throw new Error('Ordner nicht gefunden: ' + d);
  return d;
}
const nameOf = d => path.basename(d);
// Pfad im Song sicher auflösen (kein Ausbrechen aus dem Songordner)
function inside(dir, rel) { const p = path.resolve(dir, rel); return p.startsWith(dir + path.sep) ? p : null; }

// ---------- Lesen ----------
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } }
function parseText(file) {
  let raw; try { raw = fs.readFileSync(file, 'utf8'); } catch (_) { return null; }
  let audio = null, bpm = null, lines = 0, sections = 0;
  for (const r of raw.split(/\r?\n/)) {
    const l = r.trim();
    if (!l || l.startsWith('//')) continue;
    if (l.startsWith('@audio ')) { audio = l.slice(7).trim(); continue; }
    if (l.startsWith('@bpm ')) { bpm = Number(l.slice(5)) || null; continue; }
    if (l.startsWith('#')) { sections++; continue; }
    lines++;
  }
  return { audio, bpm, lines, sections };
}
// Dateien im Songordner und in Unterordnern (bis 3 Ebenen, ohne Sicherung, Gespeichert, Render)
function scan(dir) {
  const out = []; const stack = [[dir, '', 0]];
  while (stack.length && out.length < MAX_FILES) {
    const [abs, rel, depth] = stack.pop();
    let ents = []; try { ents = fs.readdirSync(abs, { withFileTypes: true }); } catch (_) { continue; }
    for (const e of ents) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { if (depth < MAX_DEPTH && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name.toLowerCase())) stack.push([path.join(abs, e.name), r, depth + 1]); }
      else if (e.isFile()) out.push(r);
    }
  }
  return out.sort((a, b) => (a.split('/').length - b.split('/').length) || a.localeCompare(b, 'de'));
}
function newest(dir, re) {
  let best = null, ents = [];
  try { ents = fs.readdirSync(dir); } catch (_) { return null; }
  for (const f of ents) if (re.test(f)) { const st = fs.statSync(path.join(dir, f)); if (!best || st.mtimeMs > best.t) best = { file: f, t: st.mtimeMs }; }
  return best;
}

// Render/: fertige Videos (neueste zuerst) und Prüfbilder
function listRender(dir) {
  const rd = path.join(dir, 'Render'), pd = path.join(rd, 'Pruefbilder');
  const info = (d, f) => { const st = fs.statSync(path.join(d, f)); return { file: f, size: st.size, time: st.mtimeMs }; };
  let videos = [], checks = [];
  try { videos = fs.readdirSync(rd).filter(f => /\.mp4$/i.test(f)).map(f => info(rd, f)).sort((a, b) => b.time - a.time).map(x => ({ ...x, file: 'Render/' + x.file })); } catch (_) {}
  try { checks = fs.readdirSync(pd).filter(f => /\.png$/i.test(f)).sort().map(f => 'Render/Pruefbilder/' + f); } catch (_) {}
  return { videos, checks };
}

function status(id) {
  const dir = dirOf(id);
  if (!dir) return null;
  const name = nameOf(dir);
  if (!fs.existsSync(dir)) return { id, dir, name, missing: true };
  const files = scan(dir);
  const of = k => files.filter(f => kindOf(f) === k);
  const audios = of('audio'), images = of('image'), videos = of('video');
  const lineFile = name + '.txt';
  const text = parseText(path.join(dir, lineFile));
  const timing = readJson(path.join(dir, name + '_Timing.json'));
  const project = readJson(path.join(dir, name + '_Projekt.json'));
  const pa = project && project.audio && project.audio.file && audios.includes(project.audio.file) ? project.audio : null;
  // @audio aus der Zeilendatei: genauer Pfad, sonst gleicher Dateiname in einem Unterordner
  const fromText = text && text.audio ? (audios.includes(text.audio) ? text.audio : audios.find(f => path.basename(f).toLowerCase() === text.audio.toLowerCase())) : null;
  const audioFile = pa ? pa.file : fromText || audios[0] || null;
  const tl = timing && Array.isArray(timing.lines) ? timing.lines : [];
  const track = newest(path.join(dir, 'Render'), /_Textspur_.*\.mp4$/i);
  const video = newest(path.join(dir, 'Render'), /_Video_.*\.mp4$/i);
  return {
    id, dir, name, hasProject: !!project,
    text: text ? { file: lineFile, lines: text.lines, sections: text.sections, bpm: text.bpm } : null,
    texts: of('text').filter(f => f !== lineFile),
    timing: tl.length ? { done: tl.filter(l => l.start != null && l.end != null).length, total: tl.length } : null,
    audio: audioFile ? { file: audioFile, ...(pa && pa.file === audioFile ? pa : {}) } : null,
    audios, images, videos,
    background: project && project.background && images.includes(project.background) ? project.background : null,
    depthMap: project && project.depthMap && images.includes(project.depthMap) ? project.depthMap : null,
    track: track && track.file, video: video && video.file, ...(r => ({ renders: r.videos, checks: r.checks }))(listRender(dir)),
    truncated: files.length >= MAX_FILES
  };
}

function list() { return entries().map(e => status(e.id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'de')); }

// ---------- Liste der Projektordner ----------
function add(dir) {
  const d = norm(dir);
  let st; try { st = fs.statSync(d); } catch (_) { throw new Error('Ordner nicht gefunden'); }
  if (!st.isDirectory()) throw new Error('Bitte einen Ordner wählen, keine Datei');
  if (path.parse(d).root === d) throw new Error('Bitte einen Ordner wählen, nicht ein ganzes Laufwerk');
  const id = idFor(d), cur = entries();
  if (!cur.some(e => e.id === id)) REG.save([...cur, { id, dir: d }]);
  return status(id);
}
function remove(id) { REG.save(entries().filter(e => e.id !== id)); return true; }
function relink(id, dir) {
  const d = norm(dir);
  if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) throw new Error('Ordner nicht gefunden');
  const nid = idFor(d);
  REG.save(entries().filter(e => e.id !== nid).map(e => e.id === id ? { id: nid, dir: d } : e));
  return status(nid);
}
// Einmalig: bisherige Songordner (Desktop\Claude\Lyricster\Songs\*) in die Liste übernehmen
function migrate(oldRoot) {
  if (!oldRoot || !fs.existsSync(oldRoot)) return 0;
  let n = 0;
  for (const d of fs.readdirSync(oldRoot, { withFileTypes: true })) {
    if (d.isDirectory() && !d.name.startsWith('_') && !d.name.startsWith('.')) { add(path.join(oldRoot, d.name)); n++; }
  }
  return n;
}

// ---------- Projektdatei (nur diese Datei schreibt Lyricster) ----------
function writeProject(id, patch, APP) {
  const dir = need(id), name = nameOf(dir), f = path.join(dir, name + '_Projekt.json');
  const cur = readJson(f) || { format: 1, song: name, created: new Date().toISOString() };
  const next = { ...cur, ...patch, song: name, updated: new Date().toISOString(), app: `${APP.name} v${APP.version} · Build ${APP.build}` };
  const tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
  fs.renameSync(tmp, f);
  return next;
}
function readProject(id) { const d = dirOf(id); return d ? readJson(path.join(d, nameOf(d) + '_Projekt.json')) || {} : {}; }
// Beim ersten Öffnen: Projektdatei anlegen, bestehende Dateien bleiben, wie sie sind
function open(id, APP) {
  need(id);
  const st = status(id);
  if (!st.hasProject) writeProject(id, { audio: st.audio ? { file: st.audio.file } : null }, APP);
  return status(id);
}
function setRole(id, role, rel, APP) {
  const st = status(id); if (!st || st.missing) throw new Error('Projekt nicht gefunden');
  if (role === 'background' || role === 'depthMap') {
    if (rel && !st.images.includes(rel)) throw new Error('Bild nicht im Projekt');
    writeProject(id, { [role]: rel || null }, APP);
  } else if (role === 'audio') {
    if (!st.audios.includes(rel)) throw new Error('Audio nicht im Projekt');
    writeProject(id, { audio: { file: rel } }, APP);
  }
  return status(id);
}

// ---------- Import: kopieren, nie überschreiben ----------
async function sameFile(a, b) { try { const [x, y] = await Promise.all([fsp.stat(a), fsp.stat(b)]); return x.size === y.size; } catch (_) { return false; } }
async function importFiles(id, sources, APP, progress) {
  const dir = need(id);
  const out = [];
  for (const src of sources) {
    const kind = kindOf(src), base = path.basename(src);
    if (!kind) { out.push({ file: base, ok: false, msg: 'Dateityp wird nicht unterstützt' }); continue; }
    if (path.resolve(src).startsWith(dir + path.sep)) { out.push({ file: path.relative(dir, src).split(path.sep).join('/'), ok: true, kind, msg: 'liegt schon im Projekt' }); continue; }
    // Audio und Text in den Songordner, Bilder und Videos nach Medien/
    const targetDir = kind === 'audio' || kind === 'text' ? dir : path.join(dir, MEDIA);
    await fsp.mkdir(targetDir, { recursive: true });
    let target = path.join(targetDir, base);
    if (fs.existsSync(target)) {
      if (await sameFile(src, target)) { out.push({ file: path.relative(dir, target).split(path.sep).join('/'), ok: true, kind, msg: 'schon vorhanden' }); continue; }
      const ext = path.extname(base), stem = path.basename(base, ext);
      for (let i = 2; fs.existsSync(target); i++) target = path.join(targetDir, `${stem} (${i})${ext}`);
    }
    progress && progress({ file: base });
    try { await fsp.copyFile(src, target, fs.constants.COPYFILE_EXCL); }
    catch (e) { out.push({ file: base, ok: false, msg: e.code === 'ENOENT' ? 'Datei nicht gefunden' : 'Kopieren ging nicht (' + (e.code || e.message) + ')' }); continue; }
    out.push({ file: path.relative(dir, target).split(path.sep).join('/'), ok: true, kind, msg: 'kopiert' });
  }
  // Erstes Audio wird Haupt-Audio, wenn noch keins gesetzt ist; Bild mit «depth»/«tiefe» im Namen wird Tiefenkarte
  const st = status(id), proj = readProject(id), patch = {};
  const newAudio = out.find(r => r.ok && r.kind === 'audio');
  if (newAudio && !(proj.audio && proj.audio.file)) patch.audio = { file: newAudio.file };
  for (const r of out.filter(r => r.ok && r.kind === 'image')) {
    if (/depth|tiefe/i.test(r.file)) { if (!proj.depthMap) patch.depthMap = r.file; }
    else if (!proj.background && !patch.background) patch.background = r.file;
  }
  if (Object.keys(patch).length || !st.hasProject) writeProject(id, patch, APP);
  return { results: out, status: status(id) };
}

// ---------- Audio messen: Länge, Tempo, erster Schlag (ffmpeg dekodiert, Verfahren wie Tools/render.js) ----------
function decode(file, sr) {
  return new Promise((res, rej) => {
    const c = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 's16le', '-'], { windowsHide: true });
    const parts = []; let err = '';
    c.stdout.on('data', d => parts.push(d)); c.stderr.on('data', d => { err += d; });
    c.on('error', rej);
    c.on('close', code => code === 0 ? res(Buffer.concat(parts)) : rej(new Error('ffmpeg: ' + (err.trim().split('\n').pop() || code))));
  });
}
function analyseBuffer(b, sr) {
  const N = Math.floor(b.length / 2), hop = Math.round(sr / 100), Hn = Math.floor(N / hop);
  const a = 1 - Math.exp(-2 * Math.PI * 120 / sr); let l1 = 0, l2 = 0;
  const low = new Float32Array(Hn);
  for (let h = 0; h < Hn; h++) {
    let e = 0;
    for (let k = 0; k < hop; k++) { const s = b.readInt16LE((h * hop + k) * 2) / 32768; l1 += a * (s - l1); l2 += a * (l1 - l2); e += l2 * l2; }
    low[h] = Math.log(1e-6 + Math.sqrt(e / hop));
  }
  const on = new Float32Array(Hn); for (let h = 1; h < Hn; h++) on[h] = Math.max(0, low[h] - low[h - 1]);
  // Tempo: Autokorrelation der Bass-Einsätze mit halbem und doppeltem Abstand, 70 bis 200 bpm
  const ac = bpm => { const lag = 6000 / bpm, l0 = Math.floor(lag), f = lag - l0; let s = 0; for (let h = 0; h + l0 + 1 < Hn; h++) s += on[h] * (on[h + l0] * (1 - f) + on[h + l0 + 1] * f); return s; };
  const score = [];
  for (let bpm = 70; bpm <= 200; bpm += 0.5) score.push({ bpm, s: ac(bpm) + 0.5 * ac(bpm * 2) + 0.5 * ac(bpm / 2) });
  const peaks = score.filter((x, i) => i > 0 && i < score.length - 1 && x.s >= score[i - 1].s && x.s >= score[i + 1].s).sort((x, y) => y.s - x.s);
  const cands = [];
  for (const p of peaks) { const r = Math.round(p.bpm); if (cands.length < 4 && cands.every(c => Math.abs(c.bpm - r) > 3)) cands.push({ bpm: r, s: p.s }); }
  // Halbes Tempo ist der häufigste Fehler (Double-Bass, Halftime): stark genug und schnell (110 bis 200) gewinnt
  const topS = cands.length ? cands[0].s : 1;
  const fast = cands.filter(c => c.bpm >= 110 && c.s >= 0.6 * topS).sort((x, y) => y.bpm - x.bpm)[0];
  const bpm = (fast || cands[0] || { bpm: 120 }).bpm;
  // erster Schlag (Phase) wie im Renderer
  const bp = 60 / bpm; let best = -1, phase = 0;
  for (let ph = 0; ph < bp; ph += 0.0025) {
    let s = 0; for (let t = ph; t * 100 < Hn - 2; t += bp) { const h = Math.round(t * 100); s += (on[h - 1] || 0) + on[h] + (on[h + 1] || 0); }
    if (s > best) { best = s; phase = ph; }
  }
  return { duration: Math.round(N / sr * 1000) / 1000, bpmMeasured: bpm, bpmCandidates: cands.map(c => c.bpm), firstBeat: Math.round(phase * 1000) / 1000 };
}
async function analyse(id, APP) {
  const st = status(id); if (!st || st.missing || !st.audio) throw new Error('Kein Audio im Projekt');
  const file = inside(st.dir, st.audio.file); if (!file) throw new Error('Audio nicht gefunden');
  const sr = 22050;
  const r = analyseBuffer(await decode(file, sr), sr);
  const stat = fs.statSync(file);
  // Tempo: @bpm aus dem Text gilt (Housi/TapTool), sonst die Messung; Housi kann es in der App umstellen
  const textBpm = st.text && st.text.bpm;
  writeProject(id, { audio: { file: st.audio.file, ...r, bpm: textBpm || r.bpmMeasured, bpmSource: textBpm ? 'text' : 'messung', size: stat.size, measured: new Date().toISOString() } }, APP);
  return status(id);
}
function setBpm(id, bpm, APP) {
  const st = status(id), v = Math.round(Number(bpm));
  if (!st || st.missing || !st.audio || !(v >= 40 && v <= 300)) throw new Error('Tempo ungültig');
  const proj = readProject(id);
  writeProject(id, { audio: { ...(proj.audio || { file: st.audio.file }), bpm: v, bpmSource: 'housi' } }, APP);
  return status(id);
}

// Medien-Datei sicher auflösen (für Vorschaubilder)
function mediaPath(id, rel) { const d = dirOf(id); return d && inside(d, rel); }

module.exports = { setup, list, status, add, remove, relink, migrate, open, setRole, setBpm, importFiles, analyse, mediaPath, dirOf, EXT, kindOf };
