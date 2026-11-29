// Lyricster · v0.3.5.0 · Build 62 · 2026-11-29
// Schreibwerkzeug für Songtexte (Housi 29.11.2026): eine Datei für Video und Textblatt. Lesen der Zeilendatei,
// Reparatur zusammengewürfelter Notizen, Import (TXT, DOCX, PDF über pdf.js) und Export als DOCX und PDF im Layout
// von Housis Textblatt (Vorlage «Housi - Scheissegal.pdf», 04.07.2026): Kopf mit Titel und Datum auf jeder Seite,
// auf Seite 1 bpm (Mitte) und Stimmung (rechts), Songteile fett ohne Nummer, Text eingerückt, Leerzeile zwischen Strophen,
// Seitenzahl unten rechts. Schrift Arial 11 pt, A4, Ränder 2,54 cm.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');

// ---------- Zeilendatei lesen ----------
// Kopfangaben: @audio, @bpm, @datum, @stimmung, @kuenstler (weitere @-Zeilen bleiben erhalten). // = Kommentar. # = Songteil.
// Leerzeile = neue Strophe (für das Textblatt; im Video ohne Bedeutung).
function parse(text) {
  const meta = {}, blocks = []; let cur = null, stanza = null;
  const newBlock = name => { cur = { section: name, stanzas: [] }; blocks.push(cur); stanza = null; };
  for (const raw of String(text || '').replace(/^﻿/, '').split(/\r?\n/)) {
    const l = raw.trim();
    if (l.startsWith('//')) continue;
    if (l.startsWith('@')) { const m = /^@(\w+)\s*(.*)$/.exec(l); if (m) meta[m[1].toLowerCase()] = m[2].trim(); continue; }
    if (l.startsWith('#')) { newBlock(l.slice(1).trim()); continue; }
    if (!l) { stanza = null; continue; }
    if (!cur) newBlock(null);
    if (!stanza) { stanza = []; cur.stanzas.push(stanza); }
    stanza.push(l);
  }
  return { meta, blocks };
}
const sectionTitle = s => String(s || '').replace(/\s+\d+$/, '').trim();   // «Chorus 2» → «Chorus», «2Step» bleibt
const typo = s => String(s).replace(/'/g, '’');                       // im Textblatt typografischer Apostroph
const today = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`; };
function sheetInfo(text, song) {
  const p = parse(text), m = p.meta;
  return { ...p, title: `${m.kuenstler || 'Housi'} - ${m.titel || song}`, date: m.datum || today(), bpm: m.bpm ? `${m.bpm} bpm` : '', tuning: m.stimmung || '', version: m.version ? 'Version ' + m.version : '' };
}

// ---------- Version des Songtexts (Housi 29.11.2026, Abweichung vom Regelwerk: zwei Zahlen) ----------
// @version X.Y: X bestimmt Housi; Y zählt Lyricster bei jeder Änderung hoch. Ändert Housi X, beginnt Y wieder bei 0.
// Ohne Version beginnt es bei 1.0. Gleiche Regel im TapTool (Tools/server.js).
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

// ---------- Reparatur ----------
const SECTION_WORDS = ['intro', 'verse', 'vers', 'strophe', 'pre-chorus', 'prechorus', 'pre chorus', 'chorus', 'refrain', 'hook', 'bridge', 'brücke', 'breakdown', 'break',
  'interlude', 'zwischenteil', 'solo', 'clean', '2step', 'outro', 'schluss', 'ende', 'end'];
const CANON = { vers: 'Verse', verse: 'Verse', strophe: 'Verse', 'pre chorus': 'Pre-Chorus', prechorus: 'Pre-Chorus', 'pre-chorus': 'Pre-Chorus', refrain: 'Chorus', chorus: 'Chorus',
  'brücke': 'Bridge', ende: 'Schluss', end: 'Schluss', zwischenteil: 'Interlude' };
// «[Chorus 2]», «CHORUS:», «Refrain», «# Verse», «Strophe 1 –» → Songteil
function sectionOf(line) {
  const s = line.replace(/^#\s*/, '').replace(/^[\[(]\s*/, '').replace(/\s*[\])]\s*$/, '').replace(/\s*[:\-–—.]+\s*$/, '').trim();
  const m = /^([a-zäöü0-9 \-]+?)\s*(\d+)?$/i.exec(s); if (!m) return null;
  const w = m[1].trim().toLowerCase(); if (!SECTION_WORDS.includes(w)) return null;
  const name = CANON[w] || (w === '2step' ? '2Step' : w.charAt(0).toUpperCase() + w.slice(1));
  return { name, num: m[2] ? Number(m[2]) : null };
}
const CHORD = /^(?:[A-H](?:#|b)?(?:m|maj|min|dim|aug|sus|add)?\d{0,2}(?:sus\d|add\d|maj\d)?(?:\/[A-H](?:#|b)?)?|N\.C\.|\||x\d|\d+x)$/;
const isChordLine = l => { const t = l.split(/\s+/).filter(Boolean); return t.length > 0 && t.every(x => CHORD.test(x)); };
// Liefert {text, changes:[…]}: der reparierte Text als Zeilendatei und was geändert wurde
function repair(raw, opts = {}) {
  const ch = []; const note = s => { if (!ch.includes(s)) ch.push(s); };
  let lines = String(raw || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n');
  const meta = {}, out = [], counts = {};
  let bullets = 0, chords = 0, apos = 0, secs = 0, repeats = 0, spaces = 0, junk = 0;
  for (let l of lines) {
    const t0 = l;
    l = l.replace(/\t/g, ' ').replace(/[ ]{2,}/g, ' ').trim();
    if (l !== t0.trim()) spaces++;
    if (!l) { out.push(''); continue; }
    if (l.startsWith('//')) { out.push(l); continue; }
    if (/^@\w+/.test(l)) { const m = /^@(\w+)\s*(.*)$/.exec(l); meta[m[1].toLowerCase()] = m[2].trim(); continue; }
    // Kopfangaben aus Notizen: «160 bpm», «Dropped-A», «04.07.2026»
    const bp = /^(\d{2,3})\s*bpm$/i.exec(l); if (bp) { if (!meta.bpm) meta.bpm = bp[1]; note('Tempo als @bpm übernommen'); continue; }
    if (/^(drop(ped)?[- ]?[a-h][#b]?|[a-h][#b]?[- ]standard|standard|half[- ]step down|e[- ]?standard)$/i.test(l)) { if (!meta.stimmung) meta.stimmung = l; note('Stimmung als @stimmung übernommen'); continue; }
    const dt = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(l); if (dt) { if (!meta.datum) meta.datum = `${dt[1].padStart(2, '0')}.${dt[2].padStart(2, '0')}.${dt[3]}`; note('Datum als @datum übernommen'); continue; }
    // Kopfzeile wie im Textblatt: «Housi - Scheissegal 04.07.2026»
    const hd = /^(.+?)\s+-\s+(.+?)\s+(\d{1,2}\.\d{1,2}\.\d{4})$/.exec(l); if (hd && opts.song && hd[2].toLowerCase() === String(opts.song).toLowerCase()) { if (!meta.datum) meta.datum = hd[3]; if (!meta.kuenstler) meta.kuenstler = hd[1]; note('Kopfzeile des Textblatts erkannt'); continue; }
    const hb = /^(\d{2,3})\s*bpm\s+(.+)$/i.exec(l); if (hb) { if (!meta.bpm) meta.bpm = hb[1]; if (!meta.stimmung) meta.stimmung = hb[2]; note('Tempo und Stimmung übernommen'); continue; }
    if (/^\d{1,3}$/.test(l)) { junk++; continue; }   // Seitenzahl
    const sc = sectionOf(l);
    if (sc && (l.length < 30)) {
      counts[sc.name] = (counts[sc.name] || 0) + 1;
      const n = sc.num || counts[sc.name], numbered = ['Chorus', 'Verse', 'Pre-Chorus', 'Bridge'].includes(sc.name);
      const head = '# ' + sc.name + (numbered || sc.num || n > 1 ? ' ' + n : '');
      if (head !== l) secs++;   // nur zählen, was sich wirklich ändert
      out.push(head); continue;
    }
    if (l.startsWith('#')) { out.push('# ' + l.replace(/^#+\s*/, '')); continue; }
    if (isChordLine(l)) { chords++; continue; }
    if (/^\(?\s*(\d+\s*x|x\s*\d+)\s*\)?$/i.test(l)) { repeats++; out.push('// ' + l + ' (Wiederholung, bitte prüfen)'); continue; }
    const b = l.replace(/^([-•*·–]\s+|\d{1,2}[.)]\s+)/, ''); if (b !== l) { bullets++; l = b; }
    const a = l.replace(/[’‘`´]/g, "'"); if (a !== l) { apos++; l = a; }
    if (/^[\s.,;:!?\-–—_*~=]+$/.test(l)) { junk++; continue; }
    out.push(l);
  }
  // Leerzeilen: höchstens eine, keine direkt nach einem Songteil, keine am Anfang und Ende
  const tidy = [];
  for (const l of out) {
    if (!l && (!tidy.length || !tidy[tidy.length - 1] || tidy[tidy.length - 1].startsWith('#'))) continue;
    if (l.startsWith('#') && tidy.length && tidy[tidy.length - 1]) tidy.push('');
    tidy.push(l);
  }
  while (tidy.length && !tidy[tidy.length - 1]) tidy.pop();
  if (secs) note(secs + ' Songteil(e) erkannt oder einheitlich geschrieben (# Name Nummer)');
  if (chords) note(chords + ' Akkord-Zeile(n) entfernt');
  if (bullets) note(bullets + ' Aufzählungszeichen entfernt');
  if (apos) note(apos + ' Apostroph(e) vereinheitlicht');
  if (repeats) note(repeats + ' Wiederholungs-Hinweis(e) als Kommentar behalten (bitte prüfen)');
  if (junk) note(junk + ' leere oder Seitenzahl-Zeile(n) entfernt');
  if (spaces) note('Leerzeichen und Tabulatoren aufgeräumt');
  const head = [];
  for (const k of ['audio', 'bpm', 'datum', 'stimmung', 'kuenstler', 'titel', 'version']) if (meta[k]) head.push(`@${k} ${meta[k]}`);
  for (const [k, v] of Object.entries(meta)) if (!['audio', 'bpm', 'datum', 'stimmung', 'kuenstler', 'titel', 'version'].includes(k)) head.push(`@${k} ${v}`);
  const text = (head.length ? head.join('\n') + '\n\n' : '') + tidy.join('\n') + '\n';
  return { text, changes: ch };
}

