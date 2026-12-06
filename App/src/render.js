// Lyricster · v0.2.10.0 · Build 54 · 2026-11-29
// Render-Warteschlange (Phase C): startet Tools/render.js mit dem Node der App, liest den Fortschritt, bricht ab,
// prüft das Ergebnis (Bildanzahl, Länge, Schwarz auf Y=16). Ein Auftrag nach dem anderen.
'use strict';
const fs = require('fs'), path = require('path'), { spawn, spawnSync } = require('child_process');

let CFG = null;          // { renderJs, ffmpeg, build, toolsRoot }
let notify = () => {};
const jobs = [];          // { id, projectId, name, dir, kind, times, state, ... }
let seq = 0, child = null;

function setup(cfg, onChange) { CFG = cfg; notify = onChange || notify; }
const pub = j => ({ id: j.id, projectId: j.projectId, name: j.name, kind: j.kind, format: j.format, title: j.title, opts: j.opts, seite: j.seite, inhalt: j.inhalt, ton: j.ton, state: j.state, label: j.label, frac: j.frac, eta: j.eta,
  speed: j.speed, message: j.message, files: j.files, check: j.check, started: j.started, ended: j.ended });
function state() { return { busy: !!child, jobs: jobs.slice(-12).map(pub) }; }
function emit() { notify(state()); }

function add(job) {
  const j = { id: ++seq, state: 'wartet', frac: 0, message: 'wartet', ...job };
  jobs.push(j); emit(); next();
  return pub(j);
}
function cancel(id) {
  const j = jobs.find(x => x.id === id); if (!j) return false;
  if (j.state === 'wartet') { j.state = 'abgebrochen'; j.message = 'abgebrochen'; emit(); return true; }
  if (j.state === 'läuft' && child) {
    j.cancelled = true;
    // ganzen Prozessbaum beenden (render.js und das ffmpeg darunter)
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    return true;
  }
  return false;
}
function busy() { return !!child; }

