// Lyricster · v0.2.4.1 · Build 40 · 2026-11-29
// Rechtstexte von Housi (Fassung 29.11.2026). Quelle sind die Dateien «Lyricster – Nutzungsbedingungen.txt» und
// «Lyricster – Datenschutzerklärung.txt» im Projektordner; bauen.js kopiert sie bei jedem Bau nach src/legal/.
// Aufbau der Dateien: Zeile 1 Titel, Zeile 2 «FASSUNG VOM …», «1. …» = Abschnitt, «- …» = Aufzählung, Leerzeile = Absatz.
'use strict';
const fs = require('fs'), path = require('path');

function parse(file) {
  let raw = '';
  try { raw = fs.readFileSync(path.join(__dirname, 'legal', file), 'utf8').replace(/^﻿/, ''); } catch (_) { return { title: file, stand: '', blocks: [{ p: 'Text fehlt.' }] }; }
  const lines = raw.split(/\r?\n/);
  if (/^Lyricster · v\d/.test((lines[0] || '').trim())) lines.shift();   // Kopfzeile nach Regelwerk P9
  const title = (lines.shift() || '').trim();
  let stand = '';
  if (/^FASSUNG VOM/i.test((lines[0] || '').trim())) stand = lines.shift().trim().replace(/^FASSUNG VOM\s*/i, '');
  const blocks = []; let list = null;
  for (const r of lines) {
    const l = r.trim();
    if (!l) { list = null; continue; }
    if (/^\d+\.\s/.test(l)) { list = null; blocks.push({ h: l }); continue; }
    if (l.startsWith('- ')) { if (!list) { list = { ul: [] }; blocks.push(list); } list.ul.push(l.slice(2)); continue; }
    list = null; blocks.push({ p: l });
  }
  return { title, stand, blocks };
}

module.exports = {
  terms: parse('Nutzungsbedingungen.txt'),
  privacy: parse('Datenschutzerklaerung.txt')
};