// ---------- Import ----------
// ZIP lesen (für DOCX): zentrales Verzeichnis, Einträge mit «store» oder «deflate»
function unzip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Keine gültige DOCX-Datei');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const files = {};
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    const lnl = buf.readUInt16LE(off + 26), lxl = buf.readUInt16LE(off + 28), data = buf.subarray(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
    files[name] = () => method === 0 ? data : zlib.inflateRawSync(data);
    p += 46 + nl + xl + cl;
  }
  return files;
}
const xmlText = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function docxToText(file) {
  const z = unzip(fs.readFileSync(file)); if (!z['word/document.xml']) throw new Error('DOCX ohne Text');
  const xml = z['word/document.xml']().toString('utf8'), out = [];
  for (const p of xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []) {
    let t = '';
    for (const r of p.match(/<w:r[ >][\s\S]*?<\/w:r>|<w:r\/>/g) || []) {
      for (const m of r.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g)) t += m[1] !== undefined ? xmlText(m[1]) : m[0] === '<w:br/>' ? '\n' : ' ';
    }
    const bold = /<w:b\/>|<w:b w:val="(true|1)"\/>/.test(p) && !/<w:b w:val="(false|0)"\/>/.test(p), indent = /<w:ind [^>]*w:left="[1-9]/.test(p);
    const tt = t.trim();
    // fette, kurze, nicht eingerückte Zeile = Songteil (wie im Textblatt); Kopfzeile mit Tabs = bpm und Stimmung
    if (bold && tt && tt.length < 30 && !indent && !/\bbpm\b/i.test(tt)) out.push('# ' + tt); else out.push(t);
  }
  // Kopfzeile (Titel und Datum) aus header*.xml
  for (const h of Object.keys(z).filter(n => /^word\/header\d*\.xml$/.test(n))) {
    const ht = [...z[h]().toString('utf8').matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>/g)].map(m => m[1] !== undefined ? xmlText(m[1]) : ' ').join('').replace(/\s+/g, ' ').trim();
    if (ht) { out.unshift(ht); break; }
  }
  return out.join('\n');
}
// PDF über pdf.js: Zeilen nach Höhe, Einzug unterscheidet Songteil (links) und Text (eingerückt), grosser Abstand = neue Strophe;
// wiederholte Kopfzeilen und Seitenzahlen fallen weg
let pdfjsP = null;
// installiert: resources\pdfjs (bauen.js kopiert pdf.min.mjs, pdf.worker.min.mjs und die Lizenz); beim Entwickeln aus node_modules
function pdfjsDir() {
  const cands = [process.resourcesPath && path.join(process.resourcesPath, 'pdfjs'), path.join(__dirname, '..', 'vendor', 'pdfjs'), path.join(__dirname, '..', 'node_modules', 'pdfjs-dist', 'legacy', 'build')].filter(Boolean);
  const d = cands.find(x => fs.existsSync(path.join(x, 'pdf.min.mjs'))); if (!d) throw new Error('pdf.js fehlt, PDF-Import nicht möglich');
  return d;
}
async function pdfToText(file) {
  const { pathToFileURL } = require('url');
  if (!pdfjsP) { const d = pdfjsDir(); pdfjsP = import(pathToFileURL(path.join(d, 'pdf.min.mjs')).href).then(m => { m.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(d, 'pdf.worker.min.mjs')).href; return m; }); }
  const pdfjs = await pdfjsP;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent(), rows = new Map();
    for (const it of tc.items) { if (!it.str || !it.str.trim()) continue; const y = Math.round(it.transform[5]); const r = rows.get(y) || []; r.push({ x: it.transform[4], s: it.str }); rows.set(y, r); }
    pages.push([...rows.keys()].sort((a, b) => b - a).map(y => { const r = rows.get(y).sort((a, b) => a.x - b.x); return { y, x: r[0].x, s: r.map(i => i.s).join(' ').replace(/\s+/g, ' ').trim() }; }));
  }
  // Kopfzeile: erste Zeile, die auf mehreren Seiten gleich ist
  const firsts = pages.map(pg => pg[0] && pg[0].s), header = pages.length > 1 && firsts.filter(f => f === firsts[0]).length > 1 ? firsts[0] : null;
  const allX = pages.flat().map(r => Math.round(r.x)), minX = Math.min(...allX), indented = allX.some(x => x > minX + 15);
  const gaps = []; pages.forEach(pg => pg.forEach((r, i) => { if (i) gaps.push(pg[i - 1].y - r.y); }));
  const g = gaps.slice().sort((a, b) => a - b), line = g[Math.floor(g.length * 0.3)] || 14;
  const out = [];
  pages.forEach((pg, pi) => {
    pg.forEach((r, i) => {
      if (header && r.s === header && (pi > 0 || i === 0)) { if (pi === 0) out.push(r.s); return; }
      if (/^\d{1,3}$/.test(r.s) && i === pg.length - 1) return;   // Seitenzahl
      if (i && pg[i - 1].y - r.y > line * 1.6) out.push('');
      out.push(indented && Math.round(r.x) <= minX + 4 && r.s.length < 30 && sectionOf(r.s) ? '# ' + r.s : r.s);
    });
    out.push('');
  });
  return out.join('\n');
}
async function importFile(file, song) {
  const ext = path.extname(file).toLowerCase();
  let raw;
  if (ext === '.docx') raw = docxToText(file);
  else if (ext === '.pdf') raw = await pdfToText(file);
  else {
    const b = fs.readFileSync(file); raw = b.toString('utf8');
    if (raw.includes('�')) raw = b.toString('latin1');   // alte Notizen in Windows-1252
  }
  return { raw, ...repair(raw, { song }) };
}

