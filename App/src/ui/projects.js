// Lyricster · v0.3.8.0 · Build 68 · 2026-11-29
// Oberfläche Phase B: Projekte als frei gewählte Songordner (F10). Liste, Ordner hinzufügen (Dialog oder Ziehen),
// Projektansicht, Import, Audio-Messung, Hintergrund und Tiefenkarte, aus Liste entfernen, neu verknüpfen.
'use strict';
window.addEventListener('lyr-ready', () => {
  const { $, el, btn, openModal, closeModal, toast, show } = window.LYR_UI;
  const api = window.lyr.prj;
  let current = null, atmoOpen = false;   // atmoOpen: Klappmenü Atmosphäre offen              // offenes Projekt (Status)

  const mmss = s => { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const mediaUrl = (id, rel, thumb) => 'lyr-media://song/' + id + '/' + rel.split('/').map(encodeURIComponent).join('/') + (thumb ? '?thumb=1' : '');
  const SEC = ['#e8a33d', '#ff2d78', '#9040f0', '#2a6bff', '#1ba3a8', '#22b04a'];   // Farben wie StageMate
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
      c.style.setProperty('--sec', SEC[list.indexOf(s) % SEC.length]);   // jede Karte in ihrer Farbe (wie StageMate)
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
  $('pv-back').onclick = () => cat ? openCat(null) : showList();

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
    show('project'); openCat(null);
    current = await call(api.open(id));
    paint(); tellPlayer();
    if (current.audio && (!current.audio.measured || (!current.click && current.audios.some(f => current.roles[f] === 'click')))) measure(true);
  }
  function refresh(st) { current = st || current; paint(); tellPlayer(); }
  // Abspieler in der Kopfzeile (Build 85) wissen lassen, welcher Song offen ist
  const tellPlayer = () => window.dispatchEvent(new CustomEvent('lyr-current', { detail: current }));
  // Beim Ziehen eines Bildes (Build 93): gleich zu den Songteil-Kacheln scrollen, am oberen und unteren Rand weiterscrollen
  const dragScroll = (() => {
    let view = null, y = -1, raf = 0, t = 0;
    const over = e => { y = e.clientY; };
    const tick = () => {
      if (!view) return;
      const b = view.getBoundingClientRect(), edge = 90;
      let v = 0;
      if (y >= 0 && y < b.top + edge) v = -Math.ceil((b.top + edge - y) / 4);
      else if (y > b.bottom - edge) v = Math.ceil((y - (b.bottom - edge)) / 4);
      if (v) view.scrollTop += Math.max(-30, Math.min(30, v));
      raf = requestAnimationFrame(tick);
    };
    return {
      start(v, tiles) {
        if (!v) return; view = v; y = -1;
        document.addEventListener("dragover", over, true);
        // Kacheln noch nicht ganz sichtbar: nach dem Packen hinunterscrollen, so dass sie unten im Bild stehen
        t = setTimeout(() => { const tb = tiles.getBoundingClientRect(), vb = v.getBoundingClientRect(); if (tb.top > vb.bottom - 120 || tb.bottom > vb.bottom) v.scrollTo({ top: v.scrollTop + Math.min(tb.top - vb.top - 60, tb.bottom - vb.bottom + 20), behavior: "smooth" }); }, 120);
        raf = requestAnimationFrame(tick);
      },
      stop() { clearTimeout(t); cancelAnimationFrame(raf); document.removeEventListener("dragover", over, true); view = null; }
    };
  })();
  // Anzeige eines Pfads: «@Schlüssel/…» aus einem weiteren Ordner zeigt den Ordnernamen
  function label(rel) {
    const m = /^@([0-9a-f]{6})\/(.+)$/.exec(rel || '');
    if (!m || !current) return rel;
    const f = (current.folders || []).find(x => x.key === m[1]);
    return (f ? f.dir.split(/[\\/]/).pop() : 'Ordner') + ' › ' + m[2];
  }
  const ROLES = ['master', 'click', 'drums', 'snare', 'bass', 'gitarre', 'gesang', 'effekt', 'ignore'];
  const ROLE_NAMES = { master: 'Master', click: 'Click', drums: 'Drums', snare: 'Snare', bass: 'Bass', gitarre: 'Gitarre', gesang: 'Gesang', effekt: 'Effekt', ignore: 'nicht verwenden' };
  // Songnamen ändern (Klick auf den Titel)
  $('pv-name').onclick = () => {
    if (!current) return;
    const s = current, b = openModal('Songname');
    b.append(el('p', null, 'Der Songname bestimmt die Dateien von Lyricster im Hauptordner (' + s.name + '.txt, ' + s.name + '_Timing.json, ' + s.name + '_Projekt.json). Gibt es sie schon, werden sie mit umbenannt.'));
    const inp = el('input', 'inp'); inp.value = s.name; inp.maxLength = 60;
    const msg = el('div', 'msg err'), row = el('div', 'row end');
    const go = async () => { const r = await api.setName(s.id, inp.value.trim()); if (!r.ok) { msg.textContent = r.error; return; } closeModal(); refresh(r.data); toast('Songname: ' + r.data.name); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    row.append(btn('Abbrechen', 'close', closeModal), btn('Übernehmen', 'pl-create', go));
    b.append(inp, msg, row); setTimeout(() => { inp.focus(); inp.select(); }, 50);
  };

  // ---------- Kategorien (Housi 29.11.2026): Übersicht mit Kacheln, jede öffnet ihren Bereich als eigene Seite ----------
  let cat = null;   // offener Bereich, null = Übersicht
  function openCat(k) {
    cat = k;
    $('project').classList.toggle('cat-open', !!k);
    document.querySelectorAll('#project .panel').forEach(p => p.classList.toggle('active', p.dataset.cat === k));
    $('pv-back').firstChild.textContent = k ? '‹ Übersicht' : '‹ Projekte';
    $('project').scrollTop = 0;
  }
  function paintTiles(s) {
    const box = $('pv-tiles'); box.replaceChildren();
    const fx = s.fx || {}, at = fx.atmo || {};
    const atOn = Object.entries(at).filter(([, v]) => v && v.an).map(([k]) => ({ nebel: 'Nebel', glut: 'Glut', asche: 'Asche', regen: 'Regen', schnee: 'Schnee', blaetter: 'Blätter', kraehen: 'Krähen', fledermaeuse: 'Fledermäuse', schatten: 'Schatten', blitze: 'Blitze', laser: 'Laser', augen: 'Augen', scheinwerfer: 'Scheinwerfer', farblicht: 'Farblicht', strobo: 'Strobo', balken: 'Balken', kreis: 'Kreis', welle: 'Welle' })[k] || k);
    const run = (RS.jobs || []).find(j => j.projectId === s.id && (j.state === 'läuft' || j.state === 'wartet'));
    const lastVid = (s.renders || [])[0];
    const T = [
      ['ordner', 'slate', '📁', 'Ordner', [(s.folders || []).length + ' Ordner' + ((s.folders || []).some(f => f.missing) ? ' · einer fehlt' : '')], (s.folders || []).some(f => f.missing) ? 'no' : 'ok'],
      ['audio', 'teal', '🎵', 'Audio', s.audio ? [label(s.audio.file).split(/[\/›]/).pop().trim(), (s.audio.bpm ? s.audio.bpm + ' bpm' : 'noch nicht gemessen') + (s.audios.length > 1 ? ' · ' + s.audios.length + ' Spuren' : '')] : ['Noch kein Audio'], s.audio ? 'ok' : 'no'],
      ['text', 'blue', '⏱', 'Text und Timing', s.text ? [s.text.lines + ' Zeilen in ' + s.text.sections + ' Songteilen', s.timing ? 'Timing ' + s.timing.done + '/' + s.timing.total : 'noch nicht getippt'] : ['Noch kein Text'], !s.text ? 'no' : s.timing && s.timing.done >= s.timing.total ? 'ok' : 'half'],
      ['schreiben', 'amber', '✍', 'Text schreiben', ['Textblatt, PDF und DOCX', 'Import und Aufräumen'], null],
      ['effekte', 'violet', '✨', 'Effekte und Atmosphäre', [fx.exists ? 'eigenes Drehbuch' : 'Standardwerte', atOn.length ? atOn.slice(0, 4).join(', ') + (atOn.length > 4 ? ' …' : '') : 'keine Atmosphäre'], fx.exists ? 'ok' : 'half'],
      ['video', 'pink', '🎬', 'Render/Export', run ? [run.message || 'rendert …'] : lastVid ? [lastVid.file.replace(/^Render\//, ''), 'zuletzt gerendert'] : [s.background ? 'Video mit Hintergrund' : 'Textspur auf Schwarz', 'noch nichts gerendert'], run ? 'half' : lastVid ? 'ok' : null],
      ['bilder', 'amber', '🖼', 'Bilder', [s.background ? 'Hintergrund ✓' : (s.images.length ? s.images.length + ' Bild(er), kein Hintergrund' : 'Keine Bilder'), s.depthMap ? 'Tiefenkarte ✓' : 'keine Tiefenkarte'], s.background ? 'ok' : s.images.length ? 'half' : 'no'],
      ['videos', 'green', '📼', 'Videos', [(s.videos || []).length ? s.videos.length + ' Video(s) im Ordner' : 'Keine Videos im Ordner'], null],
      ['claude', 'violet', '🤖', 'Claude', ['im Gespräch einstellen', 'Prüfbilder, Drehbuch, Text'], null]
    ];
    for (const [k, sec, ico, title, lines, state] of T) {
      const c = el('button', 'ptile'); c.dataset.sec = sec; c.dataset.k = k;
      const h = el('div', 'pt-h'); h.append(el('span', 'pt-ic', ico), el('span', 'pt-t', title));
      if (state) h.append(el('span', 'pt-dot ' + state));
      c.append(h); for (const l of lines) c.append(el('div', 'pt-l', l));
      c.onclick = () => {
        if (k === 'schreiben') return window.dispatchEvent(new CustomEvent('lyr-write', { detail: s }));
        if (k === 'claude') { if (!document.body.classList.contains('chat-on')) $('pv-claude').click(); return; }
        openCat(k);
      };
      box.append(c);
    }
  }

  function paint() {
    const s = current; if (!s) return;
    paintTiles(s);
    window.dispatchEvent(new CustomEvent('lyr-project', { detail: s.id }));   // für die Claude-Leiste
    $('pv-name').textContent = s.name;
    $('pv-name').title = 'Klick: Songnamen ändern';
    $('pv-dir').textContent = s.dir;
    // Ordner: Hauptordner (Lyricster schreibt hier) und weitere Ordner (nur lesen)
    const fo = $('pv-folders'); fo.replaceChildren();
    const ful = el('ul', 'rlist');
    for (const f of s.folders) {
      const li = el('li');
      li.append(el('span', 'grow', f.dir + (f.missing ? '  (nicht gefunden)' : '')), el('span', 'dim small', f.main ? 'Hauptordner · Lyricster speichert hier' : 'nur lesen'));
      if (!f.main) li.append(btn('Entfernen', 'f-remove', async () => refresh(await call(api.removeFolder(s.id, f.key)))));
      ful.append(li);
    }
    const frow = el('div', 'row'); frow.append(btn('Weitere Ordner hinzufügen …', 'f-add', async () => { const n = await call(api.addFolderDialog(s.id)); if (n) { refresh(n); measure(true); } }));
    fo.append(ful, frow, el('div', 'dim small', 'Weitere Ordner (z. B. Tracks oder Artwork an einem anderen Ort) liest Lyricster nur. Du kannst Ordner auch in dieses Fenster ziehen.'));
    // Audio: Liste mit Rollen; der Master ist das Haupt-Audio (TapTool, Renderer, Vorschau)
    const a = $('pv-audio'); a.replaceChildren();
    if (!s.audio) a.append(el('p', 'dim', 'Noch kein Audio. Leg eine WAV, MP3 oder FLAC in einen Ordner des Songs oder zieh sie ins Fenster.'));
    else {
      a.append(el('div', 'lbl', 'Master (Haupt-Audio)'), el('div', 'big', label(s.audio.file)));
      if (s.audios.length > 1) {
        const tbl = el('ul', 'rlist roles-list');
        for (const f of s.audios) {
          const li = el('li'), sel = el('select', 'sel small-sel');
          for (const r of ROLES) { const o = el('option', null, ROLE_NAMES[r]); o.value = r; o.selected = s.roles[f] === r; sel.append(o); }
          sel.onchange = async () => { const was = s.audio.file, wasRole = s.roles[f]; refresh(await call(api.audioRole(s.id, f, sel.value))); if ((current.audio && current.audio.file !== was) || wasRole === 'click' || sel.value === 'click') measure(true); };
          li.classList.toggle('master', s.roles[f] === 'master');
          li.append(el('span', 'grow', label(f)), sel);
          tbl.append(li);
        }
        a.append(el('div', 'lbl', 'Alle Audiodateien (' + s.audios.length + ') · Rolle erraten aus dem Namen, änderbar · die Spuren nutzt Lyricster ab Phase C2 für die Effekte'), tbl);
      }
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
        if (s.click && s.click.tempo && s.click.tempo.length) {
          const tm = s.click.tempo.map((x, i) => x.bpm + ' bpm' + (i ? ' ab ' + mmss(x.t) : '')).join(' → ');
          a.append(el('div', 'lbl', 'Tempo aus der Click-Spur (' + s.click.beats + ' Schläge' + (s.click.perBar ? ', ' + s.click.perBar + ' pro Takt' : '') + ')'), el('div', 'big', tm),
            el('p', 'dim small', 'Der Renderer setzt die Effekte auf jeden Klick, auch nach Tempowechseln.'));
        } else if (s.audios.some(f => s.roles[f] === 'click')) a.append(el('p', 'dim small', 'Click-Spur erkannt: «Neu messen» liest das Tempo daraus.'));
        if (s.text && s.text.bpm && s.text.bpm !== s.audio.bpm) a.append(el('p', 'warn', 'Im Text steht @bpm ' + s.text.bpm + '. Der Renderer nimmt den Wert aus dem Text; ändern kannst du ihn im TapTool unter «Text».'));
      } else a.append(el('p', 'dim', 'Wird gemessen …'));
      const r = el('div', 'row'); r.append(btn('Neu messen', 'a-measure', () => measure(false))); a.append(r);
    }
    // Text und Timing
    const t = $('pv-text'); t.replaceChildren();
    if (s.text) {
      t.append(el('div', 'big', s.text.lines + ' Zeilen in ' + s.text.sections + ' Songteilen'));
      if (s.lineFiles.length > 1) {
        const sel = el('select', 'sel');
        for (const c of s.lineFiles) { const o = el('option', null, c.file + ' · ' + c.lines + ' Zeilen' + (c.template ? ' (leere Vorlage)' : '')); o.value = c.file; o.selected = c.file === s.text.file; sel.append(o); }
        sel.onchange = async () => refresh(await call(api.textFile(s.id, sel.value)));
        t.append(el('div', 'lbl', 'Zeilendatei (' + s.lineFiles.length + ' im Hauptordner)'), sel);
      } else t.append(el('div', 'dim small', s.text.file));
      if (s.text.audio && s.audio && s.text.audio.toLowerCase() !== s.audio.file.split('/').pop().toLowerCase())
        t.append(el('p', 'dim small', 'Im Text steht @audio ' + s.text.audio + '. Das TapTool spielt trotzdem deinen Master (' + label(s.audio.file) + ').'));
      if (s.timing) {
        const bar = el('div', 'bar ok'), fill = el('i'); fill.style.width = (s.timing.done / s.timing.total * 100).toFixed(1) + '%'; bar.append(fill);
        t.append(el('div', 'lbl', 'Timing: ' + s.timing.done + ' von ' + s.timing.total + ' Zeilen getippt'), bar);
      } else t.append(el('p', 'dim', 'Noch nicht getippt.'));
    } else t.append(el('p', 'dim', 'Noch keine Zeilendatei (' + s.name + '.txt). Leg sie im TapTool an und füg deinen Liedtext ein.'));
    { const r = el('div', 'row');
      r.append(s.text ? btn('TapTool öffnen', 't-open', () => openTap(false)) : btn('Text anlegen und TapTool öffnen', 't-new', () => openTap(true)));
      r.append(btn(s.text ? 'Text schreiben' : 'Text schreiben oder importieren', 't-write', () => window.dispatchEvent(new CustomEvent('lyr-write', { detail: s }))));
      if (!s.text && !s.audio) r.lastChild.disabled = true;
      t.append(r); }
    if (s.texts.length) { t.append(el('div', 'lbl', 'Textdateien im Ordner')); const ul = el('ul', 'flist'); s.texts.slice(0, 8).forEach(f => ul.append(el('li', null, f))); if (s.texts.length > 8) ul.append(el('li', 'dim', '… und ' + (s.texts.length - 8) + ' weitere')); t.append(ul); }
    paintRender();
    paintFx();
    // Bilder
    const im = $('pv-images'); im.replaceChildren();
    // Verfügbare Bilder klappbar (Build 96); offen oder zu bleibt gemerkt
    { const fold = $('pv-imgfold'), sum = $('pv-imgsum');
      if (!fold.dataset.init) { fold.dataset.init = 1; fold.open = localStorage.getItem('lyr-imgfold') !== 'zu'; fold.addEventListener('toggle', () => localStorage.setItem('lyr-imgfold', fold.open ? 'offen' : 'zu')); }
      const bgN = s.images.filter(x => !/depth|tiefe/i.test(x)).length;
      sum.textContent = 'Verfügbare Bilder (' + s.images.length + (bgN < s.images.length ? ', davon ' + (s.images.length - bgN) + (s.images.length - bgN === 1 ? ' Tiefenkarte' : ' Tiefenkarten') : '') + ')' + (s.background ? ' · Hintergrund: ' + label(s.background).split(/[/›]/).pop().trim() : ''); }
    if (!s.images.length) im.append(el('p', 'dim', 'Noch keine Bilder. Leg Hintergrund und Tiefenkarte (PNG, JPG) in den Ordner oder zieh sie ins Fenster.'));
    for (const rel of s.images) {
      const card = el('div', 'thumb');
      const img = el('img'); img.src = mediaUrl(s.id, rel, true); img.alt = rel; img.loading = 'lazy';
      const roles = el('div', 'roles');
      const bg = btn('Hintergrund', 'tog r-bg', async () => refresh(await call(api.role(s.id, 'background', s.background === rel ? null : rel))));
      const dm = btn('Tiefenkarte', 'tog r-dm', async () => refresh(await call(api.role(s.id, 'depthMap', s.depthMap === rel ? null : rel))));
      bg.classList.toggle('on', s.background === rel); dm.classList.toggle('on', s.depthMap === rel);
      roles.append(bg, dm);
      card.dataset.rel = rel;
      // Ziehen auf einen Songteil (Build 92)
      card.draggable = true; img.draggable = false;
      card.ondragstart = e => { e.dataTransfer.setData("application/x-lyr-img", rel); e.dataTransfer.effectAllowed = "copy"; const p = document.querySelector(".bgtiles"); if (p) { p.classList.add("dragging"); dragScroll.start(card.closest(".view"), p); } };
      card.ondragend = () => { const p = document.querySelector(".bgtiles"); if (p) p.classList.remove("dragging"); dragScroll.stop(); };
      card.append(img, el('div', 'tname', label(rel)), roles);
      im.append(card);
    }
    // Zeichen (Build 88): ✓ = in diesem Projekt verwendet, ↗ = in einem anderen Projekt verwendet (Name im Hinweis)
    if (s.images.length) call(api.imageUse(s.id)).then(u => {
      if (!u || !current || current.id !== s.id) return;
      for (const card of im.querySelectorAll('.thumb')) {
        const rel = card.dataset.rel, h = (u.here || {})[rel], o = (u.other || {})[rel];
        if (!h && !o) continue;
        const marks = el('div', 'imarks');
        if (h) { const m = el('span', 'imark here', '✓'); m.title = 'In diesem Projekt verwendet: ' + h.join(', '); marks.append(m); }
        if (o) { const m = el('span', 'imark other', '↗'); m.title = 'In einem anderen Projekt verwendet: ' + o.join('; '); marks.append(m); }
        card.append(marks);
      }
    }).catch(() => {});
    // Hintergrund pro Songteil (Build 87, Kacheln Build 92): Bild aus der Galerie auf einen Songteil ziehen; gleiche Songteile (Chorus 1, 2, 3) gemeinsam
    const bp = $('pv-bgparts'); bp.replaceChildren();
    const teilNamen = [...new Set((s.text && s.text.names) || [])];
    if (s.background && teilNamen.length && s.images.length > 1) {
      const isDepth = f => /depth|tiefe/i.test(f);
      const guessDepth = f => { const base = f.split('/').pop().replace(/\.[^.]+$/, '').replace(/[_ -]*(hintergrund|background|bg)$/i, '').toLowerCase(); return s.images.find(x => isDepth(x) && x.split('/').pop().toLowerCase().startsWith(base)) || null; };
      const short = f => label(f).split(/[/›]/).pop().trim();
      // Gruppen: «Chorus 1», «Chorus 2» → «Chorus»; verbunden, wenn alle Teile dasselbe Bild haben, oder wie zuletzt geschaltet (pro Projekt gemerkt)
      const grp = n => n.replace(/\s*\d+$/, '').trim() || n;
      const groups = {}; for (const n of teilNamen) (groups[grp(n)] = groups[grp(n)] || []).push(n);
      const linkKey = 'lyr-bglink:' + s.id;
      let links = {}; try { links = JSON.parse(localStorage.getItem(linkKey) || '{}') || {}; } catch (_) {}
      if (Array.isArray(links)) links = {};
      const same = g => new Set(groups[g].map(n => JSON.stringify((s.bgParts || {})[n] || {}))).size === 1;
      const linked = g => groups[g].length > 1 && (g in links ? links[g] : same(g));
      const targets = n => linked(grp(n)) ? groups[grp(n)] : [n];
      const setParts = async (names, bg, depth) => {
        let r = null; for (const n of names) r = await call(api.bgPart(s.id, n, bg || null, bg ? (depth || null) : null));
        if (r) refresh(r);
      };
      const assign = (n, bg) => setParts(targets(n), bg, bg ? guessDepth(bg) : null);
      bp.append(el('div', 'lbl', 'Hintergrund pro Songteil'), el('div', 'dim small', 'Zieh ein Bild aus der Galerie oben auf einen Songteil, oder klick den Songteil an und wähl das Bild. Ohne eigenes Bild gilt der Hintergrund oben. Beim Wechsel blendet das Bild in einer Sekunde über, kurz bevor der Songteil beginnt. Eine passende Tiefenkarte (Name mit «depth» oder «Tiefe») kommt von selbst dazu.'));
      // Schalter «alle gleich» für Songteile, die mehrmals vorkommen
      const multi = Object.keys(groups).filter(g => groups[g].length > 1);
      if (multi.length) {
        const lr = el('div', 'row bglinks');
        for (const g of multi) {
          const b = btn('🔗 alle ' + g + ' gleich', 'tog small', () => {
            const on = !linked(g); links[g] = on; localStorage.setItem(linkKey, JSON.stringify(links));
            // Beim Verbinden übernehmen alle das Bild des ersten Teils
            if (on && !same(g)) { const f = (s.bgParts || {})[groups[g][0]] || {}; setParts(groups[g], f.bg, f.depth); } else paint();
          });
          b.classList.toggle('on', linked(g)); b.title = linked(g) ? 'Ein Bild für ' + groups[g].join(', ') + ' (zum Trennen anklicken)' : 'Jeder ' + g + ' hat ein eigenes Bild (zum Verbinden anklicken)';
          lr.append(b);
        }
        bp.append(lr);
      }
      const tiles = el('div', 'bgtiles'), pick = el('div', 'bgpick'); pick.hidden = true;
      let openFor = null;
      const showPick = n => {
        pick.replaceChildren(); openFor = n;
        for (const t of tiles.children) t.classList.toggle('sel', t.dataset.part === n);
        const cur = (s.bgParts || {})[n] || {};
        const names = targets(n);
        pick.append(el('div', 'lbl', 'Bild für ' + (names.length > 1 ? names.join(', ') : n)));
        const row = el('div', 'bgpick-row');
        const opt = (src, text, bg, on) => { const o = el('div', 'bgopt' + (on ? ' on' : '')); o.tabIndex = 0; o.setAttribute('role', 'button'); o.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.onclick(); } }; const i = el('img'); i.src = mediaUrl(s.id, src, true); i.loading = 'lazy'; o.append(i, el('span', null, text)); o.onclick = () => { pick.hidden = true; assign(n, bg); }; return o; };
        row.append(opt(s.background, 'wie oben', null, !cur.bg));
        for (const f of s.images.filter(x => !isDepth(x) && x !== s.background)) row.append(opt(f, short(f), f, cur.bg === f));
        pick.append(row);
        if (cur.bg) {
          const dr = el('div', 'row bgdepth'), sd = el('select', 'sel small-sel'); sd.title = 'Tiefenkarte für dieses Bild';
          const d0 = el('option', null, 'ohne Tiefenkarte'); d0.value = ''; sd.append(d0);
          for (const f of s.images) { const o = el('option', null, label(f)); o.value = f; sd.append(o); }
          sd.value = cur.depth || '';
          sd.onchange = () => setParts(names, cur.bg, sd.value || null);
          dr.append(el('span', 'dim small', 'Tiefenkarte:'), sd); pick.append(dr);
        }
        pick.hidden = false;
      };
      for (const n of teilNamen) {
        const cur = (s.bgParts || {})[n] || {};
        const t = el('div', 'bgtile' + (cur.bg ? ' own' : '')); t.dataset.part = n; t.tabIndex = 0;
        t.title = 'Bild hierher ziehen oder anklicken';
        const img = el('img'); img.src = mediaUrl(s.id, cur.bg || s.background, true); img.alt = ''; img.loading = 'lazy';
        const cap = el('div', 'bgcap'); cap.append(el('b', null, n), el('span', 'dim', cur.bg ? short(cur.bg) + (cur.depth ? ' · Tiefe' : '') : 'wie oben'));
        t.append(img, cap);
        if (linked(grp(n))) t.append(el('span', 'bglink', '🔗'));
        if (cur.bg) { const x = el('button', 'bgx', '×'); x.title = 'Zurück zu «wie oben»'; x.onclick = e => { e.stopPropagation(); assign(n, null); }; t.append(x); }
        t.onclick = () => { if (openFor === n && !pick.hidden) { pick.hidden = true; t.classList.remove('sel'); } else showPick(n); };
        t.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t.onclick(); } };
        t.ondragover = e => { if (e.dataTransfer.types.includes('application/x-lyr-img')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; t.classList.add('over'); for (const m of targets(n)) { const o = tiles.querySelector('[data-part="' + CSS.escape(m) + '"]'); if (o) o.classList.add('over'); } } };
        t.ondragleave = () => { for (const o of tiles.querySelectorAll('.over')) o.classList.remove('over'); };
        t.ondrop = e => {
          const rel = e.dataTransfer.getData('application/x-lyr-img'); if (!rel) return;
          e.preventDefault(); e.stopPropagation(); for (const o of tiles.querySelectorAll('.over')) o.classList.remove('over');
          if (isDepth(rel)) { toast('Das ist eine Tiefenkarte. Zieh das Bild selbst auf den Songteil'); return; }
          assign(n, rel === s.background ? null : rel);
        };
        tiles.append(t);
      }
      bp.append(tiles, pick);
    }
    // Videos
    const v = $('pv-videos'); v.replaceChildren();
    if (!s.videos.length) v.append(el('p', 'dim', 'Noch keine Videos.'));
    else { const ul = el('ul', 'flist'); for (const f of s.videos) ul.append(el('li', null, label(f))); v.append(ul); }
    if (s.truncated) v.append(el('p', 'warn', 'Sehr viele Dateien im Ordner: Lyricster zeigt nur die ersten 4000.'));
  }

  // ---------- Effekt-Drehbuch (Phase C2) ----------
  const KIND_NAMES = { chorus: 'Chorus', verse: 'Verse', break: 'Break', clean: 'Clean (ruhig)', '2step': '2Step', breakdown: 'Breakdown', schluss: 'Schluss' };
  const autoKind = sec => { const s = sec.toLowerCase(); return s.startsWith('chorus') ? 'chorus' : s.startsWith('verse') ? 'verse' : s.startsWith('break') && !s.startsWith('breakdown') ? 'break' : s.startsWith('clean') ? 'clean' : s.startsWith('2step') ? '2step' : s.startsWith('breakdown') ? 'breakdown' : s.startsWith('schluss') ? 'schluss' : 'verse'; };
  function paintFx() {
    const s = current, box = $('pv-fx'); if (!s || !box) return;
    box.replaceChildren();
    const fx = s.fx || {};
    box.append(el('p', 'dim small', (fx.exists ? fx.file + ' im Hauptordner. ' : 'Noch kein Drehbuch: es gelten Standardwerte. ') + 'Hier steht, was nur für diesen Song gilt; die Effekte selbst wählt der Renderer pro Songteil. Änderungen wirken ab dem nächsten Prüfbild oder Render.'));
    const grid = el('div', 'fxgrid');
    const field = (label, value, hint) => { const w = el('label', 'fx'); const inp = el('input', 'inp'); inp.value = value; w.append(el('span', 'lbl', label), inp); if (hint) w.append(el('span', 'dim small', hint)); grid.append(w); return inp; };
    const titel = field('Titel', fx.titel || s.name, 'im Intro nach dem Logo; beginnt der Gesang gleich am Anfang, im Abspann vor dem Logo');
    const hook = field('Hook', fx.hook || '', 'Zeilen mit diesem Wort bekommen den Hook-Auftritt');
    const rot = field('Rote Wörter', (fx.rot || []).join(', '), 'mit Komma getrennt, z. B. Mässer, Bluet');
    // Farbe dieser Wörter (Housi 05.12.2026): Vorgaben oder frei wählen
    const rotF = el('input', 'rotfarbe'); rotF.type = 'color'; rotF.value = /^#[0-9a-f]{6}$/i.test(fx.rotfarbe || '') ? fx.rotfarbe : '#ff2a1a'; rotF.title = 'Farbe frei wählen';
    const rotRow = el('span', 'rotrow');
    for (const [c, n] of [['#ff2a1a', 'Rot'], ['#ff7a1a', 'Orange'], ['#ffd23a', 'Gelb'], ['#d4af37', 'Gold'], ['#3aff6a', 'Grün'], ['#3a8dff', 'Blau'], ['#b48cff', 'Violett'], ['#ff2d78', 'Pink'], ['#ffffff', 'Weiss']]) {
      const b = btn('', 'rotdot', () => { rotF.value = c; paintDots(); }); b.style.setProperty('--dot', c); b.title = n; b.dataset.c = c; rotRow.append(b);
    }
    const paintDots = () => rotRow.querySelectorAll('.rotdot').forEach(b => b.classList.toggle('on', b.dataset.c === rotF.value.toLowerCase()));
    rotF.addEventListener('input', paintDots); rotRow.append(rotF); paintDots();
    rot.parentElement.insertBefore(rotRow, rot.nextSibling);
    const silben = field('Silbenzeilen im Schluss', (fx.silben || []).join(' | '), 'mit | getrennt; Bindestrich trennt Silben, z. B. so scheiss e-gal');
    // Links im Abspann (Build 96): Auswahl aus «Meine Links» in den Einstellungen, höchstens 4
    const myLinks = ((window.LYR_UI.getSettings && window.LYR_UI.getSettings()) || {}).links || [];
    const linkSel = new Set((fx.links || []).filter(x => typeof x === 'string'));
    const lw = el('label', 'fx'); lw.append(el('span', 'lbl', 'Links im Abspann'));
    const lrow = el('div', 'row linkchips');
    for (const x of [...myLinks, ...[...linkSel].filter(v => !myLinks.includes(v))]) {
      const b = btn(x, 'tog small', () => { if (!b.classList.contains('on') && linkSel.size >= 4) { toast('Höchstens 4 Links im Abspann'); return; } b.classList.toggle('on'); b.classList.contains('on') ? linkSel.add(x) : linkSel.delete(x); });
      b.classList.toggle('on', linkSel.has(x)); if (!myLinks.includes(x)) b.title = 'Nicht mehr in «Meine Links»'; lrow.append(b);
    }
    if (!lrow.children.length) lrow.append(el('span', 'dim small', 'Noch keine Links: trag sie in den Einstellungen unter «Meine Links» ein.'));
    lw.append(lrow, el('span', 'dim small', 'Anklicken = im Abspann unter dem Logo (höchstens 4). Im Video nur Text; anklickbar machst du sie auf der Plattform.'));
    grid.append(lw);
    const links = { get value() { return [...myLinks, ...[...linkSel].filter(v => !myLinks.includes(v))].filter(v => linkSel.has(v)); } };
    const wfw = field('Wort für Wort (Screams)', Array.isArray(fx.wortfuerwort) ? fx.wortfuerwort.join(', ') : (fx.wortfuerwort === 'aus' ? 'aus' : ''), 'leer = automatisch bei lauten Zeilen · Songteile mit Komma, z. B. Breakdown, Chorus 3 · aus = nie; braucht eine Gesangsspur');
    // Logo (Build 96): automatisch = am Anfang, wenn der Gesang erst nach 7 s beginnt, sonst als Abspann nach der letzten Zeile
    const logo = el('select', 'sel small-sel fx-logo'); logo.title = 'Housis Logo im Video';
    for (const [v, t] of [['auto', 'Logo: automatisch'], ['anfang', 'Logo: am Anfang'], ['ende', 'Logo: als Abspann'], ['aus', 'Logo: aus']]) { const o = el('option', null, t); o.value = v; logo.append(o); }
    logo.value = fx.logo === false ? 'aus' : fx.logo === 'anfang' || fx.logo === 'ende' ? fx.logo : 'auto';
    // Effekte aus den Stems (Phase C2b): Kick pumpt, Snare ruckt, Becken blitzt am Rand, Drop = Druckwelle, Glow atmet mit dem Gesang
    const used = ['drums', 'snare', 'effekt', 'gesang', 'bass', 'gitarre'].filter(r => s.audios.some(f => s.roles[f] === r));
    const evOn = fx.ereignisse !== false;
    const ev = btn('', 'tog fx-ev', () => { ev.classList.toggle('on'); ev.firstChild.textContent = evText(ev.classList.contains('on')); });
    const evText = on => 'Effekte aus den Stems: ' + (on ? 'ein' : 'aus');
    ev.textContent = evText(evOn); ev.classList.toggle('on', evOn); ev.disabled = !used.length;
    const mid = btn('', 'tog fx-mid', () => { mid.classList.toggle('on'); mid.firstChild.textContent = midText(mid.classList.contains('on')); });
    const midText = on => 'Aktuelle Zeile in der Mitte: ' + (on ? 'ein' : 'aus');
    mid.textContent = midText(fx.mittig !== false); mid.classList.toggle('on', fx.mittig !== false);
    // Tiefe (Phase E): ab welcher Helligkeit der Tiefenkarte das Bild vor dem Text liegt (wie Schwellwert Video 1/2 in Magix)
    const tf = fx.tiefe === false ? null : (fx.tiefe || { von: 60, bis: 76 });
    const dep = btn('', 'tog fx-dep', () => { dep.classList.toggle('on'); dep.firstChild.textContent = depText(dep.classList.contains('on')); });
    const depText = on => 'Text hinter dem Vordergrund: ' + (on ? 'ein' : 'aus');
    dep.textContent = depText(!!tf); dep.classList.toggle('on', !!tf); dep.disabled = !s.depthMap;
    if (!s.depthMap) dep.title = 'Braucht eine Tiefenkarte (unter Bilder)';
    const tVon = field('Tiefe von (%)', tf ? tf.von : 60, 'darunter steht der Text vorne; höher = weniger verdeckt (wie Schwellwert Video 1 in Magix)');
    const tBis = field('Tiefe bis (%)', tf ? tf.bis : 76, 'ab hier liegt das Bild ganz vor dem Text; nah an «von» = harte Kante (wie Schwellwert Video 2)');
    tVon.type = tBis.type = 'number'; tVon.min = tBis.min = 0; tVon.max = tBis.max = 100;
    // KI-Hinweis (Build 77): steht in den Metadaten des Videos mit Hintergrund; dieselbe Zeile gehört in die Videobeschreibung
    const kiOn = !(fx.ki && fx.ki.an === false);
    const ki = btn('', 'tog fx-ki', () => { ki.classList.toggle('on'); ki.firstChild.textContent = kiText(ki.classList.contains('on')); });
    const kiText = on => 'KI-Hinweis im Video: ' + (on ? 'ein' : 'aus');
    ki.textContent = kiText(kiOn); ki.classList.toggle('on', kiOn);
    const kiTxt = field('KI-Hinweis', (fx.ki && fx.ki.text) || 'Hintergrundbilder mit KI erstellt', 'kommt in die Metadaten von Entwurf und Video; kopier die Zeile beim Hochladen in die Beschreibung (unter Rendern)');
    const rowB = el('div', 'row'); rowB.append(logo, ev, mid, dep, ki);
    // Atmosphäre (Phase E2): Nebel, Glut, Asche; nur im fertigen Video mit Hintergrund
    const at = fx.atmo || {}, atRows = {};
    // Klappmenü (Housi 05.12.2026): Kopfzeile zeigt, was eingeschaltet ist; offen/zu bleibt beim Speichern
    const atBox = el('details', 'atmo'); atBox.open = atmoOpen; atBox.addEventListener('toggle', () => { atmoOpen = atBox.open; });
    const atSum = el('summary', 'atsum'); atBox.append(atSum);
    atBox.append(el('div', 'dim small', 'Atmosphäre (nur im Video mit Hintergrund): Stärke 0 bis 100, Lage, und in welchen Songteilen. Krähen, Fledermäuse, Schatten, Blitze, Glut, Augen und Strobo reagieren auf Drops, Laser und Bühnenlicht auf den Takt, der Audiovisualizer auf die Musik selbst'));
    // Songteile zum Anklicken (Housi 29.11.2026); «ganzer Song» = keiner gewählt. Ältere Einträge wie «Chorus» wählen alle Chorus-Teile
    const partNames = [...new Set((s.text && s.text.names) || [])];
    // Gruppen (Build 86); Farben und Grösse je Art
    const F_AUGEN = [['#ffc22e', 'Gelb'], ['#ff2a1a', 'Rot'], ['#7dff3a', 'Grün'], ['#4dd4ff', 'Blau'], ['#f2f4ff', 'Weiss']];
    const F_LICHT = [['#fff1d6', 'Warmweiss'], ['#ffffff', 'Weiss'], ['#ff2a1a', 'Rot'], ['#ff2a6a', 'Pink'], ['#ffb02e', 'Bernstein'], ['#3a8dff', 'Blau'], ['#b48cff', 'Violett'], ['#3aff6a', 'Grün']];
    const F_VIS = [['#ffffff', 'Weiss'], ['#ff2a1a', 'Rot'], ['#ff7a1a', 'Orange'], ['#ffd23a', 'Gelb'], ['#3aff6a', 'Grün'], ['#4dd4ff', 'Blau'], ['#b48cff', 'Violett'], ['#ff2d78', 'Pink']];
    const EXTRA = { augen: { farben: F_AUGEN, def: '#ffc22e', groesse: true }, scheinwerfer: { farben: F_LICHT, def: '#fff1d6' }, farblicht: { farben: F_LICHT.slice(2), def: '#ff2a6a', tip: 'Startfarbe; wechselt jeden Takt durch passende Farben' }, strobo: { farben: F_LICHT.slice(0, 2), def: '#ffffff' },
      balken: { farben: F_VIS, def: '#ffffff', groesse: true }, kreis: { farben: F_VIS, def: '#ffffff', groesse: true }, welle: { farben: F_VIS, def: '#ffffff', groesse: true } };
    const GRUPPEN = { nebel: 'Wetter und Natur', kraehen: 'Wesen', blitze: 'Licht und Bühne', balken: 'Audiovisualizer' };
    for (const [k, name, d] of [['nebel', 'Nebel', { staerke: 50, lage: 'hinten' }], ['glut', 'Glut und Funken', { staerke: 50, lage: 'vorne' }], ['asche', 'Asche', { staerke: 40, lage: 'vorne' }],
      ['regen', 'Regen', { staerke: 50, lage: 'vorne' }], ['schnee', 'Schnee', { staerke: 40, lage: 'vorne' }], ['blaetter', 'Blätter', { staerke: 40, lage: 'vorne' }],
      ['kraehen', 'Krähen', { staerke: 40, lage: 'mitte' }], ['fledermaeuse', 'Fledermäuse', { staerke: 40, lage: 'mitte' }], ['schatten', 'Schatten', { staerke: 30, lage: 'vorne' }], ['augen', 'Augen', { staerke: 40, lage: 'hinten' }],
      ['blitze', 'Blitze', { staerke: 50, lage: 'hinten' }], ['laser', 'Laserstrahlen', { staerke: 50, lage: 'hinten' }], ['scheinwerfer', 'Scheinwerfer', { staerke: 50, lage: 'hinten' }], ['farblicht', 'Farblicht', { staerke: 50, lage: 'hinten' }], ['strobo', 'Strobo', { staerke: 30, lage: 'vorne' }],
      ['balken', 'Balken', { staerke: 70, lage: 'vorne' }], ['kreis', 'Kreis', { staerke: 70, lage: 'hinten' }], ['welle', 'Welle', { staerke: 60, lage: 'hinten' }]]) {
      if (GRUPPEN[k]) atBox.append(el('div', 'lbl atgrp', GRUPPEN[k]));
      const o = at[k] || {}, row = el('div', 'atrow');
      const parts = el('div', 'atparts');
      const on = btn('', 'tog fx-at', () => { on.classList.toggle('on'); on.firstChild.textContent = name + ': ' + (on.classList.contains('on') ? 'ein' : 'aus'); parts.hidden = !on.classList.contains('on'); });
      on.textContent = name + ': ' + (o.an ? 'ein' : 'aus'); on.classList.toggle('on', !!o.an);
      const st = el('input', 'inp small-inp'); st.type = 'number'; st.min = 0; st.max = 100; st.value = o.staerke ?? d.staerke; st.title = 'Stärke 0 bis 100';
      const lg = el('select', 'sel small-sel'); for (const [v, t] of [['hinten', 'hinter dem Text'], ['mitte', 'vor dem Text, hinter Bäumen und Figur'], ['vorne', 'ganz vorne']]) { const op = el('option', null, t); op.value = v; op.selected = (o.lage || d.lage) === v; lg.append(op); }
      row.append(on, st, el('span', 'dim small', '%'), lg);
      // Farbe und Grösse (Build 84 Augen, Build 86 Bühnenlicht und Audiovisualizer)
      let fb = null, gr = null, arten = null, anz = null;
      const X = EXTRA[k];
      if (X) {
        fb = el('select', 'sel small-sel'); fb.title = X.tip || 'Farbe';
        for (const [v, t] of X.farben) { const op = el('option', null, t); op.value = v; op.selected = (o.farbe || X.def) === v; fb.append(op); }
        row.append(fb);
        if (X.groesse) {
          gr = el('select', 'sel small-sel'); gr.title = 'Grösse';
          for (const [v, t] of [[60, 'klein'], [100, 'mittel'], [150, 'gross']]) { const op = el('option', null, t); op.value = v; op.selected = Number(o.groesse || 100) === v; gr.append(op); }
          row.append(gr);
        }
      }
      // Augen (Build 86): drei Arten, beliebig gemischt; einzeln = immer nur ein Paar
      if (k === 'augen') {
        const have = Array.isArray(o.arten) && o.arten.length ? o.arten : ['raubtier'];
        arten = [['raubtier', 'Raubtier'], ['daemon', 'Dämon'], ['spinne', 'Spinne']].map(([v, t]) => { const c = btn(t, 'tog fx-art', () => { c.classList.toggle('on'); if (!arten.some(a => a.classList.contains('on'))) c.classList.add('on'); }); c.dataset.v = v; c.classList.toggle('on', have.includes(v)); c.title = { raubtier: 'mandelförmig mit Schlitzpupille, schaut umher', daemon: 'runde Glut ohne Pupille, flackert', spinne: 'acht kleine Augen, gehen nacheinander an' }[v]; return c; });
        anz = el('select', 'sel small-sel'); anz.title = 'Wie viele Augen gleichzeitig';
        for (const [v, t] of [['mehrere', 'mehrere'], ['einzeln', 'einzeln']]) { const op = el('option', null, t); op.value = v; op.selected = (o.anzahl || 'mehrere') === v; anz.append(op); }
        row.append(...arten, anz);
      }
      atBox.append(row);
      let getParts;
      if (partNames.length) {
        const saved = (o.teile || []).map(x => String(x).toLowerCase());
        const chips = partNames.map(n => { const c = btn(n, 'tog fx-part'); c.classList.toggle('on', saved.some(p => n.toLowerCase() === p || (!partNames.some(x => x.toLowerCase() === p) && n.toLowerCase().startsWith(p)))); return c; });
        const all = btn('ganzer Song', 'tog fx-part all');
        const paintAll = () => all.classList.toggle('on', !chips.some(c => c.classList.contains('on')));
        all.onclick = () => { chips.forEach(c => c.classList.remove('on')); paintAll(); };
        chips.forEach(c => { c.onclick = () => { c.classList.toggle('on'); paintAll(); }; });
        paintAll(); parts.append(all, ...chips);
        getParts = () => chips.filter(c => c.classList.contains('on')).map(c => c.firstChild.textContent);
      } else {   // ohne Zeilendatei: eintippen wie bisher
        const te = el('input', 'inp'); te.placeholder = 'Songteile, z. B. Chorus, Breakdown (leer = ganzer Song)'; te.value = (o.teile || []).join(', ');
        parts.append(te); getParts = () => te.value;
      }
      parts.hidden = !o.an; atBox.append(parts);
      atRows[k] = { on, st, lg, getParts, fb, gr, arten, anz, name };
    }
    const paintSum = () => { const on = Object.values(atRows).filter(r => r.on.classList.contains('on')).map(r => r.name); atSum.replaceChildren(el('b', null, 'Atmosphäre'), el('span', 'dim small', on.length ? ' · ein: ' + on.join(', ') : ' · alle aus')); };
    paintSum(); atBox.addEventListener('click', e => { if (e.target.classList && e.target.classList.contains('fx-at')) setTimeout(paintSum, 0); });
    box.append(grid, rowB, atBox, el('p', 'dim small', used.length
      ? 'Benutzt werden die Spuren mit der Rolle ' + used.map(r => ({ drums: 'Drums (Kick, Snare, Becken)', snare: 'Snare', effekt: 'Effekt (Drops)', gesang: 'Gesang (Glow, Wort für Wort)', bass: 'Bass (Chugs)', gitarre: 'Gitarre (Chugs, Vibration)' })[r]).join(', ') + '. Rollen stellst du unter Audio ein.'
      : 'Keine Stems mit den Rollen Drums, Snare, Effekt, Gesang, Bass oder Gitarre: die Effekte folgen dem Beat aus dem Master.'));
    // Songteile: Art pro Teil (automatisch nach dem Namen oder fest)
    const names = [...new Set((s.text && s.text.names) || [])];
    const teile = {};
    if (names.length) {
      box.append(el('div', 'lbl', 'Songteile und ihre Art (bestimmt Auftritt und Stärke der Effekte)'));
      const ul = el('ul', 'rlist roles-list fx-teile');
      for (const n of names) {
        const li = el('li'), sel = el('select', 'sel small-sel');
        const o0 = el('option', null, 'automatisch: ' + KIND_NAMES[autoKind(n)]); o0.value = ''; sel.append(o0);
        for (const k of Object.keys(KIND_NAMES)) { const o = el('option', null, KIND_NAMES[k]); o.value = k; sel.append(o); }
        sel.value = (fx.teile || {})[n] || '';
        sel.onchange = () => { teile[n] = sel.value; };
        li.append(el('span', 'grow', n), sel); ul.append(li);
      }
      box.append(ul);
    }
    const row = el('div', 'row');
    row.append(btn('Drehbuch speichern', 'fx-save', async () => {
      const t = { ...(fx.teile || {}) }; for (const [k, v] of Object.entries(teile)) { if (v) t[k] = v; else delete t[k]; }
      refresh(await call(api.fx(s.id, { titel: titel.value, hook: hook.value, rot: rot.value, rotfarbe: rotF.value, silben: silben.value.split('|'), links: links.value, logo: logo.value === 'aus' ? false : logo.value === 'auto' ? true : logo.value, ereignisse: ev.classList.contains('on'), mittig: mid.classList.contains('on'), wortfuerwort: wfw.value, teile: t, tiefe: dep.classList.contains('on') ? { von: tVon.value, bis: tBis.value } : false, ki: { an: ki.classList.contains('on'), text: kiTxt.value },
        atmo: Object.fromEntries(Object.entries(atRows).map(([k, r]) => [k, { an: r.on.classList.contains('on'), staerke: r.st.value, lage: r.lg.value, teile: r.getParts(), ...(r.fb ? { farbe: r.fb.value } : {}), ...(r.gr ? { groesse: Number(r.gr.value) } : {}), ...(r.arten ? { arten: r.arten.filter(a => a.classList.contains('on')).map(a => a.dataset.v), anzahl: r.anz.value } : {}) }])) })));
      toast('Drehbuch gespeichert');
    }));
    box.append(row);
  }

  // ---------- TapTool (Phase C) ----------
  async function openTap(newText) {
    if (!current) return;
    const r = await call(window.lyr.tap.url(current.id, newText));
    if (window.LYR_PLAYER) window.LYR_PLAYER.pause();   // das TapTool spielt selbst
    if (r.needText) { toast(r.hasAudio ? 'Noch kein Text' : 'Zuerst eine Audiodatei in den Ordner legen'); return; }
    $('tv-name').textContent = current.name;
    show('tap');
    $('tv-frame').src = r.url;
    setTimeout(() => $('tv-frame').focus(), 300);
  }
  // für Zurück/Vor (app.js): wo bin ich, und wie komme ich wieder hin
  window.LYR_PRJ = { id: () => current && current.id, cat: () => cat, openProject, openCat, openTap, current: () => current, importWithTarget: f => importWithTarget(f) };
  $('tv-back').onclick = async () => { const id = current && current.id; show('project'); if (id) refresh(await call(api.open(id))); };

  // ---------- Textspur: Prüfbilder, Rendern, fertige Dateien (Phase C) ----------
  const R = window.lyr.rnd;
  let RS = { busy: false, jobs: [] };
  const fmtTime = s => s == null ? '' : s >= 60 ? Math.floor(s / 60) + ' min ' + String(Math.round(s % 60)).padStart(2, '0') + ' s' : Math.round(s) + ' s';
  const MB = n => (n / 1048576).toFixed(0) + ' MB';
  function paintRender() {
    const s = current, box = $('pv-render'); if (!s || !box) return;
    box.replaceChildren();
    if (!s.timing || !s.timing.done) { box.append(el('p', 'dim', 'Zum Rendern braucht es mindestens eine getippte Zeile (TapTool).')); return; }
    if (s.timing.done < s.timing.total) box.append(el('p', 'warn', 'Erst ' + s.timing.done + ' von ' + s.timing.total + ' Zeilen getippt: gerendert werden nur die getippten Zeilen. Gut für einen Test, zum Beispiel mit der Vorlage «Entwurf 720p».'));
    const mine = RS.jobs.filter(j => j.projectId === s.id);
    const run = mine.find(j => j.state === 'läuft' || j.state === 'wartet');
    const grid = el('div', 'rgrid'), left = el('div'), right = el('div');
    // Prüfbilder
    left.append(el('div', 'lbl', 'Prüfbilder: Zeiten in Sekunden (z. B. 13.5, 20, 95)'));
    const inp = el('input', 'inp'); inp.placeholder = '13.5, 20, 95';
    inp.value = s.timing.done ? defaultTimes(s) : '';
    const r1 = el('div', 'row');
    r1.append(btn('Prüfbilder machen', 'r-frames', async () => {
      const times = inp.value.split(/[,;\s]+/).map(x => Number(x.replace(',', '.'))).filter(x => !isNaN(x));
      await call(R.frames(s.id, times, rOpts().seite)); toast('Prüfbilder werden gemacht …');
    }));
    // Seitenverhältnis (Build 98): gilt für Prüfbilder und das Render-Fenster
    const seg = el('div', 'seg r-seite');
    for (const [v, n] of [['quer', '16:9 quer'], ['hoch', '9:16 hoch']]) { const x = btn(n, '', () => { rSave({ ...rOpts(), seite: v }); seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); }); x.dataset.v = v; x.classList.toggle('on', rOpts().seite === v); seg.append(x); }
    r1.append(seg);
    left.append(inp, r1);
    if (s.checks.length) {
      const g = el('div', 'checks');
      for (const rel of s.checks.slice(-12)) {
        const f = el('figure'), img = el('img'); img.src = mediaUrl(s.id, rel, false) + '?v=' + Date.now(); img.loading = 'lazy';
        img.onclick = () => { const b = openModal(rel.split('/').pop(), true); const d = el('div', 'bigimg'); const im = el('img'); im.src = img.src; d.append(im); b.append(d); };
        f.append(img, el('figcaption', null, rel.split('/').pop().replace(/^bild_0*/, '').replace('.png', ' s')));
        g.append(f);
      }
      left.append(g);
    }
    // Rendern und fertige Dateien
    const bgName = s.background ? s.background.split('/').pop() : null;
    const depthOn = !!s.depthMap && (s.fx || {}).tiefe !== false;
    right.append(el('div', 'lbl', bgName
      ? 'Ganzer Song mit Hintergrund «' + bgName + '»' + (depthOn ? ' und Tiefenkarte' : '') + '. Unter «Rendern …» wählst du Format, Auflösung und Bildrate'
      : 'Ganzer Song auf Schwarz oder als Textspur. Unter «Rendern …» wählst du Format, Auflösung und Bildrate. Mit einem Hintergrund (unter Bilder) entsteht das fertige Video'));
    const r2 = el('div', 'row');
    const go = btn('Rendern …', 'r-full', () => renderDialog(s)); go.disabled = !!run;   // Build 97: ersetzt Entwurf 720p, Video 4K60 und Textspur für Magix
    r2.append(go);
    if (run) r2.append(btn('Abbrechen', 'r-cancel', () => R.cancel(run.id)));
    right.append(r2);
    if (bgName) {
      const k = (s.fx || {}).ki, kt = (k && k.text) || 'Hintergrundbilder mit KI erstellt', kon = !(k && k.an === false);
      const kr = el('div', 'row');
      kr.append(el('span', 'dim small grow', kon ? 'KI-Hinweis im Video: «' + kt + '». Für YouTube und Co. dieselbe Zeile in die Beschreibung' : 'KI-Hinweis im Video: aus (im Drehbuch einschalten)'));
      if (kon) kr.append(btn('Zeile kopieren', 'r-ki', async () => {
        try { await navigator.clipboard.writeText(kt); } catch (_) { const t = el('textarea'); t.value = kt; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
        toast('KI-Hinweis kopiert');
      }));
      right.append(kr);
    }
    right.append(cutBox(s));
    if (run) right.append(el('div', 'dim small', run.message + (run.eta ? ' · noch etwa ' + fmtTime(run.eta) : '')));
    const last = mine.filter(j => j.kind === 'full' && j.check).pop();
    if (last) right.append(el('div', 'dim small', 'Zuletzt: ' + (last.title ? last.title : last.format === 'entwurf' ? 'Entwurf 720p30' : last.check && last.check.video ? 'Video 4K60' : 'Textspur 4K60')));
    if (last) {
      const c = last.check;
      right.append(el('div', c.ok ? 'okline' : 'badline', (c.ok ? '✓ Geprüft: ' : 'Prüfung: ') + c.frames + ' Bilder (erwartet ' + c.expectFrames + '), ' + fmtTime(c.duration) + (c.video ? ', mit Hintergrund' : ', Schwarz Y=' + c.ymin + (c.ymin === c.ymax ? '' : '–' + c.ymax) + (c.ymin === 16 && c.ymax === 16 ? ' (sauber)' : ' (sollte 16 sein)')) + ', ' + MB(c.size)));
    }
    if (s.renders.length) {
      // Fertige Dateien (Build 94): ankreuzen und in den Papierkorb löschen; angefangene Teile (.teilN) sind markiert
      right.append(el('div', 'lbl', 'Fertige Dateien im Ordner Render'));
      const sel = new Set(), isPart = f => /\.teil\d+\.(mp4|mov|webm)$/i.test(f);
      const ul = el('ul', 'rlist rfiles');
      const bar = el('div', 'row rdel');
      const delBtn = btn('Ausgewählte löschen', 'r-del', () => confirmTrash([...sel]));
      const allBox = el('input'); allBox.type = 'checkbox'; allBox.title = 'Alle auswählen';
      const update = () => {
        delBtn.disabled = !sel.size || !!run; delBtn.textContent = sel.size ? 'Ausgewählte löschen (' + sel.size + ')' : 'Ausgewählte löschen';
        allBox.checked = sel.size === s.renders.length; allBox.indeterminate = sel.size > 0 && sel.size < s.renders.length;
        for (const li of ul.children) { const c = li.querySelector('input'); c.checked = sel.has(li.dataset.file); li.classList.toggle('on', c.checked); }
      };
      for (const v of s.renders) {
        const li = el('li'); li.dataset.file = v.file;
        const cb = el('input'); cb.type = 'checkbox'; cb.title = 'Zum Löschen auswählen';
        cb.onchange = () => { cb.checked ? sel.add(v.file) : sel.delete(v.file); update(); };
        const name = el('span', 'grow', v.file.replace(/^Render\//, ''));
        name.onclick = () => { cb.checked = !cb.checked; cb.onchange(); };
        li.append(cb, name);
        if (isPart(v.file)) { const t = el('span', 'rpart', 'angefangen'); t.title = 'Rest eines abgebrochenen Renders, kann weg'; li.append(t); }
        li.append(el('span', 'dim small', MB(v.size)));
        if (!isPart(v.file) && !/\.mov$/i.test(v.file)) li.append(btn('Abspielen', 'r-play', () => play(s, v.file)));
        li.append(btn('Öffnen', 'r-open', () => api.openFile(s.id, v.file)));
        ul.append(li);
      }
      allBox.onchange = () => { sel.clear(); if (allBox.checked) s.renders.forEach(v => sel.add(v.file)); update(); };
      const allLbl = el('label', 'rall'); allLbl.append(allBox, el('span', null, 'Alle'));
      bar.append(allLbl);
      if (s.renders.some(v => isPart(v.file))) bar.append(btn('Angefangene auswählen', 'r-selparts', () => { sel.clear(); s.renders.filter(v => isPart(v.file)).forEach(v => sel.add(v.file)); update(); }));
      bar.append(el('span', 'grow'), delBtn);
      if (run) bar.append(el('span', 'dim small', 'Löschen geht, wenn der Render fertig ist'));
      right.append(ul, bar); update();
    }
    grid.append(left, right); box.append(grid);
  }
  // Render-Dateien in den Papierkorb (Build 94), mit Rückfrage
  function confirmTrash(files) {
    const s = current; if (!s || !files.length) return;
    const b = openModal(files.length === 1 ? 'Datei löschen?' : files.length + ' Dateien löschen?');
    const total = files.reduce((n, f) => n + ((s.renders.find(v => v.file === f) || {}).size || 0), 0);
    b.append(el('p', null, (files.length === 1 ? 'Die Datei kommt' : 'Die Dateien kommen') + ' in den Papierkorb (zusammen ' + MB(total) + '). Von dort kannst du sie wiederherstellen.'));
    const ul = el('ul', 'flist'); files.slice(0, 12).forEach(f => ul.append(el('li', null, f.replace(/^Render\//, '')))); if (files.length > 12) ul.append(el('li', 'dim', '… und ' + (files.length - 12) + ' weitere'));
    b.append(ul);
    const row = el('div', 'row end');
    row.append(btn('Abbrechen', 'close', closeModal), btn('In den Papierkorb', 'r-trash', async () => {
      const r = await call(api.trashRender(s.id, files)); closeModal(); refresh(r.status);
      toast(r.deleted === 1 ? 'Eine Datei im Papierkorb' : r.deleted + ' Dateien im Papierkorb');
    }));
    b.append(row);
  }
  // ---------- Schnitt (Housi 29.11.2026): Stille abschneiden, Start und Ende von Hand, Ein- und Ausblenden ----------
  // Zeiten als «1:02,5», «62.5» oder «62,5»; gilt für Entwurf und Video, nicht für die Textspur
  const toSec = v => { v = String(v || '').trim().replace(',', '.'); if (!v) return ''; const m = /^(\d+):(\d+(?:\.\d+)?)$/.exec(v); const x = m ? Number(m[1]) * 60 + Number(m[2]) : Number(v); return Number.isFinite(x) ? x : ''; };
  const showT = x => x === null || x === undefined || x === '' ? '' : Math.floor(x / 60) + ':' + (x % 60).toFixed(2).padStart(5, '0').replace('.', ',');
  const silence = new Map();
  function cutBox(s) {
    const c = (s.fx && s.fx.schnitt) || {}, box = el('div', 'cutbox');
    box.append(el('div', 'lbl', 'Schnitt (Video und Entwurf; die Textspur bleibt ganz). Dein Timing bleibt, wie es ist'));
    const auto = btn('', 'tog cut-auto', () => { auto.classList.toggle('on'); auto.firstChild.textContent = autoTxt(); calc(); });
    const autoTxt = () => 'Stille am Anfang und Ende abschneiden: ' + (auto.classList.contains('on') ? 'ein' : 'aus');
    auto.textContent = 'x'; auto.classList.toggle('on', !!c.auto); auto.firstChild.textContent = autoTxt();
    const f = (lbl, val, ph) => { const w = el('label', 'cutf'); const i = el('input', 'inp'); i.value = val; i.placeholder = ph; w.append(el('span', 'dim small', lbl), i); i.addEventListener('input', () => calc()); return [w, i]; };
    const [wS, iS] = f('Start', c.start != null ? showT(c.start) : '', 'auto oder 0:00');
    const [wE, iE] = f('Ende', c.ende != null ? showT(c.ende) : '', 'auto oder Songende');
    const [wI, iI] = f('Einblenden (s)', c.ein || '', '0');
    const [wA, iA] = f('Ausblenden (s)', c.aus || '', '0');
    const grid = el('div', 'cutgrid'); grid.append(wS, wE, wI, wA);
    const info = el('div', 'dim small cutinfo', 'Ton wird gemessen …');
    const save = btn('Schnitt speichern', 'cut-save', async () => {
      refresh(await call(api.fx(s.id, { schnitt: { auto: auto.classList.contains('on'), start: toSec(iS.value), ende: toSec(iE.value), ein: iI.value, aus: iA.value } })));
      toast('Schnitt gespeichert; gilt ab dem nächsten Entwurf oder Video');
    });
    const row = el('div', 'row'); row.append(auto, save);
    box.append(row, grid, info);
    // Anzeige: gemessener Ton und daraus der Ausschnitt (gleiche Regel wie im Renderer: 0,25 s vorne, 0,8 s hinten Reserve)
    function calc() {
      const m = silence.get(s.id); if (!m) return;
      if (!m.dur) { info.textContent = 'Kein Audio zum Messen'; return; }
      let t0 = 0, t1 = m.dur;
      if (auto.classList.contains('on')) { t0 = Math.max(0, m.a - 0.25); t1 = Math.min(m.dur, m.b + 0.8); }
      const a = toSec(iS.value), b = toSec(iE.value);
      if (a !== '') t0 = Math.max(0, Math.min(m.dur - 1, a));
      if (b !== '') t1 = Math.max(t0 + 1, Math.min(m.dur, b));
      info.textContent = `Ton von ${showT(m.a)} bis ${showT(m.b)} (Datei ${showT(m.dur)}) · Video von ${showT(t0)} bis ${showT(t1)}, Länge ${showT(t1 - t0)}`;
    }
    if (silence.has(s.id)) calc(); else R.silence(s.id).then(r => { if (r.ok && r.data) { silence.set(s.id, r.data); calc(); } else info.textContent = 'Ton konnte nicht gemessen werden'; });
    return box;
  }

  // Vorschlag für Prüfbilder: Mitte der ersten Zeile, eine Zeile in der Mitte, die letzte Zeile
  function defaultTimes(s) {
    const d = s.audio && s.audio.duration ? s.audio.duration : 0;
    return d ? [0.15, 0.5, 0.85].map(f => (Math.round(d * f * 2) / 2).toFixed(1)).join(', ') : '';
  }
  // Render-Fenster (Build 97): ein Knopf «Rendern …», Format, Auflösung und Bildrate hier wählen; die Wahl bleibt gespeichert
  const R_PRESETS = [
    { k: 'entwurf', name: 'Entwurf 720p', tip: 'Zum schnellen Anschauen: mit Hintergrund und Ton, 720p, 30 Bilder, H.264, schnell', o: { inhalt: 'bild', ton: true, codec: 'h264', res: 720, fps: 30, qualitaet: 'schnell' } },
    { k: 'youtube', name: 'YouTube 4K60', tip: 'Das fertige Video: mit Hintergrund und Ton, 4K, 60 Bilder, H.264 in hoher Qualität', o: { inhalt: 'bild', ton: true, codec: 'h264', res: 2160, fps: 60, qualitaet: 'hoch', seite: 'quer' } },
    { k: 'reels', name: 'Reels/TikTok 9:16', tip: 'Hochformat für Reels, TikTok, YouTube Shorts und Stories: mit Hintergrund und Ton, 1080 × 1920, 30 Bilder, H.264', o: { inhalt: 'bild', ton: true, codec: 'h264', res: 1080, fps: 30, qualitaet: 'hoch', seite: 'hoch' } },
    { k: 'alpha', name: 'Text transparent', tip: 'Nur der Text mit durchsichtigem Hintergrund (ProRes 4444), ohne Ton, für Magix, DaVinci Resolve, Premiere, Final Cut', o: { inhalt: 'text', ton: false, codec: 'prores4444', res: 2160, fps: 60, qualitaet: 'hoch' } },
    { k: 'atmoalpha', name: 'Text + Atmosphäre transparent', tip: 'Text und Atmosphäre (Funken, Nebel, Lichter …) mit durchsichtigem Hintergrund (ProRes 4444), ohne Ton, für dein eigenes Video darunter', o: { inhalt: 'atmo', ton: false, codec: 'prores4444', res: 2160, fps: 60, qualitaet: 'hoch' } },
    { k: 'chroma', name: 'Text auf Schwarz', tip: 'Nur der Text auf Schwarz (H.264), ohne Ton, für Chroma Key, wie früher «Textspur für Magix»', o: { inhalt: 'text', ton: false, codec: 'h264', res: 2160, fps: 60, qualitaet: 'hoch' } }
  ];
  const R_CODECS = [
    ['h264', 'MP4 · H.264', 'Läuft überall: YouTube, Handy, Schnittprogramme'],
    ['h265', 'MP4 · H.265', 'Halb so gross bei gleicher Qualität; ältere Geräte spielen es nicht immer ab'],
    ['prores', 'MOV · ProRes 422', 'Für den Schnitt: sehr gross, aber verlustarm'],
    ['vp9', 'WebM · VP9', 'Offenes Format fürs Web; rendert langsamer'],
    ['prores4444', 'MOV · ProRes 4444 transparent', 'Nur ohne Hintergrundbild: Text (und Atmosphäre) auf durchsichtigem Grund, im Schnittprogramm ohne Chroma Key']
  ];
  const R_RESS = [[2160, '4K', '3840 × 2160'], [1440, '1440p', '2560 × 1440'], [1080, '1080p', '1920 × 1080'], [720, '720p', '1280 × 720']];
  const R_FPSS = [60, 50, 30, 25, 24];
  const R_KEY = 'lyr-render';
  const rOpts = () => { let o; try { o = JSON.parse(localStorage.getItem(R_KEY) || 'null'); } catch (_) { o = null; } const r = Object.assign({}, R_PRESETS[1].o, { seite: 'quer' }, o || {}); if (r.inhalt === 'video') r.inhalt = 'bild'; if (r.inhalt === 'textspur') r.inhalt = 'text'; if (typeof r.ton !== 'boolean') r.ton = r.inhalt === 'bild'; return r; };
  const rSave = o => { try { localStorage.setItem(R_KEY, JSON.stringify(o)); } catch (_) {} };
  function renderDialog(s) {
    const bgName = s.background ? s.background.split('/').pop() : null;
    const depthOn = !!s.depthMap && (s.fx || {}).tiefe !== false;
    const o = rOpts();
    if (o.inhalt === 'bild' && !bgName) o.inhalt = 'atmo';   // ohne Hintergrund: Text + Atmosphäre
    const b = openModal('Rendern: ' + s.name);
    const body = el('div', 'rdlg');
    const group = (title, items, get, set, hint) => {
      const w = el('div', 'rdlg-g'); w.append(el('div', 'lbl', title));
      const seg = el('div', 'seg wrap'); const bs = [];
      for (const [v, label, tip] of items) { const x = btn(label, '', () => { set(v); paint(); }); if (tip) x.title = tip; x.dataset.v = v; bs.push(x); seg.append(x); }
      w.append(seg); if (hint) w.append(hint);
      w.paint = () => bs.forEach(x => { const v = x.dataset.v, on = String(get()) === v; x.classList.toggle('on', on); x.disabled = !!(w.off && w.off(v)); });
      return w;
    };
    const pre = el('div', 'rdlg-g'); pre.append(el('div', 'lbl', 'Vorlagen'));
    const preRow = el('div', 'row wrap'); const preBtns = [];
    for (const p of R_PRESETS) { const x = btn(p.name, 'tog small', () => { Object.assign(o, p.o); if (o.inhalt === 'bild' && !bgName) o.inhalt = 'atmo'; paint(); }); x.title = p.tip; x.dataset.k = p.k; preBtns.push(x); preRow.append(x); }
    pre.append(preRow);
    const gInhalt = group('Inhalt', [
      ['text', 'Nur Text', 'Nur der Text (mit Logo und Links), ohne Atmosphäre und ohne Hintergrund'],
      ['atmo', 'Text + Atmosphäre', 'Text mit den Atmosphäre-Effekten aus dem Drehbuch (Funken, Nebel, Lichter, Augen …), ohne Hintergrundbild'],
      ['bild', 'Text + Atmosphäre + Hintergrund', bgName ? 'Das ganze Video: Hintergrund «' + bgName + '»' + (depthOn ? ', Tiefenkarte' : '') + ', Atmosphäre und Text' : 'Zuerst unter Bilder einen Hintergrund wählen']
    ], () => o.inhalt, v => { o.inhalt = v; if (v === 'bild' && o.codec === 'prores4444') o.codec = 'prores'; });
    gInhalt.off = v => v === 'bild' && !bgName;
    const gTon = group('Ton', [['an', '🔊 Mit Ton', 'Mit dem Song als Ton; der Schnitt (Stille abschneiden, Ein- und Ausblenden) gilt'], ['aus', '🔇 Ohne Ton', 'Nur Bild, immer der ganze Song ab 0:00: passt im Schnittprogramm genau auf die Musik']], () => o.ton ? 'an' : 'aus', v => { o.ton = v === 'an'; });
    const codecHint = el('div', 'dim small');
    const gCodec = group('Format', R_CODECS, () => o.codec, v => { o.codec = v; }, codecHint);
    gCodec.off = v => v === 'prores4444' && o.inhalt === 'bild';
    const gSeite = group('Seitenverhältnis', [['quer', '16:9 quer', 'YouTube, Fernseher, Computer'], ['hoch', '9:16 hoch', 'Reels, TikTok, YouTube Shorts, Stories: Text schmaler und in bis zu drei Reihen, das Bild wird auf die Mitte zugeschnitten']], () => o.seite, v => { o.seite = v; });
    const gRes = group('Auflösung', R_RESS, () => o.res, v => { o.res = Number(v); });
    const gFps = group('Bilder pro Sekunde', R_FPSS.map(f => [f, String(f), null]), () => o.fps, v => { o.fps = Number(v); });
    const gQ = group('Qualität', [['hoch', 'Hoch', 'Langsamer, beste Qualität (auf deiner Grafikkarte, wenn möglich)'], ['schnell', 'Schnell (Entwurf)', 'Schneller und kleiner; zum Anschauen']], () => o.qualitaet, v => { o.qualitaet = v; });
        const sum = el('p', 'dim small');
    body.append(pre, gInhalt, gTon, gCodec, gSeite, gRes, gFps, gQ, sum);
    function paint() {
      for (const g of [gInhalt, gTon, gCodec, gSeite, gRes, gFps, gQ]) g.paint();
      for (const x of gRes.querySelectorAll('button')) { const r = R_RESS.find(q => String(q[0]) === x.dataset.v); x.title = o.seite === 'hoch' ? r[2].split(' × ').reverse().join(' × ') : r[2]; }
      for (const x of preBtns) { const p = R_PRESETS.find(q => q.k === x.dataset.k).o; x.classList.toggle('on', Object.keys(p).every(k => String(p[k]) === String(o[k]))); }
      codecHint.textContent = (R_CODECS.find(c => c[0] === o.codec) || [])[2] || '';
      const px = o.res * o.res * 16 / 9 * o.fps, base = 3840 * 2160 * 60;
      const min = Math.max(1, Math.round((o.inhalt === 'text' ? 18 : o.inhalt === 'atmo' ? 20 : 22) * px / base * (o.qualitaet === 'schnell' ? 0.6 : 1) * (o.codec === 'vp9' ? 2 : 1)));
      const tag = (o.inhalt === 'text' ? 'Textspur' : o.inhalt === 'atmo' ? 'Textspur-Atmo' : o.qualitaet === 'schnell' ? 'Entwurf' : 'Video') + '_' + ((R_RESS.find(r => r[0] === o.res) || [])[1] || '') + o.fps + (o.seite === 'hoch' ? '_9x16' : '');
      sum.textContent = 'Datei: ' + s.name + '_' + tag + '…' + (o.codec === 'vp9' ? '.webm' : /prores/.test(o.codec) ? '.mov' : '.mp4') + ' im Ordner Render, mit der Build-Nummer im Namen; bestehende Dateien werden nie überschrieben. Dauer grob ' + (min < 3 ? 'wenige Minuten' : 'etwa ' + min + ' Minuten') + '. Am Schluss prüft Lyricster Bildanzahl und Länge. Du kannst dabei weiterarbeiten.';
    }
    paint();
    const row = el('div', 'row end');
    row.append(btn('Abbrechen', 'close', closeModal), btn('Rendern starten', 'r-full', async () => {
      rSave(o);
      closeModal(); await call(R.full(s.id, o)); toast('Render gestartet');
    }));
    b.append(body, row);
  }
  function play(s, rel) {
    const b = openModal(rel.replace(/^Render\//, ''), true);
    const d = el('div', 'player'), v = el('video'); v.controls = true; v.autoplay = true; v.src = mediaUrl(s.id, rel, false);
    d.append(v); b.append(d);
    window.LYR_UI.onModalClose(() => { v.pause(); v.removeAttribute('src'); v.load(); });
  }
  // Render-Leiste unten und Aktualisierung der Projektansicht
  function paintBar() {
    const run = RS.jobs.find(j => j.state === 'läuft') || RS.jobs.find(j => j.state === 'wartet');
    $('rbar').hidden = !run; document.body.classList.toggle('rbar-on', !!run);
    if (!run) return;
    const waiting = RS.jobs.filter(j => j.state === 'wartet').length - (run.state === 'wartet' ? 1 : 0);
    $('rb-name').textContent = run.name + ' · ' + (run.kind === 'full' ? run.title || (run.format === 'entwurf' ? 'Entwurf' : run.format === 'textspur' ? 'Textspur 4K60' : 'Video 4K60') : 'Prüfbilder');
    $('rb-msg').textContent = run.message + (waiting > 0 ? ' · ' + waiting + ' wartet' : '');
    $('rb-fill').style.width = Math.round((run.frac || 0) * 100) + '%';
    $('rb-eta').textContent = run.eta ? 'noch etwa ' + fmtTime(run.eta) : '';
    $('rb-cancel').onclick = () => R.cancel(run.id);
  }
  let lastDone = 0;
  R.onState(async st => {
    RS = st; paintBar();
    const done = st.jobs.filter(j => j.state !== 'läuft' && j.state !== 'wartet').length;
    if (done !== lastDone) {
      lastDone = done;
      const j = st.jobs[st.jobs.length - 1];
      if (j && j.state === 'fertig') toast(j.name + ': ' + j.message);
      if (j && j.state === 'fehler') toast(j.name + ': ' + j.message);
      if (current && !$('project').hidden) refresh(await call(api.open(current.id)));
    } else if (current && !$('project').hidden) { paintRender(); if (!cat) paintTiles(current); }
  });
  R.state().then(r => { if (r.ok) { RS = r.data; lastDone = RS.jobs.filter(j => j.state !== 'läuft' && j.state !== 'wartet').length; paintBar(); } });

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
  // Wohin kopieren? (Housi 29.11.2026): automatisch, Hauptordner, Unterordner, weiterer Ordner oder ein Ordner nach Wahl
  function chooseTarget(files) {
    return new Promise(async resolve => {
      const s = current, list = await call(api.targets(s.id));
      const b = openModal('Wohin kopieren?');
      b.append(el('p', null, files.length + (files.length === 1 ? ' Datei' : ' Dateien') + ': ' + files.map(f => f.split(/[\\/]/).pop()).slice(0, 4).join(', ') + (files.length > 4 ? ' …' : '') + '. Was schon im Zielordner liegt, wird nicht nochmals kopiert.'));
      const ul = el('div', 'tlist'); let done = false;
      const pick = t => { done = true; closeModal(); resolve(t); };
      const opt = (label, sub, t) => { const x = btn('', 'tgt', () => pick(t)); x.textContent = label; const d = el('div', 'tgt-row'); d.append(x, el('span', 'dim small', sub)); ul.append(d); };
      opt('Automatisch', 'Audio und Text in den Hauptordner, Bilder und Videos nach Medien/', 'auto');
      for (const t of list) opt(t.label, t.dir, t.dir);
      opt('Anderer Ordner …', 'einen Ordner wählen oder neu anlegen; liegt er ausserhalb, kommt er als weiterer Ordner zum Song', null);
      ul.lastChild.firstChild.onclick = async () => { const d = await call(api.pickDir(s.id)); if (d) pick(d); };
      const row = el('div', 'row end'); row.append(btn('Abbrechen', 'close', () => { closeModal(); }));
      b.append(ul, row);
      window.LYR_UI.onModalClose(() => { if (!done) resolve(null); });
    });
  }
  async function importWithTarget(files) {
    if (!files || !files.length || !current) return;
    const t = await chooseTarget(files); if (!t) return;
    await doImport(api.import(current.id, files, t));
  }
  $('pv-rename').onclick = () => $('pv-name').onclick();   // Housi 29.11.2026: Projekttitel sichtbar änderbar
  $('pv-import').onclick = async () => { if (!current) return; const f = await call(api.pickFiles(current.id)); importWithTarget(f); };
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
  // Claude hat etwas geändert: Projektansicht neu zeichnen
  window.addEventListener('lyr-open-project', e => openProject(e.detail));
  window.addEventListener('lyr-links', () => { if (current) paintFx(); });   // Build 96: neue «Meine Links» gleich im Drehbuch
  window.addEventListener('lyr-refresh', e => { if (current && e.detail.id === current.id && e.detail.status) refresh(e.detail.status); });
  api.onProgress(p => toast('Kopiere ' + p.file + ' …'));

  // Ziehen und Ablegen: in der Projektliste Ordner hinzufügen, in der Projektansicht Dateien kopieren
  let dragDepth = 0;
  const where = () => !$('project').hidden && current ? 'project' : !$('projects').hidden ? 'projects' : null;
  window.addEventListener('dragenter', e => {
    if (e.dataTransfer.types.includes("application/x-lyr-img")) return;   // Bild aus der Galerie, keine Datei
    const w = where(); if (!w) return; e.preventDefault(); dragDepth++;
    $('drop-text').textContent = w === 'project' ? 'Dateien hier ablegen' : 'Songordner hier ablegen';
    $('drop-sub').textContent = w === 'project' ? 'Für Dateien wählst du danach den Zielordner, Ordner kommen als weitere Ordner dazu' : 'Der Ordner kommt in die Liste, es wird nichts kopiert';
    $('drop').classList.add('on');
  });
  window.addEventListener('dragover', e => { e.preventDefault(); });
  window.addEventListener('dragleave', e => { if (e.dataTransfer.types.includes("application/x-lyr-img")) return; if (--dragDepth <= 0) { dragDepth = 0; $('drop').classList.remove('on'); } });
  window.addEventListener('drop', e => {
    e.preventDefault(); dragDepth = 0; $('drop').classList.remove('on');
    const w = where(); if (!w) return;
    const paths = [...(e.dataTransfer.files || [])].map(f => api.pathFor(f)).filter(Boolean);
    if (!paths.length) return;
    if (w === 'project') {
      // Ordner werden weitere Ordner des Songs, Dateien werden in den Hauptordner kopiert
      api.drop(current.id, paths).then(r => {
        if (!r.ok) { toast(r.error); return; }
        refresh(r.data.status);
        if (r.data.files && r.data.files.length) importWithTarget(r.data.files);
        if (r.data.errors.length) toast(r.data.errors.join(' · '));
        else if (r.data.folders) { toast(r.data.folders === 1 ? 'Ordner hinzugefügt' : r.data.folders + ' Ordner hinzugefügt'); measure(true); }
      });
    }
    else addFolders(api.add(paths));
  });
});
