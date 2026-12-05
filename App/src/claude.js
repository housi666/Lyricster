// Lyricster · v0.3.7.0 · Build 64 · 2026-11-29
// Claude in der App (Phase D, Konzept.md Abschnitt 5 und 6, F8.1 Variante 1): Lyricster startet Housis installiertes,
// unverändertes Claude Code im Hintergrund (claude -p, stream-json) im Hauptordner des Songs. Angemeldet wird in
// Claude Code selbst («claude auth login»); Lyricster liest keine Zugangsdaten.
// Rechte: PreToolUse-Hook Tools/claude-hook.js (lesen nur in den Songordnern, schreiben nur Drehbuch und Zeilendatei mit
// Sicherung, kein Timing, keine Kommandozeile, kein Internet). Werkzeuge: Tools/claude-mcp.js (status, pruefbilder, render).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), http = require('http');
const { spawn, spawnSync } = require('child_process');

let C = null;      // { toolsRoot, nodeExe, userData, APP, prj, rnd, getSettings, saveSettings, notify }
const running = new Map();   // Projekt-ID -> Kindprozess
const approvals = new Map(); // Anfrage-ID -> { id, format, grund }
let api = null, apiPort = 0;
const TOKEN = crypto.randomBytes(24).toString('hex');

function setup(cfg) { C = cfg; startApi(); }

