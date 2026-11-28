// Lyricster · v0.2.2.0 · Build 35 · 2026-11-29
// Projekte pro Song (Phase B, Konzept.md 2.2 und 2.3): Liste mit Stand, neues Projekt, Projektdatei, Import, Audio-Messung.
// Grundsatz: Lyricster schreibt nur <Song>_Projekt.json und kopiert importierte Dateien hinein. Text (<Song>.txt),
// Timing (<Song>_Timing.json), Audio und Renders werden nur gelesen, nie geändert.
'use strict';
const fs = require('fs'), fsp = fs.promises, path = require('path'), { spawn } = require('child_process');

const EXT = {
  audio: ['.wav', '.mp3', '.flac'],
  image: ['.png', '.jpg', '.jpeg', '.webp'],
  video: ['.mp4', '.mov', '.mkv', '.webm']
};
const kindOf = f => Object.keys(EXT).find(k => EXT[k].includes(path.extname(f).toLowerCase())) || null;
const MEDIA = 'Medien';

let ROOT = null, FFMPEG = null;
function setup(root, ffmpeg) { ROOT = root; FFMPEG = ffmpeg; }
function root() { return ROOT; }

// Songname -> Ordner, nur innerhalb des Projektordners
function cleanName(n) { return String(n || '').normalize('NFC').replace(/[^\p{L}\p{N} _'-]/gu, '').replace(/\s+/g, ' ').trim(); }
function dirOf(name) {
  const c = cleanName(name);
  if (!c || c.startsWith('_') || c !== String(name).normalize('NFC')) return null;
  const d = path.join(ROOT, c);
  return path.dirname(d) === ROOT ? d : null;
}
// Pfad im Song sicher auflösen (kein Ausbrechen aus dem Songordner)
function inside(dir, rel) {
  const p = path.resolve(dir, rel);
  return p.startsWith(dir + path.sep) ? p : null;
}

// ---------- Lesen ----------
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } }
function parseText(file) {
  let raw; try { raw = fs.readFileSync(file, 'utf8'); } catch (_) { return null; }
  let audio = null, bpm = null, lines = 0; const sections = [];
  for (const r of raw.split(/\r?\n/)) {
    const l = r.trim();
    if (!l || l.startsWith('//')) continue;
    if (l.startsWith('@audio ')) { audio = l.slice(7).trim(); continue; }
    if (l.startsWith('@bpm ')) { bpm = Number(l.slice(5)) || null; continue; }
    if (l.startsWith('#')) { sections.push(l.slice(1).trim()); continue; }
    lines++;
  }
  return { audio, bpm, lines, sections: sections.length };
}
function listFiles(dir) { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name); } catch (_) { return []; } }
function newest(dir, re) {
  let best = null;
  for (const f of listFiles(dir)) if (re.test(f)) { const st = fs.statSync(path.join(dir, f)); if (!best || st.mtimeMs > best.t) best = { file: f, t: st.mtimeMs, size: st.size }; }
  return best;
}

