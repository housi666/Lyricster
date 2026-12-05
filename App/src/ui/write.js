// Lyricster · v0.3.16.0 · Build 84 · 2026-12-05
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
    setupPlay(r);
  });
  const back = () => {
    if (dirty() && !confirm('Der Text ist noch nicht gespeichert. Trotzdem zurück?')) return;
    aud.pause();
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
        for (const st of b.st) { const p = el('div', 'sh-st'); st.forEach(l => { const d = el('div', null, l.replace(/'/g, '’')); d.dataset.t = norm(l); p.append(d); lines++; }); sh.append(p); }
      }
      const foot = el('div', 'sh-foot'); foot.append(el('span', null, m.version ? 'Version ' + m.version : ''), el('span', null, '1')); sh.append(foot);
      $('wv-info').textContent = (fileName || song.name + '.txt') + ' · ' + lines + ' Zeilen in ' + P.blocks.filter(b => b.s).length + ' Songteilen' + (dirty() ? ' · nicht gespeichert' : ' · gespeichert');
      $('wv-save').classList.toggle('on', dirty());
      nowLine = -2; markNow();
    }, 120);
  }
  ta.addEventListener('input', () => paint());

  // ---------- Abspielen (Housi 05.12.2026) ----------
  // Spielt das Haupt-Audio des Songs. Mit getippten Zeiten leuchtet die aktuelle Zeile im Textblatt, und «Ab Zeile»
  // springt zur Zeile mit dem Cursor. Strg+Leertaste = Abspielen/Pause. Lautstärke wie überall oben in der Kopfzeile
  const aud = $('wv-audio'), pos = $('wp-pos');
  const norm = t => String(t || '').trim().replace(/[’‘`´]/g, "'").toLowerCase();
  const mmss = t => !isFinite(t) ? '0:00' : Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  let timing = [], nowLine = -2, seeking = false;
  const mediaUrl = (id, rel) => 'lyr-media://song/' + id + '/' + rel.split('/').map(encodeURIComponent).join('/');
  function setupPlay(r) {
    aud.pause(); timing = (r.timing || []).slice().sort((a, b) => a.start - b.start); nowLine = -2;
    const has = !!r.audio;
    for (const id of ['wp-back', 'wp-toggle', 'wp-fwd']) $(id).disabled = !has;
    pos.disabled = !has; $('wp-line').disabled = !has || !timing.length;
    $('wp-line').title = timing.length ? 'Ab der Zeile mit dem Cursor abspielen' : 'Braucht getippte Zeiten (TapTool)';
    if (has) aud.src = mediaUrl(song.id, r.audio); else aud.removeAttribute('src');
    $('wp-now').textContent = has ? (timing.length ? '' : 'Noch keine getippten Zeiten: es läuft nur der Ton') : 'Kein Haupt-Audio im Projekt (unter Audio die Rolle Master wählen)';
    paintPlay();
  }
  function paintPlay() {
    $('wp-toggle').textContent = aud.paused ? '▶ Abspielen' : '❚❚ Pause';
    if (!seeking && aud.duration) pos.value = Math.round(aud.currentTime / aud.duration * 1000);
    $('wp-time').textContent = mmss(aud.currentTime) + ' / ' + mmss(aud.duration);
  }
  // aktuelle Zeile: letzte getippte Zeile, die schon begonnen hat (und noch nicht vorbei ist)
  function markNow() {
    if (!timing.length) return;
    const t = aud.currentTime;
    let j = -1; for (let k = 0; k < timing.length && timing[k].start <= t; k++) j = k;
    if (j >= 0 && timing[j].end != null && t > timing[j].end + 0.05) j = -1;
    if (j === nowLine) return; nowLine = j;
    const sh = $('wv-sheet'); sh.querySelectorAll('.now').forEach(d => d.classList.remove('now'));
    if (j < 0) { if (!aud.paused || aud.currentTime) $('wp-now').textContent = ''; return; }
    // gleiche Zeile mehrfach im Text (Chorus): die n-te gleiche getippte Zeile = das n-te gleiche Textblatt-Element
    const key = norm(timing[j].text), n = timing.slice(0, j).filter(x => norm(x.text) === key).length;
    const d = [...sh.querySelectorAll('.sh-st div')].filter(x => x.dataset.t === key)[n];
    if (d) {
      d.classList.add('now');
      // nur im Textblatt scrollen, nie die ganze Seite
      const box = sh.parentElement, br = box.getBoundingClientRect(), dr = d.getBoundingClientRect();
      if (!aud.paused && (dr.top < br.top + 20 || dr.bottom > br.bottom - 20)) box.scrollTo({ top: box.scrollTop + dr.top - br.top - br.height / 3, behavior: 'smooth' });
    }
    $('wp-now').replaceChildren(el('span', null, '♪ '), el('b', null, timing[j].text));
  }
  const toggle = () => { if (!aud.src) return; if (aud.paused) aud.play().catch(e => toast('Abspielen ging nicht: ' + e.message)); else aud.pause(); };
  $('wp-toggle').onclick = toggle;
  $('wp-back').onclick = () => { aud.currentTime = Math.max(0, aud.currentTime - 5); };
  $('wp-fwd').onclick = () => { aud.currentTime = Math.min(aud.duration || 0, aud.currentTime + 5); };
  $('wp-line').onclick = () => {
    // Zeile mit dem Cursor; gleiche Zeilen davor zählen, damit beim dritten Chorus auch der dritte gespielt wird
    const before = ta.value.slice(0, ta.selectionStart).split('\n'), ls = ta.value.split('\n');
    const key = norm(ls[before.length - 1]);
    if (!key || key.startsWith('#') || key.startsWith('@') || key.startsWith('//')) { toast('Cursor auf eine Textzeile setzen'); return; }
    const n = before.slice(0, -1).filter(l => norm(l) === key).length;
    const hits = timing.filter(x => norm(x.text) === key);
    const hit = hits[Math.min(n, hits.length - 1)];
    if (!hit) { toast('Diese Zeile ist noch nicht getippt'); return; }
    aud.currentTime = Math.max(0, hit.start - 0.5); aud.play().catch(() => {});
  };
  pos.addEventListener('input', () => { seeking = true; if (aud.duration) $('wp-time').textContent = mmss(pos.value / 1000 * aud.duration) + ' / ' + mmss(aud.duration); });
  pos.addEventListener('change', () => { if (aud.duration) aud.currentTime = pos.value / 1000 * aud.duration; seeking = false; });
  for (const ev of ['play', 'pause', 'loadedmetadata', 'seeked', 'ended']) aud.addEventListener(ev, () => { paintPlay(); markNow(); });
  aud.addEventListener('timeupdate', () => { if ($('write').hidden) { aud.pause(); return; } paintPlay(); markNow(); });
  aud.addEventListener('error', () => { if (aud.getAttribute('src')) $('wp-now').textContent = 'Audiodatei lässt sich nicht abspielen'; });
  window.addEventListener('keydown', e => { if (!$('write').hidden && e.ctrlKey && (e.code === 'Space' || e.key === ' ')) { e.preventDefault(); toggle(); } });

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
    // Nur den geänderten Bereich ersetzen (gleicher Anfang und gleiches Ende bleiben stehen), über execCommand,
    // damit Strg+Z den Schritt rückgängig macht. Scrollstand von Textfeld und Seite bleibt (Housi 05.12.2026: nicht nach oben springen)
    const old = ta.value, nw = r.text, view = $('write'), st = ta.scrollTop, vt = view.scrollTop;
    let a = 0; while (a < old.length && a < nw.length && old[a] === nw[a]) a++;
    let b = 0; while (b < old.length - a && b < nw.length - a && old[old.length - 1 - b] === nw[nw.length - 1 - b]) b++;
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(a, old.length - b);
    if (!document.execCommand('insertText', false, nw.slice(a, nw.length - b))) ta.setRangeText(nw.slice(a, nw.length - b), a, old.length - b, 'end');
    ta.setSelectionRange(r.caret, r.caret);
    ta.scrollTop = st; view.scrollTop = vt;
    requestAnimationFrame(() => { ta.scrollTop = st; view.scrollTop = vt; });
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
