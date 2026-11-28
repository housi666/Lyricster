// Lyricster · v0.2.3.0 · Build 38 · 2026-11-29
// Oberfläche Phase B: Projekte als frei gewählte Songordner (F10). Liste, Ordner hinzufügen (Dialog oder Ziehen),
// Projektansicht, Import, Audio-Messung, Hintergrund und Tiefenkarte, aus Liste entfernen, neu verknüpfen.
'use strict';
window.addEventListener('lyr-ready', () => {
  const { $, el, btn, openModal, closeModal, toast, show } = window.LYR_UI;
  const api = window.lyr.prj;
  let current = null;              // offenes Projekt (Status)

  const mmss = s => { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const mediaUrl = (id, rel, thumb) => 'lyr-media://song/' + id + '/' + rel.split('/').map(encodeURIComponent).join('/') + (thumb ? '?thumb=1' : '');
  const chip = (text, cls) => el('span', 'chip' + (cls ? ' ' + cls : ''), text);
  async function call(p) { const r = await p; if (!r.ok) { toast(r.error || 'Fehler'); throw new Error(r.error); } return r.data; }

  // ---------- Projektliste ----------
  async function showList() {
    show('projects'); current = null;
    const list = await call(api.list());
    $('p-count').textContent = list.length === 1 ? '1 Projekt' : list.length + ' Projekte';
    const grid = $('p-grid'); grid.replaceChildren();
    if (!list.length) grid.append(el('div', 'empty', 'Noch keine Projekte. Leg im Explorer für deinen Song einen Ordner an und füge ihn mit «Ordner hinzufügen» hinzu, oder zieh den Ordner hierher.'));
    for (const s of list) {
      const c = el('button', 'pcard' + (s.missing ? ' missing' : '')); c.dataset.id = s.id;
      const chips = el('div', 'chips');
      if (s.missing) chips.append(chip('Ordner nicht gefunden', 'no'));
      else chips.append(
        s.text ? chip(s.text.lines + ' Zeilen', 'ok') : chip(s.texts.length ? 'Text da, Zeilen fehlen' : 'Text fehlt', s.texts.length ? 'half' : 'no'),
        s.timing ? chip('Timing ' + s.timing.done + '/' + s.timing.total, s.timing.done === s.timing.total ? 'ok' : 'half') : chip('Timing fehlt', 'no'),
        s.audio ? chip('Audio' + (s.audio.duration ? ' ' + mmss(s.audio.duration) : '') + (s.audio.bpm ? ' · ' + s.audio.bpm + ' bpm' : ''), 'ok') : chip('Audio fehlt', 'no'),
        s.background ? chip('Hintergrund', 'ok') : chip(s.images.length ? s.images.length + ' Bild' + (s.images.length > 1 ? 'er' : '') : 'Hintergrund fehlt', s.images.length ? 'half' : 'no'),
        s.track ? chip('Textspur', 'ok') : chip('Textspur –', 'off'));
      c.append(el('div', 'pname', s.name), el('div', 'pdir', s.dir), chips);
      c.onclick = () => s.missing ? missing(s) : openProject(s.id);
      grid.append(c);
    }
  }
  $('b-projects').onclick = showList;
  $('pv-back').onclick = showList;

  async function addFolders(promise) {
    const r = await promise;
    if (!r.ok) { toast(r.error); return; }
    if (!r.data || !r.data.length) return;
    toast(r.data.length === 1 ? 'Ordner hinzugefügt: ' + r.data[0].name : r.data.length + ' Ordner hinzugefügt');
    if (r.data.length === 1) openProject(r.data[0].id); else showList();
  }
  $('pl-add').onclick = () => addFolders(api.addDialog());

  function missing(s) {
    const b = openModal('Ordner nicht gefunden');
    b.append(el('p', null, 'Lyricster findet den Ordner von «' + s.name + '» nicht mehr. Vielleicht wurde er verschoben, umbenannt oder liegt auf einem Laufwerk, das gerade nicht angeschlossen ist.'),
      el('div', 'mono', s.dir));
    const row = el('div', 'row end');
    row.append(btn('Aus Liste entfernen', 'pv-remove', async () => { await call(api.remove(s.id)); closeModal(); showList(); }),
      btn('Neu verknüpfen …', 'pv-relink', async () => { const n = await call(api.relink(s.id)); if (n) { closeModal(); openProject(n.id); } }));
    b.append(row);
  }

  // ---------- Projektansicht ----------
  async function openProject(id) {
    show('project');
    current = await call(api.open(id));
    paint();
    if (current.audio && !current.audio.measured) measure(true);
  }
  function refresh(st) { current = st || current; paint(); }

  function paint() {
    const s = current; if (!s) return;
    $('pv-name').textContent = s.name;
    $('pv-dir').textContent = s.dir;
    // Audio
    const a = $('pv-audio'); a.replaceChildren();
    if (!s.audio) a.append(el('p', 'dim', 'Noch kein Audio im Ordner. Leg eine WAV, MP3 oder FLAC hinein oder zieh sie ins Fenster.'));
    else {
      if (s.audios.length > 1) {
        a.append(el('div', 'lbl', 'Haupt-Audio (' + s.audios.length + ' Audiodateien im Ordner)'));
        if (s.audios.length <= 3) {
          const seg = el('div', 'seg wrap');
          for (const f of s.audios) { const x = btn(f, 'a-file', async () => refresh(await call(api.role(s.id, 'audio', f)))); x.classList.toggle('on', f === s.audio.file); seg.append(x); }
          a.append(seg);
        } else {
          const sel = el('select', 'sel');
          for (const f of s.audios) { const o = el('option', null, f); o.value = f; o.selected = f === s.audio.file; sel.append(o); }
          sel.onchange = async () => { refresh(await call(api.role(s.id, 'audio', sel.value))); measure(true); };
          a.append(sel);
        }
      } else a.append(el('div', 'big', s.audio.file));
      const facts = el('div', 'facts');
      const fact = (k, v) => { const d = el('div'); d.append(el('span', 'k', k), el('span', 'v', v)); facts.append(d); };
      if (s.audio.measured) {
        fact('Länge', mmss(s.audio.duration));
        fact('Tempo', s.audio.bpm + ' bpm' + (s.audio.bpmSource === 'text' ? ' (aus dem Text)' : s.audio.bpmSource === 'housi' ? ' (von dir)' : ' (gemessen)'));
        fact('Erster Schlag', s.audio.firstBeat.toFixed(2).replace('.', ',') + ' s');
        a.append(facts);
        const cands = [...new Set([s.audio.bpm, s.audio.bpmMeasured, ...(s.audio.bpmCandidates || [])])].filter(Boolean);
        const seg = el('div', 'seg wrap');
        for (const v of cands) { const x = btn(v + ' bpm', 'a-bpm', async () => refresh(await call(api.bpm(s.id, v)))); x.classList.toggle('on', v === s.audio.bpm); seg.append(x); }
        a.append(el('div', 'lbl', 'Tempo wählen (gemessen: ' + s.audio.bpmMeasured + ' bpm)'), seg);
        if (s.text && s.text.bpm && s.text.bpm !== s.audio.bpm) a.append(el('p', 'warn', 'Im Text steht @bpm ' + s.text.bpm + '. Der Renderer nimmt bis Phase C den Wert aus dem Text.'));
      } else a.append(el('p', 'dim', 'Wird gemessen …'));
      const r = el('div', 'row'); r.append(btn('Neu messen', 'a-measure', () => measure(false))); a.append(r);
    }
    // Text und Timing
    const t = $('pv-text'); t.replaceChildren();
    if (s.text) {
      t.append(el('div', 'big', s.text.lines + ' Zeilen in ' + s.text.sections + ' Songteilen'), el('div', 'dim small', s.text.file));
      if (s.timing) {
        const bar = el('div', 'bar ok'), fill = el('i'); fill.style.width = (s.timing.done / s.timing.total * 100).toFixed(1) + '%'; bar.append(fill);
        t.append(el('div', 'lbl', 'Timing: ' + s.timing.done + ' von ' + s.timing.total + ' Zeilen getippt'), bar);
      } else t.append(el('p', 'dim', 'Noch nicht getippt.'));
    } else t.append(el('p', 'dim', 'Noch keine Zeilendatei (' + s.name + '.txt). Aus deinem Liedtext macht Claude sie; das TapTool kommt in Phase C in die App.'));
    if (s.texts.length) { t.append(el('div', 'lbl', 'Textdateien im Ordner')); const ul = el('ul', 'flist'); s.texts.slice(0, 8).forEach(f => ul.append(el('li', null, f))); if (s.texts.length > 8) ul.append(el('li', 'dim', '… und ' + (s.texts.length - 8) + ' weitere')); t.append(ul); }
    if (s.track) t.append(el('div', 'lbl', 'Letzte Textspur'), el('div', 'mono', 'Render/' + s.track));
    // Bilder
    const im = $('pv-images'); im.replaceChildren();
    if (!s.images.length) im.append(el('p', 'dim', 'Noch keine Bilder. Leg Hintergrund und Tiefenkarte (PNG, JPG) in den Ordner oder zieh sie ins Fenster.'));
    for (const rel of s.images) {
      const card = el('div', 'thumb');
      const img = el('img'); img.src = mediaUrl(s.id, rel, true); img.alt = rel; img.loading = 'lazy';
      const roles = el('div', 'roles');
      const bg = btn('Hintergrund', 'tog r-bg', async () => refresh(await call(api.role(s.id, 'background', s.background === rel ? null : rel))));
      const dm = btn('Tiefenkarte', 'tog r-dm', async () => refresh(await call(api.role(s.id, 'depthMap', s.depthMap === rel ? null : rel))));
      bg.classList.toggle('on', s.background === rel); dm.classList.toggle('on', s.depthMap === rel);
      roles.append(bg, dm);
      card.append(img, el('div', 'tname', rel), roles);
      im.append(card);
    }
    // Videos
    const v = $('pv-videos'); v.replaceChildren();
    if (!s.videos.length) v.append(el('p', 'dim', 'Noch keine Videos.'));
    else { const ul = el('ul', 'flist'); for (const f of s.videos) ul.append(el('li', null, f)); v.append(ul); }
    if (s.truncated) v.append(el('p', 'warn', 'Sehr viele Dateien im Ordner: Lyricster zeigt nur die ersten 4000.'));
  }

  async function measure(auto) {
    if (!current) return;
    const id = current.id;
    if (!auto) toast('Messe Länge und Tempo …');
    const r = await api.analyse(id);
    if (!current || current.id !== id) return;
    if (r.ok) refresh(r.data); else toast('Messen ging nicht: ' + r.error);
  }

  // ---------- Import und Entfernen ----------
  async function doImport(promise) {
    const r = await promise;
    if (!r.ok) { toast(r.error); return; }
    if (!r.data) return;              // Dialog abgebrochen
    refresh(r.data.status);
    const res = r.data.results, bad = res.filter(x => !x.ok);
    toast(res.filter(x => x.ok).length + ' Datei(en) übernommen' + (bad.length ? ', ' + bad.length + ' nicht' : ''));
    if (bad.length) {
      const b = openModal('Import');
      const ul = el('ul', 'flist'); for (const x of res) ul.append(el('li', x.ok ? null : 'err', x.file + ': ' + x.msg)); b.append(ul);
    }
    if (res.some(x => x.ok && x.kind === 'audio' && x.msg === 'kopiert') && current.audio && !current.audio.measured) measure(true);
  }
  $('pv-import').onclick = () => current && doImport(api.importDialog(current.id));
  $('pv-reveal').onclick = () => current && api.reveal(current.id);
  $('pv-refresh').onclick = async () => current && refresh(await call(api.open(current.id)));
  $('pv-unlink').onclick = () => {
    if (!current) return;
    const s = current, b = openModal('Aus Liste entfernen');
    b.append(el('p', null, '«' + s.name + '» verschwindet nur aus der Liste von Lyricster. Der Ordner und alle Dateien darin bleiben, wie sie sind. Du kannst ihn jederzeit wieder hinzufügen.'), el('div', 'mono', s.dir));
    const row = el('div', 'row end');
    row.append(btn('Abbrechen', 'close', closeModal), btn('Aus Liste entfernen', 'pv-remove', async () => { await call(api.remove(s.id)); closeModal(); showList(); toast('Aus der Liste entfernt'); }));
    b.append(row);
  };
  api.onProgress(p => toast('Kopiere ' + p.file + ' …'));

  // Ziehen und Ablegen: in der Projektliste Ordner hinzufügen, in der Projektansicht Dateien kopieren
  let dragDepth = 0;
  const where = () => !$('project').hidden && current ? 'project' : !$('projects').hidden ? 'projects' : null;
  window.addEventListener('dragenter', e => {
    const w = where(); if (!w) return; e.preventDefault(); dragDepth++;
    $('drop-text').textContent = w === 'project' ? 'Dateien hier ablegen' : 'Songordner hier ablegen';
    $('drop-sub').textContent = w === 'project' ? 'Audio, Bilder, Videos und Text werden in den Songordner kopiert' : 'Der Ordner kommt in die Liste, es wird nichts kopiert';
    $('drop').classList.add('on');
  });
  window.addEventListener('dragover', e => { e.preventDefault(); });
  window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('drop').classList.remove('on'); } });
  window.addEventListener('drop', e => {
    e.preventDefault(); dragDepth = 0; $('drop').classList.remove('on');
    const w = where(); if (!w) return;
    const paths = [...(e.dataTransfer.files || [])].map(f => api.pathFor(f)).filter(Boolean);
    if (!paths.length) return;
    if (w === 'project') doImport(api.import(current.id, paths));
    else addFolders(api.add(paths));
  });
});