function status(name) {
  const dir = dirOf(name); if (!dir || !fs.existsSync(dir)) return null;
  const files = listFiles(dir);
  const text = parseText(path.join(dir, name + '.txt'));
  const timing = readJson(path.join(dir, name + '_Timing.json'));
  const project = readJson(path.join(dir, name + '_Projekt.json'));
  const audios = files.filter(f => kindOf(f) === 'audio');
  const audioFile = (project && project.audio && project.audio.file) || (text && text.audio && audios.includes(text.audio) ? text.audio : audios[0]) || null;
  const mediaFiles = listFiles(path.join(dir, MEDIA));
  const images = [...files.filter(f => kindOf(f) === 'image'), ...mediaFiles.filter(f => kindOf(f) === 'image').map(f => MEDIA + '/' + f)];
  const videos = [...files.filter(f => kindOf(f) === 'video'), ...mediaFiles.filter(f => kindOf(f) === 'video').map(f => MEDIA + '/' + f)];
  const tl = timing && Array.isArray(timing.lines) ? timing.lines : [];
  const track = newest(path.join(dir, 'Render'), /_Textspur_.*\.mp4$/i);
  const video = newest(path.join(dir, 'Render'), /_Video_.*\.mp4$/i);
  return {
    name, hasProject: !!project,
    text: text ? { lines: text.lines, sections: text.sections, bpm: text.bpm } : null,
    timing: tl.length ? { done: tl.filter(l => l.start != null && l.end != null).length, total: tl.length } : null,
    audio: audioFile ? { file: audioFile, ...(project && project.audio && project.audio.file === audioFile ? project.audio : {}) } : null,
    audios, images, videos,
    background: project && project.background && images.includes(project.background) ? project.background : null,
    depthMap: project && project.depthMap && images.includes(project.depthMap) ? project.depthMap : null,
    track: track && track.file, video: video && video.file,
    otherFiles: files.filter(f => !kindOf(f) && !/(_Timing\.json|_Projekt\.json)$/.test(f) && f !== name + '.txt')
  };
}

