// Lyricster · v0.3.8.0 · Build 68 · 2026-11-29
// Projekte pro Song (Phase B, Konzept.md 2.2 und 2.3).
// - Housi wählt für jeden Song einen Hauptordner, egal wo (F10). Dort schreibt Lyricster <Song>.txt (TapTool),
//   <Song>_Timing.json (TapTool), <Song>_Projekt.json und Render/.
// - Dazu kommen beliebig viele weitere Ordner, aus denen Lyricster nur liest (Tracks, Artwork …). Ihre Dateien heissen
//   intern «@<Schlüssel>/<Pfad>» (Housi 2026-11-29: «Ein Song aus mehreren Ordnern»).
// - Der Songname ist frei (Housi 2026-11-29); Vorschlag ist der Ordnername, bei «Lyric Video» u. ä. der übergeordnete.
// - Jede Audiodatei hat eine Rolle (Master, Click, Drums …), erraten aus dem Namen und änderbar. Master = Haupt-Audio.
// Grundsatz: Nichts wird verschoben oder gelöscht; «Aus Liste entfernen» vergisst nur die Ordner.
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
const ROLES = ['master', 'click', 'drums', 'snare', 'bass', 'gitarre', 'gesang', 'effekt', 'ignore'];
const GENERIC = /^(lyric ?videos?|lyricster|videos?|lyrics?|render|projekt|project|app)$/i;

let FFMPEG = null, REG = null;   // REG: { get: () => [{ id, dir, name, extra: [{ key, dir }] }], save: list => void }
function setup(opts) { FFMPEG = opts.ffmpeg; REG = opts.registry; }

