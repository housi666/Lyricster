// Lyricster · v0.2.9.2 · Build 53 · 2026-11-29
// PreToolUse-Hook für Claude in der App (Phase D, Konzept.md Abschnitt 6). Claude Code ruft ihn vor jedem Werkzeug auf.
// Regeln: lesen nur in den Ordnern des Songs; schreiben nur Drehbuch und Zeilendatei (vorher Sicherung);
// Timing, Projektdatei, Audio, Renders nie; keine Kommandozeile, kein Internet, keine Unteragenten.
// Aufruf: <Lyricster.exe mit ELECTRON_RUN_AS_NODE=1> claude-hook.js <regeln.json>   (Eingabe: JSON auf stdin)
'use strict';
const fs = require('fs'), path = require('path');

const rules = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const norm = p => path.resolve(String(p || '')).toLowerCase();
const inside = (p, dir) => { const a = norm(p), d = norm(dir); return a === d || a.startsWith(d + path.sep); };
const readable = p => rules.read.some(d => inside(p, d));
const writable = p => rules.write.map(norm).includes(norm(p));

function answer(decision, reason) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason } }));
  process.exit(0);
}

let raw = '';
process.stdin.on('data', d => { raw += d; });
process.stdin.on('end', () => {
  let ev = {}; try { ev = JSON.parse(raw); } catch (_) { answer('deny', 'Lyricster: Anfrage nicht lesbar'); }
  const tool = ev.tool_name || '', inp = ev.tool_input || {}, cwd = ev.cwd || rules.main;
  const abs = p => path.isAbsolute(String(p)) ? p : path.join(cwd, String(p));

  if (tool.startsWith('mcp__lyricster__')) return answer('allow', 'Lyricster-Werkzeug');
  if (tool === 'TodoWrite' || tool === 'TaskCreate' || tool === 'TaskUpdate' || tool === 'TaskList') return answer('allow', 'Notizliste');
  // ToolSearch lädt nur die Beschreibung von Werkzeugen (z. B. die Lyricster-Werkzeuge), es tut selbst nichts
  if (tool === 'ToolSearch') return answer('allow', 'Werkzeuge nachladen');

  if (tool === 'Read' || tool === 'NotebookRead') {
    const p = abs(inp.file_path || inp.notebook_path);
    return readable(p) ? answer('allow', 'liegt im Songordner') : answer('deny', 'Lyricster: Claude darf nur in den Ordnern dieses Songs lesen');
  }
  if (tool === 'Glob' || tool === 'Grep' || tool === 'LS') {
    const p = abs(inp.path || cwd);
    if (/(^|[\\/])\.\.([\\/]|$)/.test(String(inp.pattern || '') + ' ' + String(inp.glob || ''))) return answer('deny', 'Lyricster: Suchmuster mit .. sind nicht erlaubt');
    if (inp.pattern && path.isAbsolute(String(inp.pattern)) && !readable(inp.pattern)) return answer('deny', 'Lyricster: nur in den Ordnern dieses Songs suchen');
    return readable(p) ? answer('allow', 'liegt im Songordner') : answer('deny', 'Lyricster: Claude darf nur in den Ordnern dieses Songs suchen');
  }
  if (tool === 'Edit' || tool === 'Write' || tool === 'MultiEdit') {
    const p = abs(inp.file_path);
    if (/_timing\.json$/i.test(p)) return answer('deny', 'Lyricster: Das Timing ändert Housi selbst im TapTool. Schlag ihm die Änderung im Chat vor.');
    if (!writable(p)) return answer('deny', 'Lyricster: Claude darf nur das Drehbuch (' + path.basename(rules.write[0] || '') + ') und die Zeilendatei ändern');
    // Sicherung vor dem Schreiben (Sicherung/ im Hauptordner)
    try {
      if (fs.existsSync(p)) {
        const dir = path.join(rules.main, 'Sicherung'); fs.mkdirSync(dir, { recursive: true });
        const ext = path.extname(p), stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        fs.copyFileSync(p, path.join(dir, path.basename(p, ext) + '_vorClaude_' + stamp + ext));
      }
    } catch (e) { return answer('deny', 'Lyricster: Sicherung ging nicht (' + e.message + '), deshalb nicht geschrieben'); }
    return answer('allow', 'Drehbuch oder Zeilendatei, gesichert');
  }
  // alles andere: Kommandozeile, Internet, Unteragenten, Skills …
  answer('deny', 'Lyricster: Dieses Werkzeug ist in der App nicht erlaubt (' + tool + ')');
});
