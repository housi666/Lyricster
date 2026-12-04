// Lyricster · v0.3.14.2 · Build 80 · 2026-12-05
// Schreibansicht (Housi 29.11.2026): Songtext schreiben, aufräumen, importieren (TXT, DOCX, PDF), als PDF und DOCX exportieren
// im Layout von Housis Textblatt. Eine Datei für beides: die Zeilendatei des Songs (Video) ist auch das Textblatt.
'use strict';
window.addEventListener('lyr-ready', () => {
  const { $, el, btn, openModal, closeModal, toast, show } = window.LYR_UI;
  const api = window.lyr.txt;
  let song = null, mtime = 0, saved = '', fileName = '';
  const ta = $('wv-text');
  const dirty = () => ta.value !== saved;
  async function call(p) { const r = await p; if (!r.ok) { toast(r.error || 'Fehler'); throw new Error(r.error); } return r.data; }

  // ---------- Öffnen ----------
  window.addEventListener('lyr-write', async e => {
    song = e.detail;
    const r = await call(api.get(song.id));
    mtime = r.mtime; fileName = r.file; ta.value = r.text; saved = r.exists ? r.text : '';
    $('wv-name').textContent = song.name;
    show('write'); paint(); setTimeout(() => ta.focus(), 50);
  });
  const back = () => {
    if (dirty() && !confirm('Der Text ist noch nicht gespeichert. Trotzdem zurück?')) return;
    window.dispatchEvent(new CustomEvent('lyr-open-project', { detail: song.id }));
  };
  $('wv-back').onclick = back;

  // ---------- Kopfangaben (@-Zeilen) ----------
  const META = ['kuenstler', 'datum', 'bpm', 'stimmung', 'version'];
  const getMeta = k => { const m = new RegExp('^@' + k + '[ \\t]*(.*)$', 'mi').exec(ta.value); return m ? m[1].trim() : ''; };
  function setMeta(k, v) {
    const re = new RegExp('^@' + k + '[ \\t]*.*$', 'mi'), line = v ? '@' + k + ' ' + v : '';
    if (re.test(ta.value)) ta.value = ta.value.replace(re, line).replace(/^\n/, '');
    else if (v) {   // nach der letzten @-Zeile einfügen (bei @audio und @bpm), sonst ganz oben
      const lines = ta.value.split('\n'); let i = -1; lines.forEach((l, k) => { if (l.trim().startsWith('@')) i = k; });
      lines.splice(i + 1, 0, line); ta.value = lines.join('\n');
    }
    paint(true);
  }
  for (const k of META) $('wm-' + k).addEventListener('input', e => setMeta(k, e.target.value.trim()));
  // «Heute» trägt das heutige Datum ein (Housi 29.11.2026)
  $('wm-heute').onclick = () => { const v = today(); $('wm-datum').value = v; setMeta('datum', v); };

  // ---------- Vorschau im Layout des Textblatts ----------
  const today = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`; };
  function parse(text) {
    const meta = {}, blocks = []; let cur = null, st = null;
    for (const r of text.split(/\r?\n/)) {
      const l = r.trim();
      if (l.startsWith('//')) continue;
      if (l.startsWith('@')) { const m = /^@(\w+)\s*(.*)$/.exec(l); if (m) meta[m[1].toLowerCase()] = m[2].trim(); continue; }
      if (l.startsWith('#')) { cur = { s: l.slice(1).trim(), st: [] }; blocks.push(cur); st = null; continue; }
      if (!l) { st = null; continue; }
      if (!cur) { cur = { s: null, st: [] }; blocks.push(cur); }
      if (!st) { st = []; cur.st.push(st); }
      st.push(l);
    }
    return { meta, blocks };
  }
  let pt = 0;
  function paint(fromMeta) {
    clearTimeout(pt);
    pt = setTimeout(() => {
      const P = parse(ta.value), m = P.meta;
      if (!fromMeta) for (const k of META) { const i = $('wm-' + k); if (document.activeElement !== i) i.value = m[k] || ''; }
      const sh = $('wv-sheet'); sh.replaceChildren();
      const head = el('div', 'sh-head'); head.append(el('b', null, (m.kuenstler || 'Housi') + ' - ' + (m.titel || song.name)), el('b', null, m.datum || today()));
      const first = el('div', 'sh-first'); first.append(el('span'), el('b', null, m.bpm ? m.bpm + ' bpm' : ''), el('b', null, m.stimmung || ''));
      sh.append(head, first);
      let lines = 0;
      for (const b of P.blocks) {
        if (b.s) sh.append(el('div', 'sh-sec', b.s.replace(/\s+\d+$/, '')));
        for (const st of b.st) { const p = el('div', 'sh-st'); st.forEach(l => { p.append(el('div', null, l.replace(/'/g, '’'))); lines++; }); sh.append(p); }
      }
      const foot = el('div', 'sh-foot'); foot.append(el('span', null, m.version ? 'Version ' + m.version : ''), el('span', null, '1')); sh.append(foot);
      $('wv-info').textContent = (fileName || song.name + '.txt') + ' · ' + lines + ' Zeilen in ' + P.blocks.filter(b => b.s).length + ' Songteilen' + (dirty() ? ' · nicht gespeichert' : ' · gespeichert');
      $('wv-save').classList.toggle('on', dirty());
    }, 120);
  }
  ta.addEventListener('input', () => paint());

  // ---------- Songteil einfügen (Housi 05.12.2026) ----------
  // Fügt «# Name» an der Cursorstelle ein: auf einer leeren Zeile ersetzt es diese, am Ende einer Textzeile kommt es danach,
  // sonst vor die Zeile mit dem Cursor. Danach werden alle Songteile mit diesem Namen von oben nach unten neu nummeriert
  // (Chorus, Verse, Pre-Chorus und Bridge immer, die anderen erst ab zwei Stück; gleiche Regel wie «Aufräumen»).
  const PARTS = ['Intro', 'Verse', 'Pre-Chorus', 'Chorus', 'Bridge', 'Break', 'Breakdown', '2Step', 'Clean', 'Solo', 'Interlude', 'Outro', 'Schluss'];
  const NUMBERED = ['Chorus', 'Verse', 'Pre-Chorus', 'Bridge'];
  function partInsert(text, pos, name) {
    const ls = text.split('\n'), before = text.slice(0, pos).split('\n');
    let i = before.length - 1;
    const col = before[i].length, line = ls[i];
    let at;
    if (!line.trim()) { ls[i] = null; at = i; }                                   // leere Zeile: ersetzen
    else if (col > 0 && col >= line.replace(/\s+$/, '').length) {                 // am Zeilenende: danach
      at = i + 1;
      if (at < ls.length && !ls[at].trim()) at++;                                  // vorhandene Leerzeile als Abstand nutzen
    }
    else at = i;                                                                   // sonst davor
    const add = ['#new'];
    if (at > 0 && (ls[at - 1] || '').trim() && ls[at - 1] !== null) add.unshift('');   // Leerzeile vor dem Songteil
    if (ls[at] === null) ls.splice(at, 1);
    if (at >= ls.length || !(ls[at] || '').trim() || ls[at].trim().startsWith('#')) add.push('');   // Platz zum Schreiben
    ls.splice(at, 0, ...add);
    const headAt = at + add.indexOf('#new');
    // neu nummerieren
    const base = s => s.replace(/^#\s*/, '').replace(/\s+\d+\s*$/, '').trim().toLowerCase();
    const same = ls.map((l, k) => k === headAt || (l.trim().startsWith('#') && base(l.trim()) === name.toLowerCase()) ? k : -1).filter(k => k >= 0);
    const num = NUMBERED.includes(name) || same.length > 1, changes = [];
    same.forEach((k, n) => {
      const nl = '# ' + name + (num ? ' ' + (n + 1) : '');
      if (k !== headAt && ls[k].trim() !== nl) changes.push(ls[k].trim().replace(/^#\s*/, '') + ' → ' + nl.slice(2));
      ls[k] = nl;
    });
    const out = ls.join('\n');
    const caret = ls.slice(0, headAt + 1).join('\n').length + 1;
    return { text: out, caret: Math.min(caret, out.length), head: ls[headAt].slice(2), changes };
  }
  function doInsert(name, at) {
    const r = partInsert(ta.value, at == null ? ta.selectionStart : at, name);
    // über execCommand, damit Strg+Z den Schritt rückgängig macht
    ta.focus(); ta.select();
    if (!document.execCommand('insertText', false, r.text)) ta.value = r.text;
    ta.setSelectionRange(r.caret, r.caret);
    paint();
    toast('Songteil ' + r.head + ' eingefügt' + (r.changes.length ? ' · neu nummeriert: ' + r.changes.join(', ') : ''));
  }
  const partsBox = $('wv-parts');
  // Ziehen und Ablegen (Housi 05.12.2026): Songteil packen und an die gewünschte Stelle im Text ziehen
  const DRAG = 'application/x-lyr-part';
  const dragChip = (b, name) => {
    b.draggable = true; b.title = 'Klicken = an der Cursorstelle einfügen · ziehen = an die Stelle im Text legen';
    b.addEventListener('dragstart', e => { e.dataTransfer.setData(DRAG, name); e.dataTransfer.setData('text/plain', '# ' + name); e.dataTransfer.effectAllowed = 'copy'; });
  };
  // Textstelle unter der Maus: caretPositionFromPoint kennt Textfelder (Chromium ab 128); sonst über die Zeilenhöhe
  function posAt(x, y) {
    const c = document.caretPositionFromPoint && document.caretPositionFromPoint(x, y);
    if (c && c.offsetNode === ta) return c.offset;
    const cs = getComputedStyle(ta), lh = parseFloat(cs.lineHeight) || 22, r = ta.getBoundingClientRect();
    const row = Math.max(0, Math.floor((y - r.top - parseFloat(cs.paddingTop) + ta.scrollTop) / lh)), ls = ta.value.split('\n');
    if (row >= ls.length) return ta.value.length;
    return ls.slice(0, row).join('\n').length + (row ? 1 : 0);
  }
  // kein eigenes dragover: das Textfeld nimmt Text von sich aus an und zeigt beim Ziehen die Einfügemarke
  ta.addEventListener('drop', e => {
    const name = e.dataTransfer.getData(DRAG); if (!name) return;   // anderes (Text, Datei) wie gewohnt
    e.preventDefault();
    doInsert(name, posAt(e.clientX, e.clientY));
  });
  for (const p of PARTS) { const b = btn(p, 'w-part', () => doInsert(p)); dragChip(b, p); partsBox.append(b); }
  partsBox.append(btn('Eigener …', 'w-part own', () => {
    const b = openModal('Eigener Songteil');
    const inp = el('input', 'inp'); inp.placeholder = 'z. B. Mimicore';
    const go = () => { const n = inp.value.replace(/^#+/, '').replace(/\s+\d+\s*$/, '').replace(/\s+/g, ' ').trim().slice(0, 40); if (!n) return; closeModal(); doInsert(n); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    const row = el('div', 'row end'); row.append(btn('Abbrechen', 'close', closeModal), btn('Einfügen', 'w-take', go));
    b.append(el('p', null, 'Name des Songteils, ohne Nummer. Gibt es ihn schon, nummeriert Lyricster alle gleichnamigen neu.'), inp, row);
    setTimeout(() => inp.focus(), 50);
  }));

  // ---------- Speichern ----------
  async function save() {
    const r = await api.save(song.id, ta.value, mtime);
    if (!r.ok) { toast(r.error); return false; }
    mtime = r.data.mtime; fileName = r.data.file;
    if (typeof r.data.text === 'string') ta.value = r.data.text;   // mit hochgezählter @version
    saved = ta.value; paint();
    const v = /^@version\s+(\S+)/m.exec(ta.value);
    toast('Gespeichert' + (v ? ' als Version ' + v[1] : '') + ' (vorher gesichert in Sicherung/)'); return true;
  }
  $('wv-save').onclick = save;
  window.addEventListener('keydown', e => { if (!$('write').hidden && e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });

  // ---------- Aufräumen und Import: Ergebnis zuerst zeigen ----------
  function proposal(title, intro, res, onTake) {
    const b = openModal(title, true);
    b.append(el('p', null, intro));
    if (res.changes && res.changes.length) { const ul = el('ul', 'wchanges'); res.changes.forEach(c => ul.append(el('li', null, c))); b.append(ul); }
    else b.append(el('p', 'dim', 'Nichts zu ändern gefunden.'));
    const pre = el('textarea', 'inp wpre'); pre.value = res.text; pre.readOnly = true; b.append(pre);
    const row = el('div', 'row end');
    row.append(btn('Abbrechen', 'close', closeModal), btn('Übernehmen', 'w-take', () => { onTake(res.text); closeModal(); paint(); toast('Übernommen, noch nicht gespeichert'); }));
    b.append(row);
  }
  $('wv-repair').onclick = async () => {
    const r = await call(api.repair(ta.value, song.name));
    proposal('Aufräumen', 'Lyricster räumt nach festen Regeln auf: Songteile erkennen und einheitlich schreiben, Akkord-Zeilen, Aufzählungszeichen und Seitenzahlen entfernen, Apostrophe und Leerzeilen vereinheitlichen, Tempo, Stimmung und Datum als Kopfangaben. Den Text selbst ändert es nicht.', r, t => { ta.value = t; });
  };
  $('wv-import').onclick = async () => {
    const r = await call(api.importDialog(song.id)); if (!r) return;
    // @audio des Songs behalten, wenn die importierte Datei keins hat
    const audio = /^@audio .*$/m.exec(ta.value);
    if (audio && !/^@audio /m.test(r.text)) r.text = audio[0] + '\n' + r.text;
    proposal('Import: ' + r.file, 'So sieht der importierte Text nach dem Aufräumen aus. «Übernehmen» ersetzt den Text im Editor (gespeichert wird erst mit «Speichern»).', r, t => { ta.value = t; });
  };

  // ---------- Claude räumt auf (über die Claude-Leiste im Projekt) ----------
  $('wv-claude').onclick = async () => {
    if (dirty() && !(await save())) return;
    const msg = `Bitte räume die Zeilendatei ${fileName} auf: Songteile als «# Name Nummer» (Chorus und Verse nummeriert), eine Zeile pro Einblendung, Strophen durch eine Leerzeile trennen, doppelte oder kaputte Zeilen zusammenführen, Kopfangaben mit @ behalten. Schweizerdeutsch nicht «korrigieren» und nichts dazuerfinden. Sag mir danach kurz, was du geändert hast.`;
    const r = await window.lyr.cla.send(song.id, msg);
    if (!r.ok) { toast(r.error); return; }
    toast('Claude räumt auf; das Ergebnis siehst du in der Claude-Leiste');
    window.dispatchEvent(new CustomEvent('lyr-open-project', { detail: song.id }));
    setTimeout(() => { if (!document.body.classList.contains('chat-on')) $('pv-claude').click(); }, 1200);
  };

  // ---------- Export ----------
  async function exp(kind) {
    if (dirty() && !(await save())) return;
    const r = await call(api.export(song.id, ta.value, kind));
    const b = openModal(kind === 'pdf' ? 'PDF erstellt' : 'DOCX erstellt');
    b.append(el('p', null, r.file + ' liegt im Hauptordner des Songs. Bestehende Dateien werden nie überschrieben.'));
    const row = el('div', 'row end'); row.append(btn('Schliessen', 'close', closeModal), btn('Öffnen', 'w-open', () => { api.openPath(r.path); closeModal(); })); b.append(row);
  }
  $('wv-pdf').onclick = () => exp('pdf');
  $('wv-docx').onclick = () => exp('docx');
});
