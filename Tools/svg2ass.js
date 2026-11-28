// Lyricster · SVG nach ASS · v0.2.0.0 · Build 22 · 28.11.2026
// Liest den sichtbaren Pfad einer (Inkscape-)SVG und macht daraus eine ASS-Zeichnung (m/l/b) im Bereich 0..w, 0..h.
// Unterstützt Pfadbefehle M m L l H h V v C c Z z und ein translate() auf der Gruppe.
'use strict';
const fs = require('fs');

function svgToAss(file, targetW = 1000) {
  const s = fs.readFileSync(file, 'utf8');
  // erste Gruppe, die nicht ausgeblendet ist
  const groups = [...s.matchAll(/<g([\s\S]*?)>([\s\S]*?)<\/g>/g)].filter(g => !/display:none/.test(g[1]));
  if (!groups.length) throw new Error('Keine sichtbare Gruppe in ' + file);
  const g = groups[0], tr = (g[1].match(/translate\(\s*([-\d.e]+)[ ,]+([-\d.e]+)\s*\)/) || [0, 0, 0]).slice(1).map(Number);
  const paths = [...g[2].matchAll(/<path([\s\S]*?)\/>/g)].map(m => (m[1].match(/\sd="([^"]*)"/) || [])[1]).filter(Boolean);
  const subs = [];  // Liste von Unterpfaden: [{cmd:'m'|'l'|'b', pts:[x,y,...]}]
  for (const d of paths) {
    const tok = d.match(/[MmLlHhVvCcZz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g);
    let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cur = null;
    const num = () => Number(tok[i++]);
    while (i < tok.length) {
      if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
      const rel = cmd === cmd.toLowerCase();
      switch (cmd.toLowerCase()) {
        case 'm': { const nx = num(), ny = num(); x = rel ? x + nx : nx; y = rel ? y + ny : ny; sx = x; sy = y; cur = [{ c: 'm', p: [x, y] }]; subs.push(cur); cmd = rel ? 'l' : 'L'; break; }
        case 'l': { const nx = num(), ny = num(); x = rel ? x + nx : nx; y = rel ? y + ny : ny; cur.push({ c: 'l', p: [x, y] }); break; }
        case 'h': { const nx = num(); x = rel ? x + nx : nx; cur.push({ c: 'l', p: [x, y] }); break; }
        case 'v': { const ny = num(); y = rel ? y + ny : ny; cur.push({ c: 'l', p: [x, y] }); break; }
        case 'c': {
          const a = [num(), num(), num(), num(), num(), num()];
          const p = rel ? [x + a[0], y + a[1], x + a[2], y + a[3], x + a[4], y + a[5]] : a;
          cur.push({ c: 'b', p }); x = p[4]; y = p[5]; break;
        }
        case 'z': x = sx; y = sy; break;
        default: throw new Error('Pfadbefehl nicht unterstützt: ' + cmd);
      }
    }
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const sp of subs) for (const s of sp) for (let k = 0; k < s.p.length; k += 2) {
    x0 = Math.min(x0, s.p[k]); x1 = Math.max(x1, s.p[k]); y0 = Math.min(y0, s.p[k + 1]); y1 = Math.max(y1, s.p[k + 1]);
  }
  // libass richtet Zeichnungen ab 0,0 aus: darum auf 0..w, 0..h schieben (mit \an5 sitzt die Mitte dann auf \pos)
  const w = x1 - x0, h = y1 - y0, k = targetW / w, cx = x0, cy = y0;
  const f = (v, c) => (Math.round((v - c) * k * 10) / 10).toString();
  const out = subs.map(sp => sp.map(s => s.c + ' ' + s.p.map((v, j) => f(v, j % 2 ? cy : cx)).join(' ')).join(' ')).join(' ');
  return { drawing: out, w: targetW, h: h * k, translate: tr };
}
module.exports = { svgToAss };