// ---------- Export: HTML (Vorschau und PDF) ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function sheetHtml(text, song, forPrint) {
  const S = sheetInfo(text, song);
  let body = `<div class="first"><span></span><span>${esc(S.bpm)}</span><span>${esc(S.tuning)}</span></div>`;
  for (const b of S.blocks) {
    body += '<section>' + (b.section ? `<h2>${esc(sectionTitle(b.section))}</h2>` : '');
    body += b.stanzas.map(st => '<p>' + st.map(l => esc(typo(l))).join('<br>') + '</p>').join('');
    body += '</section>';
  }
  const css = `@page{size:A4}body{font-family:Arial,Helvetica,sans-serif;font-size:11pt;line-height:16pt;color:#000;margin:0}
.first{display:grid;grid-template-columns:180pt 1fr auto;font-weight:700;margin:0 0 6pt}
h2{font-size:11pt;font-weight:700;margin:16pt 0 0;break-after:avoid}p{margin:0 0 16pt 36pt;break-inside:avoid}section{break-inside:auto}`;
  return { html: `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(S.title)}</title><style>${css}</style></head><body>${body}</body></html>`, info: S };
}
// Kopf und Fuss für printToPDF (Chromium), Masse in pt wie im Textblatt
function printTemplates(S) {
  const st = 'font-family:Arial,Helvetica,sans-serif;font-size:11pt;font-weight:700;width:100%;margin:0 2.54cm;display:flex;justify-content:space-between;-webkit-print-color-adjust:exact';
  return {
    headerTemplate: `<div style="${st};padding-top:0.82cm"><span>${esc(S.title)}</span><span>${esc(S.date)}</span></div>`,
    footerTemplate: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:10pt;width:100%;margin:0 1.75cm 1.0cm 2.54cm;display:flex;justify-content:space-between"><span>${esc(S.version)}</span><span class="pageNumber"></span></div>`
  };
}