const norm = d => path.resolve(String(d || ''));
const idFor = d => crypto.createHash('sha1').update(norm(d).toLowerCase()).digest('hex').slice(0, 12);
const keyFor = d => crypto.createHash('sha1').update('x' + norm(d).toLowerCase()).digest('hex').slice(0, 6);
function entries() { return (REG && REG.get()) || []; }
function entry(id) { return entries().find(x => x.id === id) || null; }
function saveEntry(id, patch) { REG.save(entries().map(e => e.id === id ? { ...e, ...patch } : e)); return entry(id); }
function dirOf(id) { const e = entry(id); return e ? e.dir : null; }
function need(id) {
  const e = entry(id);
  if (!e) throw new Error('Projekt nicht in der Liste');
  if (!fs.existsSync(e.dir)) throw new Error('Ordner nicht gefunden: ' + e.dir);
  return e;
}
function suggestName(dir) {
  const b = path.basename(dir).trim(), up = path.basename(path.dirname(dir)).trim();
  return GENERIC.test(b) && up ? up : b;
}
const nameOf = e => e.name || suggestName(e.dir);
function cleanName(n) { return String(n || '').normalize('NFC').replace(/[^\p{L}\p{N} _'().&-]/gu, '').replace(/\s+/g, ' ').trim(); }
// Pfad sicher auflösen: «Pfad» im Hauptordner, «@<Schlüssel>/Pfad» in einem weiteren Ordner
function inside(dir, rel) { const d = path.resolve(dir), p = path.resolve(d, rel); return p.startsWith(d + path.sep) ? p : null; }
function resolveRel(e, rel) {
  rel = String(rel || '');
  const m = /^@([0-9a-f]{6})\/(.+)$/.exec(rel);
  if (!m) return inside(e.dir, rel);
  const x = (e.extra || []).find(y => y.key === m[1]);
  return x ? inside(x.dir, m[2]) : null;
}

// ---------- Lesen ----------
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } }
function parseText(file) {
  let raw; try { raw = fs.readFileSync(file, 'utf8'); } catch (_) { return null; }
  let audio = null, bpm = null, lines = 0, sections = 0, template = /^erste Zeile$/m.test(raw); const names = [];
  for (const r of raw.split(/\r?\n/)) {
    const l = r.trim();
    if (!l || l.startsWith('//')) continue;
    if (l.startsWith('@audio ')) { audio = l.slice(7).trim(); continue; }
    if (l.startsWith('@bpm ')) { bpm = Number(l.slice(5)) || null; continue; }
    if (l.startsWith('@')) continue;   // weitere Kopfangaben (@datum, @stimmung, @kuenstler) sind kein Songtext
    if (l.startsWith('#')) { sections++; names.push(l.slice(1).trim()); continue; }
    lines++;
  }
  return { audio, bpm, lines, sections, names, template: template && lines <= 1 };
}
// Zeilendateien im Hauptordner: jede TXT mit @audio oder #-Songteilen (nicht nur <Song>.txt)
function lineFiles(dir) {
  let names = []; try { names = fs.readdirSync(dir).filter(f => /\.txt$/i.test(f)); } catch (_) {}
  return names.map(f => ({ file: f, t: parseText(path.join(dir, f)) })).filter(x => x.t && (x.t.audio || x.t.sections));
}
// Gewählte Zeilendatei: in der Projektdatei gespeichert, sonst <Song>.txt, sonst die mit den meisten Zeilen;
// eine unberührte Vorlage («erste Zeile») verliert gegen eine Datei mit Text
function pickLineFile(cands, name, saved) {
  if (saved && cands.some(c => c.file === saved)) return saved;
  const real = cands.filter(c => !c.t.template);
  const own = cands.find(c => c.file.toLowerCase() === (name + '.txt').toLowerCase());
  if (own && (!own.t.template || !real.length)) return own.file;
  const best = (real.length ? real : cands).slice().sort((a, b) => b.t.lines - a.t.lines)[0];
  return best ? best.file : null;
}
// Dateien in einem Ordner und seinen Unterordnern (bis 3 Ebenen, ohne Sicherung, Gespeichert, Render)
function scan(dir, limit) {
  const out = []; const stack = [[dir, '', 0]];
  while (stack.length && out.length < limit) {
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
function scanAll(e) {
  let files = scan(e.dir, MAX_FILES);
  for (const x of e.extra || []) if (fs.existsSync(x.dir)) files = files.concat(scan(x.dir, MAX_FILES - files.length).map(r => '@' + x.key + '/' + r));
  return files;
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
  try { videos = fs.readdirSync(rd).filter(f => /\.(mp4|mov|webm)$/i.test(f)).map(f => info(rd, f)).sort((a, b) => b.time - a.time).map(x => ({ ...x, file: 'Render/' + x.file })); } catch (_) {}
  try { checks = fs.readdirSync(pd).filter(f => /\.png$/i.test(f)).sort().map(f => 'Render/Pruefbilder/' + f); } catch (_) {}
  return { videos, checks };
}

// Rolle einer Audiodatei aus dem Namen erraten
function guessRole(rel) {
  const b = path.basename(rel).toLowerCase();
  if (/(^|[\s_-])cut([\s_-]|$)/.test(b)) return 'ignore';
  if (/click|metronom/.test(b)) return 'click';
  if (/vocal|vox|gesang|voice|stimme/.test(b)) return 'gesang';
  if (/snare/.test(b)) return 'snare';
  if (/drum|schlagzeug/.test(b)) return 'drums';
  if (/drop|fx|effekt|riser|impact|sweep/.test(b)) return 'effekt';
  if (/bass/.test(b)) return 'bass';
  if (/guitar|gitarre|gtr/.test(b)) return 'gitarre';
  if (/stem/.test(b)) return 'ignore';
  return 'master';
}
// Haupt-Audio vorschlagen: Rolle Master, WAV, Songname im Dateinamen, möglichst weit oben
function bestMaster(audios, name) {
  const n = name.toLowerCase();
  let best = null, bs = -1e9;
  for (const f of audios) {
    let s = guessRole(f) === 'master' ? 10 : 0;
    if (/\.wav$/i.test(f)) s += 2;
    if (path.basename(f).toLowerCase().includes(n)) s += 3;
    if (/master|mix/i.test(path.basename(f))) s += 2;
    s -= f.split('/').length * 0.1;
    if (s > bs) { bs = s; best = f; }
  }
  return best;
}

function status(id) {
  const e = entry(id);
  if (!e) return null;
  const name = nameOf(e), dir = e.dir;
  const folders = [{ key: '', dir, main: true, missing: !fs.existsSync(dir) }, ...(e.extra || []).map(x => ({ key: x.key, dir: x.dir, missing: !fs.existsSync(x.dir) }))];
  if (!fs.existsSync(dir)) return { id, dir, name, missing: true, folders };
  const files = scanAll(e);
  const of = k => files.filter(f => kindOf(f) === k);
  const audios = of('audio'), images = of('image'), videos = of('video');
  const project = readJson(path.join(dir, name + '_Projekt.json'));
  const cands = lineFiles(dir);
  const lineFile = pickLineFile(cands, name, project && project.textFile);
  const text = lineFile ? parseText(path.join(dir, lineFile)) : null;
  const timing = readJson(path.join(dir, name + '_Timing.json'));
  const pa = project && project.audio && project.audio.file && audios.includes(project.audio.file) ? project.audio : null;
  // @audio aus der Zeilendatei: genauer Pfad, sonst gleicher Dateiname in einem Unter- oder weiteren Ordner
  const fromText = text && text.audio ? (audios.includes(text.audio) ? text.audio : audios.find(f => path.basename(f).toLowerCase() === text.audio.toLowerCase())) : null;
  const audioFile = pa ? pa.file : fromText || bestMaster(audios, name) || null;
  const saved = (project && project.roles) || {};
  const roles = {};
  for (const f of audios) roles[f] = f === audioFile ? 'master' : (ROLES.includes(saved[f]) && saved[f] !== 'master' ? saved[f] : (g => g === 'master' ? 'ignore' : g)(guessRole(f)));
  const tl = timing && Array.isArray(timing.lines) ? timing.lines : [];
  const track = newest(path.join(dir, 'Render'), /_Textspur_.*\.(mp4|mov|webm)$/i);
  const video = newest(path.join(dir, 'Render'), /_Video_.*\.(mp4|mov|webm)$/i);
  return {
    id, dir, name, nameSuggested: !e.name, hasProject: !!project, folders,
    text: text ? { file: lineFile, lines: text.lines, sections: text.sections, names: text.names, bpm: text.bpm, audio: text.audio, template: text.template } : null,
    fx: readFx(dir, name),
    lineFiles: cands.map(c => ({ file: c.file, lines: c.t.lines, template: c.t.template })),
    texts: of('text').filter(f => f !== lineFile && !cands.some(c => c.file === f)),
    timing: tl.length ? { done: tl.filter(l => l.start != null && l.end != null).length, total: tl.length } : null,
    audio: audioFile ? { file: audioFile, ...(pa && pa.file === audioFile ? pa : {}) } : null,
    audios, roles, images, videos,
    click: project && project.click && project.click.file && audios.includes(project.click.file) && roles[project.click.file] === 'click' ? project.click : null,
    background: project && project.background && images.includes(project.background) ? project.background : null,
    depthMap: project && project.depthMap && images.includes(project.depthMap) ? project.depthMap : null,
    // Hintergrund pro Songteil (Build 87): {Teil: {bg, depth}}; nur Bilder, die es noch gibt
    bgParts: Object.fromEntries(Object.entries((project && project.bgParts) || {}).filter(([, v]) => v && images.includes(v.bg)).map(([k, v]) => [k, { bg: v.bg, depth: v.depth && images.includes(v.depth) ? v.depth : null }])),
    track: track && track.file, video: video && video.file, ...(r => ({ renders: r.videos, checks: r.checks }))(listRender(dir)),
    truncated: files.length >= MAX_FILES
  };
}

function list() { return entries().map(e => status(e.id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'de')); }

// ---------- Liste der Projekte ----------
function checkDir(dir) {
  const d = norm(dir);
  let st; try { st = fs.statSync(d); } catch (_) { throw new Error('Ordner nicht gefunden'); }
  if (!st.isDirectory()) throw new Error('Bitte einen Ordner wählen, keine Datei');
  if (path.parse(d).root === d) throw new Error('Bitte einen Ordner wählen, nicht ein ganzes Laufwerk');
  return d;
}
function add(dir) {
  const d = checkDir(dir);
  const id = idFor(d), cur = entries();
  if (!cur.some(e => e.id === id)) REG.save([...cur, { id, dir: d, name: suggestName(d), extra: [] }]);
  return status(id);
}
function remove(id) { REG.save(entries().filter(e => e.id !== id)); return true; }
function relink(id, dir) {
  const d = checkDir(dir), nid = idFor(d), e = entry(id);
  REG.save(entries().filter(x => x.id !== nid).map(x => x.id === id ? { ...x, id: nid, dir: d, name: e && e.name } : x));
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
// Ältere Einträge ohne Songnamen: Namen festlegen; eine Projektdatei unter dem Ordnernamen bekommt den Songnamen
function fixNames() {
  for (const e of entries()) {
    if (e.name) continue;
    const name = suggestName(e.dir), old = path.basename(e.dir);
    if (name !== old && fs.existsSync(e.dir)) {
      const a = path.join(e.dir, old + '_Projekt.json'), b = path.join(e.dir, name + '_Projekt.json');
      if (fs.existsSync(a) && !fs.existsSync(b)) { try { fs.renameSync(a, b); } catch (_) {} }
    }
    saveEntry(e.id, { name, extra: e.extra || [] });
  }
}

// Songname ändern: die drei Dateien von Lyricster im Hauptordner werden mit umbenannt
function setName(id, newName, APP) {
  const e = need(id), name = cleanName(newName), old = nameOf(e);
  if (!name) throw new Error('Bitte einen Namen mit Buchstaben oder Zahlen eingeben');
  if (name !== String(newName).normalize('NFC').trim()) throw new Error('Erlaubt sind Buchstaben, Zahlen, Leerzeichen und - _ \' ( ) . &');
  if (name === old) return status(id);
  const pairs = ['.txt', '_Timing.json', '_Zeiten.txt', '_Projekt.json', '_Effekte.json'].map(s => [path.join(e.dir, old + s), path.join(e.dir, name + s)]).filter(([a]) => fs.existsSync(a));
  const clash = pairs.find(([, b]) => fs.existsSync(b));
  if (clash) throw new Error('Im Hauptordner gibt es schon ' + path.basename(clash[1]));
  for (const [a, b] of pairs) fs.renameSync(a, b);
  saveEntry(id, { name });
  if (pairs.some(([a]) => a.endsWith('_Projekt.json'))) writeProject(id, {}, APP);
  return status(id);
}
// ---------- Effekt-Drehbuch <Song>_Effekte.json (Phase C2; liest Tools/render.js) ----------
const FX_KINDS = ['chorus', 'verse', 'break', 'clean', '2step', 'breakdown', 'schluss'];
// Atmosphäre-Arten mit Standardwerten (wie im Renderer)
const ATMO_ARTEN = { nebel: { staerke: 50, lage: 'hinten' }, glut: { staerke: 50, lage: 'vorne' }, asche: { staerke: 40, lage: 'vorne' }, regen: { staerke: 50, lage: 'vorne' }, schnee: { staerke: 40, lage: 'vorne' },
  kraehen: { staerke: 40, lage: 'mitte' }, fledermaeuse: { staerke: 40, lage: 'mitte' }, blaetter: { staerke: 40, lage: 'vorne' }, schatten: { staerke: 30, lage: 'vorne' },
  blitze: { staerke: 50, lage: 'hinten' }, laser: { staerke: 50, lage: 'hinten' }, augen: { staerke: 40, lage: 'hinten' },
  scheinwerfer: { staerke: 50, lage: 'hinten' }, farblicht: { staerke: 50, lage: 'hinten' }, strobo: { staerke: 30, lage: 'vorne' },
  balken: { staerke: 70, lage: 'vorne' }, kreis: { staerke: 70, lage: 'hinten' }, welle: { staerke: 60, lage: 'hinten' } };
function fxDefaults(name) { return { titel: name, logo: true, hook: name, rot: [], silben: [], teile: {}, stufen: {}, ereignisse: true, mittig: true, wortfuerwort: 'auto', tiefe: { von: 60, bis: 76 } }; }
function readFx(dir, name) {
  const f = path.join(dir, name + '_Effekte.json'), j = readJson(f);
  return { ...fxDefaults(name), ...(j || {}), exists: !!j, file: name + '_Effekte.json' };
}
function setFx(id, patch, APP) {
  const e = need(id), name = nameOf(e), f = path.join(e.dir, name + '_Effekte.json');
  const cur = readJson(f) || fxDefaults(name), p = patch || {};
  const list = v => (Array.isArray(v) ? v : String(v || '').split(/[,;|\n]/)).map(x => String(x).trim()).filter(Boolean).slice(0, 60);
  const next = { ...cur };
  if ('titel' in p) next.titel = String(p.titel || '').trim().slice(0, 60) || name;
  if ('hook' in p) next.hook = String(p.hook || '').trim().slice(0, 80);
  if ('logo' in p) next.logo = p.logo === 'anfang' || p.logo === 'ende' ? p.logo : !!p.logo;   // Build 96: true = automatisch
  // Links im Abspann (Build 96): nur Text im Bild, höchstens 4 Zeilen
  if ('links' in p) next.links = (Array.isArray(p.links) ? p.links : String(p.links || '').split(/[|\n]/)).map(x => String(x).replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean).slice(0, 4);
  if ('ereignisse' in p) next.ereignisse = !!p.ereignisse;
  if ('mittig' in p) next.mittig = !!p.mittig;
  // KI-Hinweis (Build 77): kommt in die Metadaten des Videos; Text auch für die Videobeschreibung
  if ('ki' in p) { const k = p.ki && typeof p.ki === 'object' ? p.ki : {}; next.ki = { an: k.an !== false, text: String(k.text || '').replace(/\s+/g, ' ').trim().slice(0, 200) || 'Hintergrundbilder mit KI erstellt' }; }
  // Atmosphäre (Phase E2): je Art {an, staerke 0..100, lage hinten|mitte|vorne, teile [Songteile]}
  if ('atmo' in p) {
    const src = p.atmo && typeof p.atmo === 'object' ? p.atmo : {}, out = {};
    const n = (v, d) => Number.isFinite(Number(v)) && String(v).trim() !== '' ? Math.round(Math.min(100, Math.max(0, Number(v)))) : d;
    for (const [k, d] of Object.entries(ATMO_ARTEN)) {
      const o = src[k]; if (!o || typeof o !== 'object') continue;
      out[k] = { an: !!o.an, staerke: n(o.staerke, d.staerke), lage: ['hinten', 'mitte', 'vorne'].includes(o.lage) ? o.lage : d.lage, teile: list(o.teile) };
      // Farbe und Grösse (Build 84, zuerst für die Augen)
      if (/^#[0-9a-f]{6}$/i.test(o.farbe || '')) out[k].farbe = o.farbe.toLowerCase();
      if (o.groesse != null && Number.isFinite(Number(o.groesse))) out[k].groesse = Math.round(Math.min(200, Math.max(40, Number(o.groesse))));
      // Augen (Build 86): Arten gemischt, einzeln oder mehrere
      if (Array.isArray(o.arten)) { const a = o.arten.filter(x => ['raubtier', 'daemon', 'spinne'].includes(x)); if (a.length) out[k].arten = [...new Set(a)]; }
      if (o.anzahl === 'einzeln' || o.anzahl === 'mehrere') out[k].anzahl = o.anzahl;
    }
    next.atmo = out;
  }
  // Schnitt (Housi 29.11.2026): {auto, start, ende, ein, aus} in Sekunden; leer = nicht gesetzt
  if ('schnitt' in p) {
    const c = p.schnitt && typeof p.schnitt === 'object' ? p.schnitt : {};
    const n = v => { if (v === null || v === undefined || String(v).trim() === '') return null; const x = Number(String(v).replace(',', '.')); return Number.isFinite(x) ? Math.round(Math.max(0, x) * 100) / 100 : null; };
    next.schnitt = { auto: !!c.auto, start: n(c.start), ende: n(c.ende), ein: Math.min(10, n(c.ein) || 0), aus: Math.min(10, n(c.aus) || 0) };
  }
  // Tiefe (Phase E): false = aus, sonst {von, bis} in Prozent der Helligkeit der Tiefenkarte
  if ('tiefe' in p) {
    const t = p.tiefe;
    if (t === false) next.tiefe = false;
    else { const n = (v, d) => Number.isFinite(Number(v)) && String(v).trim() !== '' ? Math.round(Math.min(100, Math.max(0, Number(v)))) : d; const von = Math.min(99, n(t && t.von, 60)); next.tiefe = { von, bis: Math.max(von + 1, n(t && t.bis, 76)) }; }
  }
  if ('wortfuerwort' in p) { const v = String(p.wortfuerwort || '').trim(); next.wortfuerwort = !v || /^auto/i.test(v) ? 'auto' : /^aus$/i.test(v) ? 'aus' : list(v); delete next.screams; }
  if ('rot' in p) next.rot = list(p.rot);
  if ('rotfarbe' in p) { if (/^#[0-9a-f]{6}$/i.test(p.rotfarbe || '')) next.rotfarbe = p.rotfarbe.toLowerCase(); else delete next.rotfarbe; }
  if ('silben' in p) next.silben = list(p.silben);
  if ('teile' in p) { next.teile = {}; for (const [k, v] of Object.entries(p.teile || {})) if (FX_KINDS.includes(v)) next.teile[String(k).slice(0, 60)] = v; }
  next._info = `Lyricster · Effekt-Drehbuch ${name} · ${APP.name} v${APP.version} · Build ${APP.build} · ${new Date().toISOString().slice(0, 10)}`;
  if (fs.existsSync(f)) { const bdir = path.join(e.dir, 'Sicherung'); fs.mkdirSync(bdir, { recursive: true }); fs.copyFileSync(f, path.join(bdir, name + '_Effekte_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json')); }
  const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(next, null, 2)); fs.renameSync(tmp, f);
  return status(id);
}
// Zeilendatei wählen (bei mehreren TXT im Hauptordner)
function setTextFile(id, file, APP) {
  const e = need(id);
  if (!lineFiles(e.dir).some(c => c.file === file)) throw new Error('Keine Zeilendatei im Hauptordner: ' + file);
  writeProject(id, { textFile: file }, APP);
  return status(id);
}
function textPath(id) { const s = status(id); return s && s.text ? path.join(s.dir, s.text.file) : null; }
// Schreibwerkzeug (Build 60): Zeilendatei lesen und speichern. Speichern sichert vorher (Sicherung/) und verweigert, wenn die
// Datei seit dem Laden ausserhalb geändert wurde (TapTool, Claude, Editor), damit nichts verloren geht
// Abspielen im Texteditor (Build 81): Haupt-Audio und getippte Zeiten mitgeben
function playInfo(e, s) {
  const t = readJson(path.join(e.dir, nameOf(e) + '_Timing.json'));
  const lines = (t && Array.isArray(t.lines) ? t.lines : []).filter(l => l && l.start != null).map(l => ({ text: String(l.text || ''), start: Number(l.start), end: l.end == null ? null : Number(l.end) }));
  return { audio: s.audio ? s.audio.file : null, timing: lines };
}
function readLineText(id) {
  const e = need(id), s = status(id), f = textPath(id);
  if (f && fs.existsSync(f)) { const st = fs.statSync(f); return { file: path.basename(f), text: fs.readFileSync(f, 'utf8').replace(/^﻿/, ''), mtime: st.mtimeMs, exists: true, ...playInfo(e, s) }; }
  const audio = s.audio ? '@audio ' + s.audio.file.replace(/^@[0-9a-f]{6}\//, '') + '\n' : '';
  return { file: nameOf(e) + '.txt', text: `${audio}@bpm ${s.audio && s.audio.bpm ? s.audio.bpm : ''}\n\n# Chorus 1\n`, mtime: 0, exists: false, ...playInfo(e, s) };
}
function saveLineText(id, text, baseMtime, APP) {
  const e = need(id), name = nameOf(e), cur = textPath(id), f = cur || path.join(e.dir, name + '.txt');
  let eol = '\r\n', old = null;
  if (fs.existsSync(f)) {
    const st = fs.statSync(f); old = fs.readFileSync(f, 'utf8').replace(/^﻿/, '');
    if (baseMtime && Math.abs(st.mtimeMs - baseMtime) > 2) throw new Error('Die Zeilendatei wurde inzwischen ausserhalb geändert (z. B. im TapTool oder von Claude). Lade den Text neu, bevor du speicherst.');
    if (!/\r\n/.test(old) && /\n/.test(old)) eol = '\n';
    const bdir = path.join(e.dir, 'Sicherung'); fs.mkdirSync(bdir, { recursive: true });
    fs.copyFileSync(f, path.join(bdir, path.basename(f, '.txt') + '_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.txt'));
  }
  // Version des Songtexts: jede Änderung zählt die zweite Zahl hoch (Housi 29.11.2026)
  const norm = require('./lyrics').versionBump(old, String(text).replace(/\r\n?/g, '\n'));
  const body = norm.replace(/\n/g, eol);
  const tmp = f + '.tmp'; fs.writeFileSync(tmp, body, 'utf8'); fs.renameSync(tmp, f);
  if (!cur) { try { writeProject(id, { textFile: path.basename(f) }, APP); } catch (_) {} }
  return { status: status(id), mtime: fs.statSync(f).mtimeMs, file: path.basename(f), text: norm };
}
// Weitere Ordner (nur lesen)
function addFolder(id, dir) {
  const e = need(id), d = checkDir(dir), main = path.resolve(e.dir);   // Pfade normalisiert vergleichen (/ und \)
  if (path.resolve(d).toLowerCase() === main.toLowerCase()) throw new Error('Das ist schon der Hauptordner');
  if ((path.resolve(d) + path.sep).toLowerCase().startsWith((main + path.sep).toLowerCase())) throw new Error('Dieser Ordner liegt im Hauptordner und wird schon mitgelesen');
  if ((e.extra || []).some(x => path.resolve(x.dir).toLowerCase() === path.resolve(d).toLowerCase())) return status(id);
  saveEntry(id, { extra: [...(e.extra || []), { key: keyFor(d), dir: d }] });
  return status(id);
}
function removeFolder(id, key) {
  const e = need(id);
  saveEntry(id, { extra: (e.extra || []).filter(x => x.key !== key) });
  return status(id);
}

// ---------- Projektdatei (nur diese Datei schreibt Lyricster) ----------
function writeProject(id, patch, APP) {
  const e = need(id), name = nameOf(e), f = path.join(e.dir, name + '_Projekt.json');
  const cur = readJson(f) || { format: 1, song: name, created: new Date().toISOString() };
  const next = { ...cur, ...patch, song: name, updated: new Date().toISOString(), app: `${APP.name} v${APP.version} · Build ${APP.build}` };
  const tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
  fs.renameSync(tmp, f);
  return next;
}
function readProject(id) { const e = entry(id); return e ? readJson(path.join(e.dir, nameOf(e) + '_Projekt.json')) || {} : {}; }
// Beim ersten Öffnen: Projektdatei anlegen, bestehende Dateien bleiben, wie sie sind
// Verwendung der Bilder (Build 88): wofür ein Bild in diesem Projekt gebraucht wird (Hintergrund, Tiefenkarte, Songteil)
// und in welchen anderen Projekten dasselbe Bild verwendet wird. «Dasselbe» = gleicher Pfad oder gleicher Inhalt
// (Grösse und Prüfsumme der ersten 256 KB), damit auch Kopien in anderen Songordnern erkannt werden
const FP_CACHE = new Map();
function fingerprint(p) {
  try {
    const st = fs.statSync(p), key = p + '|' + st.size + '|' + st.mtimeMs;
    if (FP_CACHE.has(key)) return FP_CACHE.get(key);
    const fd = fs.openSync(p, 'r'), buf = Buffer.alloc(Math.min(st.size, 262144)); fs.readSync(fd, buf, 0, buf.length, 0); fs.closeSync(fd);
    const fp = st.size + ':' + crypto.createHash('sha1').update(buf).digest('hex'); FP_CACHE.set(key, fp); return fp;
  } catch (_) { return null; }
}
function usedImages(proj) {
  // rel → Liste der Verwendungen
  const m = new Map(), add = (rel, what) => { if (rel) m.set(rel, [...(m.get(rel) || []), what]); };
  if (!proj) return m;
  add(proj.background, 'Hintergrund'); add(proj.depthMap, 'Tiefenkarte');
  for (const [t, v] of Object.entries(proj.bgParts || {})) if (v) { add(v.bg, 'Hintergrund ' + t); add(v.depth, 'Tiefenkarte ' + t); }
  return m;
}
function imageUse(id) {
  const e = need(id), st = status(id); if (!st || st.missing) return { here: {}, other: {} };
  const here = Object.fromEntries([...usedImages(readProject(id))].filter(([rel]) => st.images.includes(rel)));
  const mine = new Map(st.images.map(rel => [rel, { abs: norm(resolveRel(e, rel) || ''), fp: null }]));
  const other = {};
  for (const o of entries()) {
    if (o.id === id || !fs.existsSync(o.dir)) continue;
    const used = usedImages(readJson(path.join(o.dir, nameOf(o) + '_Projekt.json')));
    for (const [rel, what] of used) {
      const abs = resolveRel(o, rel); if (!abs || !fs.existsSync(abs)) continue;
      const a = norm(abs); let fpo = null;
      for (const [myRel, me] of mine) {
        let same = me.abs.toLowerCase() === a.toLowerCase();
        if (!same) { if (me.fp === null) me.fp = fingerprint(me.abs) || ''; if (fpo === null) fpo = fingerprint(abs) || '-'; same = !!me.fp && me.fp === fpo; }
        if (same) (other[myRel] = other[myRel] || []).push(nameOf(o) + ' (' + what.join(', ') + ')');
      }
    }
  }
  return { here, other };
}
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
// Hintergrund pro Songteil (Build 87): bg leer = Standard-Hintergrund für diesen Teil
function setBgPart(id, teil, bg, depth, APP) {
  const st = status(id); if (!st || st.missing) throw new Error('Projekt nicht gefunden');
  const t = String(teil || '').trim().slice(0, 60); if (!t) throw new Error('Songteil fehlt');
  if (bg && !st.images.includes(bg)) throw new Error('Bild nicht im Projekt');
  if (depth && !st.images.includes(depth)) throw new Error('Tiefenkarte nicht im Projekt');
  const next = { ...st.bgParts }; if (bg) next[t] = { bg, depth: depth || null }; else delete next[t];
  writeProject(id, { bgParts: next }, APP);
  return status(id);
}
// Rolle einer Audiodatei: «master» macht sie zum Haupt-Audio (die alte bekommt wieder ihre erratene Rolle)
function setAudioRole(id, rel, role, APP) {
  const st = status(id); if (!st || st.missing) throw new Error('Projekt nicht gefunden');
  if (!st.audios.includes(rel)) throw new Error('Audio nicht im Projekt');
  if (!ROLES.includes(role)) throw new Error('Unbekannte Rolle');
  const roles = { ...(readProject(id).roles || {}) };
  if (role === 'master') {
    if (st.audio && st.audio.file !== rel) roles[st.audio.file] = (g => g === 'master' ? 'ignore' : g)(guessRole(st.audio.file));
    delete roles[rel];
    writeProject(id, { audio: { file: rel }, roles }, APP);
  } else {
    if (st.audio && st.audio.file === rel) throw new Error('Das ist der Master. Wähl zuerst eine andere Datei als Master.');
    roles[rel] = role;
    writeProject(id, { roles }, APP);
  }
  return status(id);
}

// ---------- Import: kopieren, nie überschreiben (immer in den Hauptordner) ----------
async function sameFile(a, b) { try { const [x, y] = await Promise.all([fsp.stat(a), fsp.stat(b)]); return x.size === y.size; } catch (_) { return false; } }
// Zielordner für den Import (Housi 29.11.2026): Hauptordner, seine Unterordner (erste Ebene) und die weiteren Ordner
function importTargets(id) {
  const e = need(id), out = [{ dir: e.dir, label: 'Hauptordner', main: true }];
  try { for (const d of fs.readdirSync(e.dir, { withFileTypes: true })) if (d.isDirectory() && !d.name.startsWith('.') && !SKIP_DIRS.has(d.name.toLowerCase())) out.push({ dir: path.join(e.dir, d.name), label: d.name }); } catch (_) {}
  for (const x of e.extra || []) if (fs.existsSync(x.dir)) out.push({ dir: x.dir, label: path.basename(x.dir) + ' (weiterer Ordner)' });
  return out;
}
// Pfad einer Datei im Projekt: relativ zum Hauptordner oder «@Schlüssel/…» in einem weiteren Ordner
function projRel(e, abs) {
  const inside = (d, p) => path.resolve(p).toLowerCase().startsWith((path.resolve(d) + path.sep).toLowerCase());
  if (inside(e.dir, abs)) return path.relative(path.resolve(e.dir), path.resolve(abs)).split(path.sep).join('/');
  const x = (e.extra || []).find(y => inside(y.dir, abs));
  return x ? '@' + x.key + '/' + path.relative(path.resolve(x.dir), path.resolve(abs)).split(path.sep).join('/') : path.basename(abs);
}
// target: «auto» (Audio und Text in den Hauptordner, Bilder und Videos nach Medien/) oder ein Ordner nach Wahl.
// Bei einem Ordner nach Wahl wird nur kopiert, was nicht schon dort liegt; liegt er ausserhalb des Projekts, kommt er als weiterer Ordner dazu
async function importFiles(id, sources, APP, progress, target) {
  let e = need(id); const dir = e.dir;
  const auto = !target || target === 'auto', tdir = auto ? null : path.resolve(String(target));
  if (tdir && !fs.existsSync(tdir)) throw new Error('Zielordner nicht gefunden: ' + tdir);
  const out = [];
  for (const src of sources) {
    const kind = kindOf(src), base = path.basename(src), abs = path.resolve(src);
    if (!kind) { out.push({ file: base, ok: false, msg: 'Dateityp wird nicht unterstützt' }); continue; }
    if (auto && [dir, ...(e.extra || []).map(x => x.dir)].some(d => abs.toLowerCase().startsWith((path.resolve(d) + path.sep).toLowerCase()))) { out.push({ file: base, ok: true, kind, msg: 'liegt schon im Projekt' }); continue; }
    if (tdir && path.dirname(abs).toLowerCase() === tdir.toLowerCase()) { out.push({ file: base, ok: true, kind, msg: 'liegt schon im Zielordner' }); continue; }
    // automatisch: Audio und Text in den Hauptordner, Bilder und Videos nach Medien/; sonst in den gewählten Ordner
    const targetDir = tdir || (kind === 'audio' || kind === 'text' ? dir : path.join(dir, MEDIA));
    await fsp.mkdir(targetDir, { recursive: true });
    let target = path.join(targetDir, base);
    if (fs.existsSync(target)) {
      if (await sameFile(src, target)) { out.push({ file: target, ok: true, kind, msg: 'schon vorhanden' }); continue; }
      const ext = path.extname(base), stem = path.basename(base, ext);
      for (let i = 2; fs.existsSync(target); i++) target = path.join(targetDir, `${stem} (${i})${ext}`);
    }
    progress && progress({ file: base });
    try { await fsp.copyFile(src, target, fs.constants.COPYFILE_EXCL); }
    catch (err) { out.push({ file: base, ok: false, msg: err.code === 'ENOENT' ? 'Datei nicht gefunden' : 'Kopieren ging nicht (' + (err.code || err.message) + ')' }); continue; }
    out.push({ file: target, ok: true, kind, msg: 'kopiert' });
  }
  // Zielordner ausserhalb des Projekts: als weiteren Ordner aufnehmen, damit Lyricster die Dateien findet
  const inProj = d => [dir, ...(e.extra || []).map(x => x.dir)].map(p => path.resolve(p).toLowerCase()).some(p => d.toLowerCase() === p || d.toLowerCase().startsWith(p + path.sep));
  if (tdir && !inProj(tdir)) { addFolder(id, tdir); e = need(id); }
  for (const r of out) if (r.ok && path.isAbsolute(r.file)) r.file = projRel(e, r.file);
  // Bild mit «depth»/«tiefe» im Namen wird Tiefenkarte, das erste andere Bild Hintergrund (wenn noch keins gesetzt)
  const st = status(id), proj = readProject(id), patch = {};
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
// Click-Spur: Schläge und Tempokurve (gleiches Verfahren wie Tools/render.js --click)
async function analyseClick(file) {
  const sr = 48000, b = await decode(file, sr), N = Math.floor(b.length / 2);
  const hop = sr / 1000, M = Math.floor(N / hop), env = new Float32Array(M);
  let peak = 0;
  for (let m = 0; m < M; m++) { let e = 0; for (let k = 0; k < hop; k++) { const s = Math.abs(b.readInt16LE((m * hop + k) * 2)); if (s > e) e = s; } env[m] = e / 32768; if (env[m] > peak) peak = env[m]; }
  const thr = peak * 0.2, clicks = [];
  for (let m = 1; m < M; m++) if (env[m] >= thr && env[m - 1] < thr && (!clicks.length || m - clicks[clicks.length - 1].ms > 60)) {
    let pk = 0; for (let k = m; k < Math.min(M, m + 15); k++) pk = Math.max(pk, env[k]);
    clicks.push({ ms: m, amp: pk });
  }
  if (clicks.length < 8) return { beats: clicks.length, tempo: [] };
  const t = clicks.map(c => c.ms / 1000), segs = [];
  for (let i = 1; i < t.length; i++) { const bpm = Math.round(60 / (t[i] - t[i - 1])); if (!segs.length || Math.abs(segs[segs.length - 1].bpm - bpm) > 2) segs.push({ t: Math.round(t[i - 1] * 10) / 10, bpm, n: 0 }); segs[segs.length - 1].n++; }
  const amps = clicks.map(c => c.amp).sort((x, y) => x - y), med = amps[Math.floor(amps.length / 2)];
  const down = clicks.filter(c => c.amp > med * 1.15).length;
  return { beats: clicks.length, first: Math.round(t[0] * 1000) / 1000, tempo: segs.filter(s => s.n > 2).map(({ t, bpm }) => ({ t, bpm })), perBar: down ? Math.round(clicks.length / down) : null };
}
async function analyse(id, APP) {
  const st = status(id); if (!st || st.missing || !st.audio) throw new Error('Kein Audio im Projekt');
  const file = resolveRel(entry(id), st.audio.file); if (!file) throw new Error('Audio nicht gefunden');
  const sr = 22050;
  const r = analyseBuffer(await decode(file, sr), sr);
  const stat = fs.statSync(file);
  // Tempo: @bpm aus dem Text gilt (Housi/TapTool), sonst die Messung; Housi kann es in der App umstellen
  const textBpm = st.text && st.text.bpm;
  const patch = { audio: { file: st.audio.file, ...r, bpm: textBpm || r.bpmMeasured, bpmSource: textBpm ? 'text' : 'messung', size: stat.size, measured: new Date().toISOString() } };
  // Click-Spur vorhanden: Tempokurve daraus (Phase C2); der Renderer nimmt dann jeden Klick als Schlag
  const click = clickRel(st);
  patch.click = click ? { file: click, ...(await analyseClick(resolveRel(entry(id), click))) } : null;
  writeProject(id, patch, APP);
  return status(id);
}
// Stems je Rolle für den Renderer (Phase C2): Drums, Snare, Effekt, Gesang, Bass, Gitarre
function stemPaths(id) {
  const st = status(id); if (!st || st.missing) return null;
  const out = {};
  for (const r of ['drums', 'snare', 'effekt', 'gesang', 'bass', 'gitarre']) { const l = st.audios.filter(f => st.roles[f] === r).map(f => mediaPath(id, f)).filter(Boolean); if (l.length) out[r] = l; }
  return Object.keys(out).length ? out : null;
}
function clickRel(st) { return st.audios.find(f => st.roles[f] === 'click') || null; }
// Phase E: Hintergrund und Tiefenkarte mit vollem Pfad (für den Renderer)
function layerPaths(id) {
  const st = status(id); if (!st || st.missing || !st.background) return {};
  const parts = Object.entries(st.bgParts || {}).map(([k, v]) => [k, { bg: mediaPath(id, v.bg), depth: v.depth ? mediaPath(id, v.depth) : null }]);
  return { bg: mediaPath(id, st.background), depth: st.depthMap ? mediaPath(id, st.depthMap) : null, ...(parts.length ? { bgParts: Object.fromEntries(parts) } : {}) };
}
function clickPath(id) { const st = status(id); const c = st && !st.missing ? clickRel(st) : null; return c ? mediaPath(id, c) : null; }
function setBpm(id, bpm, APP) {
  const st = status(id), v = Math.round(Number(bpm));
  if (!st || st.missing || !st.audio || !(v >= 40 && v <= 300)) throw new Error('Tempo ungültig');
  const proj = readProject(id);
  writeProject(id, { audio: { ...(proj.audio || { file: st.audio.file }), bpm: v, bpmSource: 'housi' } }, APP);
  return status(id);
}

// Datei sicher auflösen (Vorschaubilder, Videos, Öffnen); Haupt-Audio als absoluter Pfad (TapTool, Renderer)
function mediaPath(id, rel) { const e = entry(id); return e && resolveRel(e, rel); }
function audioPath(id) { const s = status(id); return s && s.audio ? mediaPath(id, s.audio.file) : null; }
function extraDirs(id) { const e = entry(id); return e ? (e.extra || []).map(x => x.dir) : []; }

module.exports = { importTargets, readLineText, saveLineText, layerPaths, stemPaths, setFx, FX_KINDS, clickPath, setup, list, status, add, remove, relink, migrate, fixNames, setName, setTextFile, textPath, addFolder, removeFolder, open, imageUse, setRole, setBgPart, setAudioRole, setBpm,
  importFiles, analyse, mediaPath, audioPath, extraDirs, dirOf, nameOf: id => { const e = entry(id); return e ? nameOf(e) : null; }, ROLES, EXT, kindOf };