// ---------- Claude Code finden und prüfen ----------
function semverDesc(a, b) { const pa = a.split('.').map(Number), pb = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pb[i] || 0) - (pa[i] || 0); return 0; }
function candidates() {
  const out = [], s = C.getSettings();
  if (s.claudePath) out.push(s.claudePath);
  if (!C.packaged && process.env.LYR_CLAUDE) out.push(process.env.LYR_CLAUDE);           // nur beim Entwickeln (Test-Ersatz)
  try { const r = spawnSync('where.exe', ['claude'], { encoding: 'utf8', windowsHide: true }); (r.stdout || '').split(/\r?\n/).filter(Boolean).forEach(p => out.push(p.trim())); } catch (_) {}
  out.push(path.join(os.homedir(), '.local', 'bin', 'claude.exe'));
  // Claude Code, das die Claude-Desktop-App mitbringt: neueste Version
  const base = path.join(process.env.LOCALAPPDATA || '', 'Claude-Data');
  try {
    for (const d of fs.readdirSync(base)) {
      const cc = path.join(base, d, 'claude-code');
      if (!fs.existsSync(cc)) continue;
      for (const v of fs.readdirSync(cc).filter(x => /^\d+\.\d+\.\d+$/.test(x)).sort(semverDesc))
        for (const h of fs.readdirSync(path.join(cc, v))) { const exe = path.join(cc, v, h, 'claude.exe'); if (fs.existsSync(exe)) out.push(exe); }
    }
  } catch (_) {}
  out.push(path.join(process.env.APPDATA || '', 'npm', 'claude.cmd'));
  return [...new Set(out)].filter(p => p && fs.existsSync(p));
}
function findClaude() { return candidates()[0] || null; }
// Beim Entwickeln darf LYR_CLAUDE ein Test-Ersatz (.js) sein; er läuft mit dem Node von Electron
function launch(exe, args, opt) {
  if (/\.js$/i.test(exe)) return spawn(C.nodeExe, [exe, ...args], { ...opt, env: { ...(opt.env || process.env), ELECTRON_RUN_AS_NODE: '1' } });
  return spawn(exe, args, { ...opt, shell: /\.cmd$/i.test(exe) });
}
function run(exe, args) {
  return new Promise(res => {
    let out = '';
    const ch = launch(exe, args, { windowsHide: true });
    const t = setTimeout(() => { try { ch.kill(); } catch (_) {} }, 20000);
    ch.stdout.on('data', d => { out += d; });
    ch.on('error', () => { clearTimeout(t); res(''); });
    ch.on('close', () => { clearTimeout(t); res(out); });
  });
}
async function status() {
  const exe = findClaude();
  if (!exe) return { found: false };
  const [v, a] = await Promise.all([run(exe, ['--version']), run(exe, ['auth', 'status'])]);
  let auth = {}; try { auth = JSON.parse(a || '{}'); } catch (_) {}
  return { found: true, path: exe, version: v.trim().split(' ')[0], loggedIn: !!auth.loggedIn, method: auth.authMethod || null };
}
// Anmelden: Claude Code in einem eigenen Fenster («claude auth login»); Housi meldet sich im Browser selbst an
function login() {
  const exe = findClaude(); if (!exe) throw new Error('Claude Code nicht gefunden');
  spawn('cmd.exe', ['/c', 'start', 'Claude anmelden', exe, 'auth', 'login'], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
  return true;
}

// ---------- Verlauf pro Projekt (nur lokal, %APPDATA%\Lyricster\Chats) ----------
const chatFile = id => path.join(C.userData, 'Chats', id + '.json');
function history(id) { try { return JSON.parse(fs.readFileSync(chatFile(id), 'utf8')); } catch (_) { return { session: null, items: [] }; } }
function saveHistory(id, h) { fs.mkdirSync(path.dirname(chatFile(id)), { recursive: true }); h.items = h.items.slice(-400); fs.writeFileSync(chatFile(id), JSON.stringify(h, null, 1)); }
function push(id, item) { const h = history(id); item.time = new Date().toISOString(); h.items.push(item); saveHistory(id, h); C.notify({ id, item }); }
function reset(id) { stop(id); saveHistory(id, { session: null, items: [] }); return history(id); }

// ---------- Anweisungen für Claude ----------
function systemPrompt(s) {
  const fx = s.fx || {};
  return [
    'Du arbeitest in Lyricster, Housis App für Lyricvideos zu seinen eigenen Songs. Antworte auf Deutsch mit Schweizer Rechtschreibung (ss statt ß), kurz und konkret.',
    `Song: «${s.name}». Hauptordner (Arbeitsordner): ${s.dir}. Weitere Ordner (nur lesen): ${(s.folders || []).filter(f => !f.main).map(f => f.dir).join(', ') || 'keine'}.`,
    `Zeilendatei: ${s.text ? s.text.file : 'noch keine'} (eine Zeile = eine Einblendung, # = Songteil, Leerzeile = neue Strophe auf dem Textblatt; Kopfangaben @audio, @bpm, @datum, @stimmung, @kuenstler, @version X.Y: wenn du die Zeilendatei änderst, zähle die zweite Zahl von @version um 1 hoch, die erste bestimmt nur Housi; fehlt @version, setze @version 1.0). Timing: ${s.name}_Timing.json (${s.timing ? s.timing.done + ' von ' + s.timing.total + ' Zeilen getippt' : 'noch keins'}).`,
    `Effekt-Drehbuch: ${s.name}_Effekte.json. Felder: titel (Intro-Text), logo (true/false), hook (Wort der Hook-Zeilen), rot (Liste roter Akzentwörter), silben (Zeilen im Schluss Silbe für Silbe, Bindestrich trennt Silben), teile (Songteil-Name → Art: chorus, verse, break, clean, 2step, breakdown, schluss), stufen (Intensität je Art, z. B. {"chorus":[0.45,0.68,0.97]}, 0 bis 1.1), ereignisse (Effekte aus Stems an/aus), mittig (aktuelle Zeile in der Mitte), wortfuerwort ("auto", "aus" oder Liste von Songteilen), tiefe ({von, bis} oder false), schnitt ({"auto": true = Stille am Anfang und Ende abschneiden, "start"/"ende" in Sekunden oder null, "ein"/"aus" = Ein- und Ausblenden in Sekunden}; nur Entwurf und Video), atmo (Atmosphäre im Video mit Hintergrund, Arten nebel, glut, asche, regen, schnee, blaetter, kraehen, fledermaeuse, schatten, blitze (Blitze mit Aufleuchten des Himmels, am besten hinten), laser (Laserfächer, schwenken im Takt, am besten hinten), augen ("arten": Liste aus raubtier, daemon, spinne; "anzahl": "mehrere" oder "einzeln"; "farbe", "groesse" 40 bis 200), scheinwerfer (Lichtkegel von oben), farblicht (Farbflächen von unten, wechseln jeden Takt), strobo (Blitze aufs ganze Bild, sparsam), Audiovisualizer balken (unten, Bass bis Höhen), kreis (Ring um die Mitte, schlägt aus), welle (Schwingung als Linie); jede Art mit optional "farbe" (#rrggbb): {"<art>": {"an": true, "staerke": 0 bis 100, "lage": "hinten" (hinter dem Text), "mitte" (vor dem Text, hinter Bäumen und Figur der Tiefenkarte) oder "vorne" (über allem), "teile": [Songteile, leer = ganzer Song]}}; Glut, Krähen, Fledermäuse, Schatten und Blitze reagieren auf Drops, Laser auf den Takt; zurückhaltend dosieren, der Text muss lesbar bleiben). Aktuell: ${JSON.stringify({ titel: fx.titel, hook: fx.hook, rot: fx.rot, silben: fx.silben, teile: fx.teile, stufen: fx.stufen, ereignisse: fx.ereignisse, mittig: fx.mittig, wortfuerwort: fx.wortfuerwort, tiefe: fx.tiefe, atmo: fx.atmo, hintergrund: s.background, tiefenkarte: s.depthMap })}.`,
    'Die Effekte selbst (Pulsieren auf Kicks, Ruck auf Snares, Blitze, Glitch, Wort für Wort usw.) macht die Engine von Lyricster. Du wählst nur aus und stellst ein, und zwar ausschliesslich über das Drehbuch. Programmcode schreibst du nicht (Housi, F8.7).',
    'Du darfst: Dateien in den Ordnern des Songs lesen, das Drehbuch und die Zeilendatei ändern (Lyricster sichert vorher automatisch). Du darfst nicht: das Timing ändern (das macht Housi im TapTool; schlag Änderungen im Chat vor), andere Dateien schreiben, Befehle ausführen, ins Internet.',
    'Werkzeuge: mcp__lyricster__status (Stand des Songs), mcp__lyricster__pruefbilder (Standbilder zu Zeiten in Sekunden; danach mit Read anschauen, bevor du etwas über das Aussehen sagst), mcp__lyricster__render (Entwurf oder Final anfragen; Housi gibt im Chat frei).',
    'Stand der App (Phase E): Ist unter Bilder ein Hintergrund gewählt, rendert Lyricster das fertige Video: Hintergrund, darauf der Text mit echter Transparenz, darüber der Vordergrund aus der Tiefenkarte (Text hinter Strasse, Bäumen, Figur). Prüfbilder und Entwurf zeigen das auch. Die Textspur auf Schwarz für Magix gibt es nur noch als Notausgang. Hintergrund und Tiefenkarte wählt Housi selbst; die Tiefe stellst du im Drehbuch ein: tiefe {"von": 60, "bis": 76} (Prozent der Helligkeit der Tiefenkarte, höher = weniger verdeckt, nah beieinander = harte Kante) oder false. Regel: Zeilen höchstens anschneiden, nie ganz verdecken, ausser Nachbilder und Effekte. Prüf das mit Prüfbildern.',
    'Ablauf: Erst verstehen, was Housi will, dann das Drehbuch ändern, dann mit Prüfbildern kontrollieren, dann knapp berichten, was du geändert hast. Einen ganzen Render fragst du nur an, wenn Housi es will oder es zum Prüfen nötig ist, und sagst im Grund, was sich geändert hat.'
  ].join('\n');
}

// ---------- Ein Gespräch: claude -p mit stream-json ----------
function send(id, text) {
  if (running.has(id)) throw new Error('Claude arbeitet noch an der letzten Nachricht');
  const exe = findClaude(); if (!exe) throw new Error('Claude Code nicht gefunden. Ist die Claude-App oder Claude Code installiert?');
  const s = C.prj.status(id); if (!s || s.missing) throw new Error('Projekt nicht gefunden');
  const main = s.dir, extra = (s.folders || []).filter(f => !f.main && !f.missing).map(f => f.dir);
  const work = path.join(os.tmpdir(), 'lyricster-claude', id); fs.mkdirSync(work, { recursive: true });
  // Regeln für den Hook
  const rules = { main, read: [main, ...extra], write: [path.join(main, s.name + '_Effekte.json'), ...(s.text ? [path.join(main, s.text.file)] : [])] };
  const rulesFile = path.join(work, 'regeln.json'); fs.writeFileSync(rulesFile, JSON.stringify(rules));
  const hookJs = path.join(C.toolsRoot, 'Tools', 'claude-hook.js'), mcpJs = path.join(C.toolsRoot, 'Tools', 'claude-mcp.js');
  const fwd = p => p.replace(/\\/g, '/');
  const settings = { hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: `"${fwd(C.nodeExe)}" "${fwd(hookJs)}" "${fwd(rulesFile)}"`, timeout: 30 }] }] } };
  const mcpFile = path.join(work, 'mcp.json');
  fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { lyricster: { type: 'stdio', command: C.nodeExe, args: [mcpJs], env: { ELECTRON_RUN_AS_NODE: '1', LYR_API: 'http://127.0.0.1:' + apiPort, LYR_TOKEN: TOKEN, LYR_PROJECT: id } } } }));
  const h = history(id);
  const args = ['-p', text, '--output-format', 'stream-json', '--verbose',
    '--permission-mode', 'dontAsk',
    '--allowedTools', 'Read,Glob,Grep,Edit,Write,TodoWrite,ToolSearch,mcp__lyricster',
    '--disallowedTools', 'Bash,PowerShell,WebFetch,WebSearch,Task,Agent,NotebookEdit,Skill',
    '--setting-sources', '', '--settings', JSON.stringify(settings),
    '--mcp-config', mcpFile, '--strict-mcp-config',
    '--append-system-prompt', systemPrompt(s)];
  for (const d of extra) args.push('--add-dir', d);
  if (h.session) args.push('--resume', h.session);
  push(id, { role: 'user', text });
  const child = launch(exe, args, { cwd: main, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true });
  running.set(id, child);
  C.notify({ id, busy: true });
  let buf = '', err = '', gotResult = false;
  const onLine = line => {
    let m; try { m = JSON.parse(line); } catch (_) { return; }
    if (m.type === 'system' && m.subtype === 'init' && m.session_id) { const hh = history(id); hh.session = m.session_id; saveHistory(id, hh); }
    if (m.type === 'assistant' && m.message && Array.isArray(m.message.content)) {
      for (const c of m.message.content) {
        if (c.type === 'text' && c.text.trim() && !/^not logged in/i.test(c.text.trim())) push(id, { role: 'claude', text: c.text.trim() });
        if (c.type === 'tool_use') push(id, { role: 'tool', text: toolText(c.name, c.input || {}, s) });
      }
    }
    if (m.type === 'user' && m.message && Array.isArray(m.message.content)) {
      for (const c of m.message.content) if (c.type === 'tool_result' && c.is_error) push(id, { role: 'info', text: 'Abgelehnt: ' + String(Array.isArray(c.content) ? c.content.map(x => x.text || '').join(' ') : c.content || '').slice(0, 300) });
    }
    if (m.type === 'result') {
      gotResult = true;
      if (m.session_id) { const hh = history(id); hh.session = m.session_id; saveHistory(id, hh); }
      if (m.is_error) push(id, { role: 'info', text: /not logged in|login/i.test(String(m.result)) ? 'Claude Code ist nicht angemeldet. Klick auf «Bei Claude anmelden».' : 'Fehler: ' + String(m.result || m.subtype || '').slice(0, 300), login: /not logged in|login/i.test(String(m.result)) });
    }
  };
  child.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i).trim()); buf = buf.slice(i + 1); } });
  child.stderr.on('data', d => { err = (err + d).slice(-3000); });
  child.on('error', e => push(id, { role: 'info', text: 'Claude Code liess sich nicht starten: ' + e.message }));
  child.on('close', code => {
    running.delete(id);
    if (buf.trim()) onLine(buf.trim());
    if (!gotResult && code !== 0 && !child.cancelled) push(id, { role: 'info', text: 'Claude Code beendet mit Code ' + code + (err ? ': ' + err.trim().split('\n').pop().slice(0, 200) : '') });
    if (child.cancelled) push(id, { role: 'info', text: 'Abgebrochen' });
    C.notify({ id, busy: false, status: C.prj.status(id) });
  });
  return true;
}
function stop(id) { const ch = running.get(id); if (!ch) return false; ch.cancelled = true; spawnSync('taskkill', ['/pid', String(ch.pid), '/T', '/F'], { windowsHide: true }); return true; }
function busy(id) { return running.has(id); }
// Werkzeug-Aufruf in Worten für den Verlauf
function toolText(name, inp, s) {
  const short = p => { const r = path.relative(s.dir, path.resolve(String(p || ''))); return r && !r.startsWith('..') && !path.isAbsolute(r) ? r : String(p || ''); };
  if (name === 'Read') return 'liest ' + short(inp.file_path);
  if (name === 'Edit' || name === 'Write' || name === 'MultiEdit') return 'ändert ' + short(inp.file_path);
  if (name === 'Glob' || name === 'Grep') return 'sucht ' + (inp.pattern || '');
  if (name === 'mcp__lyricster__pruefbilder') return 'macht Prüfbilder bei ' + (inp.zeiten || []).join(', ') + ' s';
  if (name === 'mcp__lyricster__status') return 'liest den Stand des Songs';
  if (name === 'mcp__lyricster__render') return 'fragt ' + (inp.format === 'final' ? 'Final 4K60' : 'Entwurf') + ' an';
  if (name === 'TodoWrite') return 'plant die Schritte';
  return name;
}