// ---------- Export: DOCX (Office Open XML, ohne Zusatzbibliothek) ----------
const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(entries) {
  const parts = [], central = []; let off = 0;
  for (const [name, content] of entries) {
    const data = Buffer.from(content, 'utf8'), comp = zlib.deflateRawSync(data), nm = Buffer.from(name, 'utf8'), crc = crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26); h.writeUInt16LE(0, 28);
    parts.push(h, nm, comp);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
    central.push(c, nm); off += 30 + nm.length + comp.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, e]);
}
function toDocx(text, song) {
  const S = sheetInfo(text, song), x = s => esc(s);
  const RF = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="22"/>';
  const run = (t, bold) => `<w:r><w:rPr>${RF}${bold ? '<w:b/>' : ''}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
  const tab = bold => `<w:r><w:rPr>${RF}${bold ? '<w:b/>' : ''}</w:rPr><w:tab/></w:r>`;
  const para = (inner, ppr = '') => `<w:p><w:pPr>${ppr}<w:spacing w:before="0" w:after="0" w:line="320" w:lineRule="exact"/></w:pPr>${inner}</w:p>`;
  const W = 9026;   // Textbreite A4 mit 2,54 cm Rändern (twips)
  let body = para(tab(true) + run(S.bpm, true) + tab(true) + run(S.tuning, true), `<w:tabs><w:tab w:val="left" w:pos="3600"/><w:tab w:val="right" w:pos="${W}"/></w:tabs>`);
  for (const b of S.blocks) {
    if (b.section) body += para(run(sectionTitle(b.section), true), '<w:keepNext/>').replace('w:before="0"', 'w:before="320"');
    b.stanzas.forEach((st, si) => {
      st.forEach((l, li) => { body += para(run(typo(l)), `<w:ind w:left="720"/>${li < st.length - 1 ? '<w:keepNext/>' : ''}`); });
      if (si < b.stanzas.length - 1) body += para('');
    });
  }
  const sect = `<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1928" w:right="1440" w:bottom="1440" w:left="1440" w:header="1077" w:footer="567" w:gutter="0"/></w:sectPr>`;
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}${sect}</w:body></w:document>`;
  const header = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}>${para(run(S.title, true) + tab(true) + run(S.date, true), `<w:tabs><w:tab w:val="right" w:pos="${W}"/></w:tabs>`)}</w:hdr>`;
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}><w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="${W}"/></w:tabs></w:pPr>${S.version ? run(S.version) : ''}${tab()}<w:r><w:rPr>${RF}</w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr>${RF}</w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr>${RF}</w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr>${RF}</w:rPr><w:t>1</w:t></w:r><w:r><w:rPr>${RF}</w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>${RF}<w:lang w:val="de-CH"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>`;
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'],
    ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(S.title)}</dc:title><dc:creator>Lyricster</dc:creator></cp:coreProperties>`],
    ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>'],
    ['word/document.xml', doc], ['word/styles.xml', styles], ['word/header1.xml', header], ['word/footer1.xml', footer]
  ]);
}
// Dateiname im Hauptordner, nie überschreiben: «Housi - Scheissegal.pdf», sonst «… (2).pdf»
function freeName(dir, base, ext) {
  const clean = base.replace(/[\\/:*?"<>|]/g, '').trim() || 'Text';
  let f = path.join(dir, clean + ext);
  for (let i = 2; fs.existsSync(f); i++) f = path.join(dir, `${clean} (${i})${ext}`);
  return f;
}

module.exports = { versionBump, parse, repair, importFile, sheetHtml, sheetInfo, printTemplates, toDocx, freeName, unzip, docxToText, pdfToText };
