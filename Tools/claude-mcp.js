// Lyricster · v0.2.9.0 · Build 51 · 2026-11-29
// Werkzeuge der App für Claude (MCP-Server über stdin/stdout, Phase D). Claude Code startet ihn über --mcp-config.
// Die Werkzeuge rufen die laufende Lyricster-App über 127.0.0.1 mit einem Schlüssel auf (LYR_API, LYR_TOKEN, LYR_PROJECT).
//   status        Stand des Songs: Text, Timing, Audio und Rollen, Tempo, Drehbuch, Renders
//   pruefbilder   Prüfbilder zu Zeiten in Sekunden machen; liefert die PNG-Pfade (mit Read ansehen)
//   render        Entwurf oder Final anfragen; Housi gibt im Chat frei, erst dann wird gerendert
'use strict';
const http = require('http');
const API = process.env.LYR_API, TOKEN = process.env.LYR_TOKEN, PROJECT = process.env.LYR_PROJECT;

const TOOLS = [
  { name: 'status', description: 'Stand des Songs in Lyricster: Zeilen, Songteile, Timing, Audio und Rollen der Spuren, Tempo und Tempowechsel, Effekt-Drehbuch, vorhandene Renders und Prüfbilder.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'pruefbilder', description: 'Macht Prüfbilder (Standbilder der Textspur, 1280x720) zu den angegebenen Zeiten in Sekunden und wartet, bis sie fertig sind. Gibt die Dateipfade zurück; schau sie mit dem Read-Werkzeug an. Höchstens 8 Zeiten pro Aufruf.',
    inputSchema: { type: 'object', properties: { zeiten: { type: 'array', items: { type: 'number' }, minItems: 1, maxItems: 8, description: 'Zeiten in Sekunden, z. B. [20, 75.5]' } }, required: ['zeiten'], additionalProperties: false } },
  { name: 'render', description: 'Fragt einen ganzen Render an. format "entwurf" = 720p30 mit Ton (2 bis 3 Minuten), "final" = 4K60 und Vorschau (rund 30 Minuten). Housi muss im Chat freigeben; erst dann startet der Render. Sag im Feld grund kurz, was sich seit dem letzten Render geändert hat.',
    inputSchema: { type: 'object', properties: { format: { type: 'string', enum: ['entwurf', 'final'] }, grund: { type: 'string' } }, required: ['format', 'grund'], additionalProperties: false } }
];

function callApp(what, body) {
  return new Promise((resolve) => {
    const data = JSON.stringify({ project: PROJECT, ...body });
    const u = new URL(API + '/claude/' + what);
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname, method: 'POST', headers: { 'content-type': 'application/json', 'x-lyricster': TOKEN, 'content-length': Buffer.byteLength(data) }, timeout: 15 * 60 * 1000 }, res => {
      let s = ''; res.setEncoding('utf8'); res.on('data', d => { s += d; }); res.on('end', () => { try { resolve(JSON.parse(s)); } catch (_) { resolve({ ok: false, error: 'Antwort der App nicht lesbar' }); } });
    });
    req.on('error', e => resolve({ ok: false, error: 'Lyricster-App nicht erreichbar: ' + e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'Zeitüberschreitung' }); });
    req.end(data);
  });
}

const send = m => process.stdout.write(JSON.stringify(m) + '\n');
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', async d => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let msg; try { msg = JSON.parse(line); } catch (_) { continue; }
    handle(msg);
  }
});
async function handle(msg) {
  const { id, method, params } = msg;
  if (id === undefined) return;   // Benachrichtigung (z. B. notifications/initialized)
  if (method === 'initialize') return send({ jsonrpc: '2.0', id, result: { protocolVersion: (params && params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'lyricster', version: '0.2.9.0' } } });
  if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
  if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
  if (method === 'tools/call') {
    const name = params && params.name, args = (params && params.arguments) || {};
    if (!TOOLS.some(t => t.name === name)) return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Unbekanntes Werkzeug' }], isError: true } });
    const r = await callApp(name, args);
    const text = r.ok ? (typeof r.data === 'string' ? r.data : JSON.stringify(r.data, null, 1)) : 'Fehler: ' + r.error;
    return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError: !r.ok } });
  }
  send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Methode unbekannt: ' + method } });
}