function next() {
  if (child) return;
  const j = jobs.find(x => x.state === 'wartet'); if (!j) return;
  const args = [CFG.renderJs, '--dir', j.dir, '--name', j.name];
  if (j.audio) args.push('--audio', j.audio);
  if (j.click) args.push('--click', j.click);
  if (j.stems) args.push('--stems', JSON.stringify(j.stems));
  if (j.bg) args.push('--bg', j.bg);                 // Phase E: fertiges Video mit Hintergrund
  if (j.bg && j.depth) args.push('--depth', j.depth);
  if (j.bg && j.bgParts) args.push('--bgteile', JSON.stringify(j.bgParts));   // Build 87: Hintergrund pro Songteil
  if (j.kind === 'frames') args.push('--frames', j.times.join(','));
  else {
    args.push('--build', 'B' + CFG.build, '--format', j.format === 'textspur' ? 'textspur' : 'video');
    if (j.inhalt) args.push('--inhalt', j.inhalt, '--ton', j.ton ? 'an' : 'aus');   // Build 98: nur Text / Text + Atmosphäre / mit Hintergrund, Ton wahlweise
    const o = j.opts || {};   // Build 97: Format und Auflösung aus dem Render-Fenster
    if (o.res) args.push('--res', String(o.res)); if (o.fps) args.push('--fps', String(o.fps)); if (o.codec) args.push('--codec', o.codec); if (o.qualitaet) args.push('--qualitaet', o.qualitaet);
  }
  if (j.logo) args.push('--logo', j.logo);
  if (j.seite === 'hoch') args.push('--seite', 'hoch');   // Build 98: Hochformat 9:16   // Build 97: eigenes Logo oder «aus»
  j.state = 'läuft'; j.started = Date.now(); j.message = 'Effektdatei wird berechnet …'; j.label = 'Effekte'; emit();
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', LYR_FFMPEG: CFG.ffmpeg, LYR_PROGRESS: '1' };
  child = spawn(process.execPath, args, { cwd: CFG.toolsRoot, env, windowsHide: true });
  let buf = '', log = '';
  const onLine = line => {
    if (line.startsWith('@@progress ')) {
      const [, label, t, tot, speed] = line.split(' ');
      const p = Math.min(1, Number(t) / Math.max(0.01, Number(tot)));
      if (!isFinite(p)) return;   // ffmpeg meldet am Anfang time=N/A
      // Anteile: Textspur 4K60 ist der grösste Teil, Vorschau danach, Prüfbilder einzeln
      j.frac = j.kind === 'frames' ? j.frac : label === 'Ton' || label === 'Zusammensetzen' ? 0.9 + 0.1 * p : 0.04 + 0.86 * p;
      j.label = label === 'Ton' ? 'Ton' : label === 'Zusammensetzen' ? 'Zusammensetzen' : j.title || label;
      j.speed = speed;
      const el = (Date.now() - j.started) / 1000;
      j.eta = j.frac > 0.06 ? Math.max(0, el / j.frac - el) : null;
      j.message = j.label + ' · ' + Math.round(j.frac * 100) + ' %';
      emit();
    } else if (line.startsWith('@@parts ')) {
      try { j.parts = JSON.parse(line.slice(8)); } catch (_) {}   // Stücke beim gleichzeitigen Rendern (Build 76)
    } else if (line.startsWith('@@files ')) {
      try { j.files = JSON.parse(line.slice(8)); } catch (_) {}
    } else if (line.trim()) {
      log = (log + line + '\n').slice(-4000);
      if (/^Effektdatei:/.test(line)) { j.message = line.trim(); j.frac = Math.max(j.frac, 0.04); emit(); }
    }
  };
  child.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i).replace(/\r$/, '')); buf = buf.slice(i + 1); } });
  child.stderr.on('data', d => { log = (log + d).slice(-4000); });
  child.on('close', code => {
    child = null;
    j.ended = Date.now();
    if (j.cancelled) {
      j.state = 'abgebrochen'; j.message = 'abgebrochen';
      // Angefangene Dateien dieses Auftrags entfernen (die Namen waren neu, es gab sie vorher nicht)
      if (j.files) for (const f of [j.files.master, j.files.preview, ...(j.parts || []), j.files.master + '.liste.txt'].filter(Boolean)) { try { fs.rmSync(path.join(j.dir, 'Render', f), { force: true }); } catch (_) {} }
    } else if (code === 0) {
      j.state = 'fertig'; j.frac = 1;
      j.message = j.kind === 'frames' ? j.times.length + ' Prüfbild(er) fertig' : 'Fertig, wird geprüft …';
      if (j.kind === 'full' && j.files) { emit(); try { j.check = check(path.join(j.dir, 'Render', j.files.master), j.files.fps || 60, !!j.files.video); j.message = j.check.ok ? 'Fertig und geprüft' : 'Fertig, Prüfung mit Hinweisen'; } catch (e) { j.message = 'Fertig, Prüfung ging nicht: ' + e.message; } }
    } else {
      // die eigentliche Meldung zeigen, nicht die technischen Zeilen darunter (at …, Node.js …, ^)
      const useful = log.split('\n').map(x => x.trim()).filter(x => x && !/^(at |Node\.js|\^|\w:\\.*:\d+$|\[)/.test(x) && !/^\s*if \(/.test(x));
      const msg = (useful.find(x => /^Error: /.test(x)) || useful.pop() || 'Code ' + code).replace(/^Error: /, '');
      j.state = 'fehler'; j.message = 'Fehler: ' + msg;
    }
    emit(); next();
  });
}

// Prüfung nach dem Render: Bildanzahl, Länge, Schwarz im ersten Bild auf Y=16 (Studio-Pegel, BT.709)
// video = mit Hintergrund (Phase E): dort gibt es kein reines Schwarz zu prüfen
function check(file, fps, video) {
  const r = spawnSync(CFG.ffmpeg, ['-hide_banner', '-i', file, '-map', '0:v:0', '-c', 'copy', '-f', 'null', '-'], { windowsHide: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const err = r.stderr || '';
  const dm = err.match(/Duration: (\d+):(\d+):([\d.]+)/), fm = [...err.matchAll(/frame=\s*(\d+)/g)].pop();
  const duration = dm ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : null;
  const frames = fm ? Number(fm[1]) : null;
  const y = spawnSync(CFG.ffmpeg, ['-hide_banner', '-i', file, '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YMAX', '-frames:v', '1', '-f', 'null', '-'], { windowsHide: true, encoding: 'utf8' });
  const ymax = Number(((y.stderr || '').match(/YMAX=(\d+)/) || [])[1]);
  const y2 = spawnSync(CFG.ffmpeg, ['-hide_banner', '-i', file, '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YMIN', '-frames:v', '1', '-f', 'null', '-'], { windowsHide: true, encoding: 'utf8' });
  const ymin = Number(((y2.stderr || '').match(/YMIN=(\d+)/) || [])[1]);
  const expect = duration ? Math.round(duration * fps) : null;
  const okFrames = frames && expect ? Math.abs(frames - expect) <= 1 : false;
  const okBlack = video || (ymin === 16 && ymax === 16);
  return { ok: okFrames && okBlack, video: !!video, frames, expectFrames: expect, duration, ymin, ymax, size: fs.statSync(file).size };
}

module.exports = { setup, add, cancel, state, busy };