function list() {
  if (!ROOT || !fs.existsSync(ROOT)) return [];
  return fs.readdirSync(ROOT, { withFileTypes: true })
    .filter(d => d.isDirectory() && !d.name.startsWith('_') && !d.name.startsWith('.'))
    .map(d => status(d.name)).filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

// ---------- Projektdatei (nur diese Datei schreibt Lyricster) ----------
function projectFile(name) { const d = dirOf(name); return d && path.join(d, name + '_Projekt.json'); }
function writeProject(name, patch, APP) {
  const f = projectFile(name); if (!f) throw new Error('Ungültiger Songname');
  const cur = readJson(f) || { format: 1, song: name, created: new Date().toISOString() };
  const next = { ...cur, ...patch, song: name, updated: new Date().toISOString(), app: `${APP.name} v${APP.version} · Build ${APP.build}` };
  const tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
  fs.renameSync(tmp, f);
  return next;
}
// Beim ersten Öffnen: Projektdatei anlegen, bestehende Dateien bleiben, wie sie sind
function open(name, APP) {
  const st = status(name); if (!st) throw new Error('Projekt nicht gefunden');
  if (!st.hasProject) writeProject(name, { audio: st.audio ? { file: st.audio.file } : null }, APP);
  return status(name);
}
function create(name, APP) {
  const c = cleanName(name);
  if (!c) throw new Error('Bitte einen Namen mit Buchstaben oder Zahlen eingeben');
  if (c.startsWith('_')) throw new Error('Namen mit _ am Anfang sind für Testordner reserviert');
  if (c !== String(name).normalize('NFC').trim()) throw new Error('Erlaubt sind Buchstaben, Zahlen, Leerzeichen, - _ und \'');
  const d = path.join(ROOT, c);
  if (fs.existsSync(d)) throw new Error('Ein Projekt mit diesem Namen gibt es schon');
  fs.mkdirSync(d, { recursive: true });
  writeProject(c, { audio: null }, APP);
  return status(c);
}
function setRole(name, role, rel, APP) {
  const st = status(name); if (!st) throw new Error('Projekt nicht gefunden');
  if (role === 'background' || role === 'depthMap') {
    if (rel && !st.images.includes(rel)) throw new Error('Bild nicht im Projekt');
    writeProject(name, { [role]: rel || null }, APP);
  } else if (role === 'audio') {
    if (!st.audios.includes(rel)) throw new Error('Audio nicht im Projekt');
    writeProject(name, { audio: { file: rel } }, APP);
  }
  return status(name);
}

// ---------- Import: kopieren, nie überschreiben ----------
async function sameFile(a, b) { try { const [x, y] = await Promise.all([fsp.stat(a), fsp.stat(b)]); return x.size === y.size; } catch (_) { return false; } }
async function importFiles(name, sources, APP, progress) {
  const dir = dirOf(name); if (!dir || !fs.existsSync(dir)) throw new Error('Projekt nicht gefunden');
  const out = [];
  for (const src of sources) {
    const kind = kindOf(src), base = path.basename(src);
    if (!kind) { out.push({ file: base, ok: false, msg: 'Dateityp wird nicht unterstützt' }); continue; }
    // Audio in den Songordner (wie bisher, TapTool und Renderer finden es dort), Bilder und Videos nach Medien/
    const targetDir = kind === 'audio' ? dir : path.join(dir, MEDIA);
    await fsp.mkdir(targetDir, { recursive: true });
    let target = path.join(targetDir, base);
    if (path.resolve(src) === path.resolve(target)) { out.push({ file: base, ok: true, kind, msg: 'liegt schon im Projekt' }); continue; }
    if (fs.existsSync(target)) {
      if (await sameFile(src, target)) { out.push({ file: base, ok: true, kind, msg: 'schon vorhanden' }); continue; }
      const ext = path.extname(base), stem = path.basename(base, ext);
      for (let i = 2; fs.existsSync(target); i++) target = path.join(targetDir, `${stem} (${i})${ext}`);
    }
    progress && progress({ file: base });
    try { await fsp.copyFile(src, target, fs.constants.COPYFILE_EXCL); }
    catch (e) { out.push({ file: base, ok: false, msg: e.code === 'ENOENT' ? 'Datei nicht gefunden' : 'Kopieren ging nicht (' + (e.code || e.message) + ')' }); continue; }
    out.push({ file: path.relative(dir, target).split(path.sep).join('/'), ok: true, kind, msg: 'kopiert' });
  }
  // Erstes Audio wird Haupt-Audio, wenn noch keins gesetzt ist; Bild mit «depth»/«tiefe» im Namen wird Tiefenkarte
  const st = status(name), proj = readJson(projectFile(name)) || {};
  const patch = {};
  const newAudio = out.find(r => r.ok && r.kind === 'audio');
  if (newAudio && !(proj.audio && proj.audio.file)) patch.audio = { file: newAudio.file };
  for (const r of out.filter(r => r.ok && r.kind === 'image')) {
    if (/depth|tiefe/i.test(r.file)) { if (!proj.depthMap) patch.depthMap = r.file; }
    else if (!proj.background && !patch.background) patch.background = r.file;
  }
  if (Object.keys(patch).length || !st.hasProject) writeProject(name, patch, APP);
  return { results: out, status: status(name) };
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
async function analyse(name, APP) {
  const st = status(name); if (!st || !st.audio) throw new Error('Kein Audio im Projekt');
  const file = inside(dirOf(name), st.audio.file); if (!file) throw new Error('Audio nicht gefunden');
  const sr = 22050;
  const r = analyseBuffer(await decode(file, sr), sr);
  const stat = fs.statSync(file);
  // Tempo: @bpm aus dem Text gilt (Housi/TapTool), sonst die Messung; Housi kann es in der App umstellen
  const textBpm = st.text && st.text.bpm;
  const bpm = textBpm || r.bpmMeasured;
  writeProject(name, { audio: { file: st.audio.file, ...r, bpm, bpmSource: textBpm ? 'text' : 'messung', size: stat.size, measured: new Date().toISOString() } }, APP);
  return status(name);
}
function setBpm(name, bpm, APP) {
  const st = status(name), v = Math.round(Number(bpm));
  if (!st || !st.audio || !(v >= 40 && v <= 300)) throw new Error('Tempo ungültig');
  const proj = readJson(projectFile(name)) || {};
  writeProject(name, { audio: { ...(proj.audio || { file: st.audio.file }), bpm: v, bpmSource: 'housi' } }, APP);
  return status(name);
}

// Medien-Datei sicher auflösen (für Vorschaubilder)
function mediaPath(name, rel) { const d = dirOf(name); return d && inside(d, rel); }

module.exports = { setup, root, list, status, open, create, setRole, setBpm, importFiles, analyse, mediaPath, dirOf, EXT, kindOf };