// ---------- Schnittstelle für die Werkzeuge (nur 127.0.0.1, mit Schlüssel) ----------
function startApi() {
  api = http.createServer((req, res) => {
    const reply = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.method !== 'POST' || req.headers['x-lyricster'] !== TOKEN || req.headers.origin) return reply({ ok: false, error: 'verboten' }, 403);
    let body = ''; req.setEncoding('utf8'); req.on('data', d => { body += d; });
    req.on('end', async () => {
      let b = {}; try { b = JSON.parse(body); } catch (_) { return reply({ ok: false, error: 'ungültig' }, 400); }
      try { reply({ ok: true, data: await tool(req.url.replace(/^\/claude\//, ''), b) }); } catch (e) { reply({ ok: false, error: e.message }); }
    });
  });
  api.listen(0, '127.0.0.1', () => { apiPort = api.address().port; });
}
async function tool(name, b) {
  const id = b.project, s = C.prj.status(id); if (!s || s.missing) throw new Error('Projekt nicht gefunden');
  if (name === 'status') {
    return { song: s.name, hauptordner: s.dir, zeilendatei: s.text, timing: s.timing, master: s.audio && { datei: s.audio.file, laenge_s: s.audio.duration, bpm: s.audio.bpm },
      spuren: s.audios.map(f => ({ datei: f, rolle: s.roles[f] })), tempo_aus_click: s.click && s.click.tempo, drehbuch: s.fx, renders: (s.renders || []).map(r => r.file), pruefbilder: s.checks };
  }
  if (name === 'pruefbilder') {
    const t = (Array.isArray(b.zeiten) ? b.zeiten : []).map(Number).filter(x => x >= 0 && x < 3600).slice(0, 8);
    if (!t.length) throw new Error('Bitte Zeiten in Sekunden angeben');
    if (!s.timing || !s.timing.done) throw new Error('Noch keine getippte Zeile');
    const job = C.rnd.add({ projectId: id, name: s.name, dir: s.dir, audio: C.prj.audioPath(id), click: C.prj.clickPath(id), stems: C.prj.stemPaths(id), kind: 'frames', times: t, ...C.prj.layerPaths(id) });
    const done = await new Promise(resolve => { const iv = setInterval(() => { const j = C.rnd.state().jobs.find(x => x.id === job.id); if (j && j.state !== 'läuft' && j.state !== 'wartet') { clearInterval(iv); resolve(j); } }, 500); });
    if (done.state !== 'fertig') throw new Error('Prüfbilder: ' + done.message);
    const files = t.map(x => path.join(s.dir, 'Render', 'Pruefbilder', `bild_${x.toFixed(2).padStart(7, '0')}.png`)).filter(f => fs.existsSync(f));
    push(id, { role: 'images', text: 'Prüfbilder bei ' + t.join(', ') + ' s', images: files.map(f => path.relative(s.dir, f).split(path.sep).join('/')) });
    return 'Fertig. Schau die Bilder mit Read an:\n' + files.join('\n');
  }
  if (name === 'render') {
    const format = b.format === 'final' ? 'final' : 'entwurf', req = crypto.randomBytes(6).toString('hex');
    approvals.set(req, { id, format, grund: String(b.grund || '').slice(0, 400) });
    push(id, { role: 'approval', req, format, text: String(b.grund || '').slice(0, 400), state: 'offen' });
    return 'Anfrage an Housi gestellt (' + (format === 'final' ? 'Final 4K60' : 'Entwurf 720p') + '). Er gibt im Chat frei; der Render läuft dann in Lyricster. Warte nicht darauf.';
  }
  throw new Error('Unbekanntes Werkzeug');
}
// Housi gibt eine Render-Anfrage frei oder lehnt sie ab
function decide(id, req, ok) {
  const a = approvals.get(req); if (!a || a.id !== id) throw new Error('Anfrage nicht mehr offen');
  approvals.delete(req);
  const h = history(id); const it = h.items.find(x => x.role === 'approval' && x.req === req); if (it) it.state = ok ? 'freigegeben' : 'abgelehnt'; saveHistory(id, h);
  if (ok) {
    const s = C.prj.status(id);
    C.rnd.add({ projectId: id, name: s.name, dir: s.dir, audio: C.prj.audioPath(id), click: C.prj.clickPath(id), stems: C.prj.stemPaths(id), kind: 'full', format: a.format, ...C.prj.layerPaths(id) });
    push(id, { role: 'info', text: (a.format === 'final' ? 'Final 4K60' : 'Entwurf 720p') + ' freigegeben, Render läuft' });
  } else push(id, { role: 'info', text: 'Render abgelehnt' });
  return history(id);
}

function stopAll() { for (const id of [...running.keys()]) stop(id); }
module.exports = { stopAll, setup, status, login, send, stop, busy, history, reset, decide };
