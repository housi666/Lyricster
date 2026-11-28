// Lyricster · v0.2.2.0 · Build 35 · 2026-11-29
// Oberfläche Phase B: Projektliste, Projektansicht, Import (Ziehen oder Knopf), Audio-Messung, Hintergrund und Tiefenkarte
'use strict';
window.addEventListener('lyr-ready', () => {
  const { $, el, btn, openModal, closeModal, toast, show } = window.LYR_UI;
  const api = window.lyr.prj;
  let current = null;              // offenes Projekt (Status)

  const mmss = s => { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const mediaUrl = (song, rel, thumb) => 'lyr-media://song/' + encodeURIComponent(song) + '/' + rel.split('/').map(encodeURIComponent).join('/') + (thumb ? '?thumb=1' : '');
  const chip = (text, cls) => el('span', 'chip' + (cls ? ' ' + cls : ''), text);
  async function call(p) { const r = await p; if (!r.ok) { toast(r.error || 'Fehler'); throw new Error(r.error); } return r.data; }

  // ---------- Projektliste ----------
  async function showList() {
    show('projects'); current = null;
    const [root, list] = await Promise.all([call(api.root()), call(api.list())]);
    $('p-root').textContent = root.dir;
    $('p-count').textContent = list.length === 1 ? '1 Projekt' : list.length + ' Projekte';
    const grid = $('p-grid'); grid.replaceChildren();
    if (!list.length) grid.append(el('div', 'empty', 'Noch keine Projekte. Mit «Neues Projekt» legst du eins an.'));
    for (const s of list) {
      const c = el('button', 'pcard'); c.dataset.name = s.name;
      const chips = el('div', 'chips');
      chips.append(
        s.text ? chip(s.text.lines + ' Zeilen', 'ok') : chip('Text fehlt', 'no'),
        s.timing ? chip('Timing ' + s.timing.done + '/' + s.timing.total, s.timing.done === s.timing.total ? 'ok' : 'half') : chip('Timing fehlt', 'no'),
        s.audio ? chip('Audio' + (s.audio.duration ? ' ' + mmss(s.audio.duration) : '') + (s.audio.bpm ? ' · ' + s.audio.bpm + ' bpm' : ''), 'ok') : chip('Audio fehlt', 'no'),
        s.background ? chip('Hintergrund', 'ok') : chip(s.images.length ? s.images.length + ' Bild' + (s.images.length > 1 ? 'er' : '') : 'Hintergrund fehlt', s.images.length ? 'half' : 'no'),
        s.track ? chip('Textspur', 'ok') : chip('Textspur –', 'off'));
      c.append(el('div', 'pname', s.name), chips);
      c.onclick = () => openProject(s.name);
      grid.append(c);
    }
  }
  $('b-projects').onclick = showList;
  $('pl-new').onclick = newProject;
  $('pl-reveal').onclick = () => api.reveal();
  $('pv-back').onclick = showList;

  function newProject() {
    const b = openModal('Neues Projekt');
    b.append(el('p', null, 'Ein Projekt ist ein Song. Lyricster legt dafür einen Ordner im Projektordner an. Danach ziehst du Audio, Bilder und Videos hinein.'));
    const inp = el('input', 'inp'); inp.placeholder = 'Songname, z. B. Lääri Ouge'; inp.maxLength = 60;
    const msg = el('div', 'msg err');
    const row = el('div', 'row end');
    const go = async () => {
      const r = await api.create(inp.value.trim());
      if (!r.ok) { msg.textContent = r.error; inp.focus(); return; }
      closeModal(); openProject(r.data.name);
    };
    row.append(btn('Anlegen', 'pl-create', go));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    b.append(inp, msg, row); setTimeout(() => inp.focus(), 50);
  }

  // ---------- Projektansicht ----------
  async function openProject(name) {
    show('project');
    current = await call(api.open(name));
    paint();
    if (current.audio && !current.audio.measured) measure(true);
  }
  async function refresh(st) { current = st || current; paint(); }

  function paint() {
    const s = current; if (!s) return;
    $('pv-name').textContent = s.name;
    // Audio
    const a = $('pv-audio'); a.replaceChildren();
    if (!s.audio) a.append(el('p', 'dim', 'Noch kein Audio. Zieh eine WAV, MP3 oder FLAC ins Fenster.'));
    else {
      if (s.audios.length > 1) {
        const seg = el('div', 'seg wrap');
        for (const f of s.audios) { const x = btn(f, 'a-file', async () => refresh(await call(api.role(s.name, 'audio', f)))); x.classList.toggle('on', f === s.audio.file); seg.append(x); }
        a.append(el('div', 'lbl', 'Haupt-Audio'), seg);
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
        for (const v of cands) { const x = btn(v + ' bpm', 'a-bpm', async () => refresh(await call(api.bpm(s.name, v)))); x.classList.toggle('on', v === s.audio.bpm); seg.append(x); }
        a.append(el('div', 'lbl', 'Tempo wählen (gemessen: ' + s.audio.bpmMeasured + ' bpm)'), seg);
        if (s.text && s.text.bpm && s.text.bpm !== s.audio.bpm) a.append(el('p', 'warn', 'Im Text steht @bpm ' + s.text.bpm + '. Der Renderer nimmt bis Phase C den Wert aus dem Text.'));
      } else a.append(el('p', 'dim', 'Wird gemessen …'));
      const r = el('div', 'row'); r.append(btn('Neu messen', 'a-measure', () => measure(false))); a.append(r);
    }
    // Text und Timing
    const t = $('pv-text'); t.replaceChildren();
    if (s.text) {
      t.append(el('div', 'big', s.text.lines + ' Zeilen in ' + s.text.sections + ' Songteilen'));
      if (s.timing) {
        const bar = el('div', 'bar ok'), fill = el('i'); fill.style.width = (s.timing.done / s.timing.total * 100).toFixed(1) + '%'; bar.append(fill);
        t.append(el('div', 'lbl', 'Timing: ' + s.timing.done + ' von ' + s.timing.total + ' Zeilen getippt'), bar);
      } else t.append(el('p', 'dim', 'Noch nicht getippt.'));
    } else t.append(el('p', 'dim', 'Noch kein Text. Den legst du im TapTool an (Phase C bringt es in die App).'));
    t.append(el('p', 'dim small', 'Tippen und Text bearbeiten bis Phase C weiter mit «TapTool starten.bat».'));
    if (s.track) t.append(el('div', 'lbl', 'Letzte Textspur'), el('div', 'mono', s.track));
    // Bilder
    const im = $('pv-images'); im.replaceChildren();
    if (!s.images.length) im.append(el('p', 'dim', 'Noch keine Bilder. Zieh Hintergrund und Tiefenkarte (PNG, JPG) ins Fenster.'));
    for (const rel of s.images) {
      const card = el('div', 'thumb');
      const img = el('img'); img.src = mediaUrl(s.name, rel, true); img.alt = rel; img.loading = 'lazy';
      const roles = el('div', 'roles');
      const bg = btn('Hintergrund', 'tog r-bg', async () => refresh(await call(api.role(s.name, 'background', s.background === rel ? null : rel))));
      const dm = btn('Tiefenkarte', 'tog r-dm', async () => refresh(await call(api.role(s.name, 'depthMap', s.depthMap === rel ? null : rel))));
      bg.classList.toggle('on', s.background === rel); dm.classList.toggle('on', s.depthMap === rel);
      roles.append(bg, dm);
      card.append(img, el('div', 'tname', rel.replace(/^Medien\//, '')), roles);
      im.append(card);
    }
    // Videos
    const v = $('pv-videos'); v.replaceChildren();
    if (!s.videos.length) v.append(el('p', 'dim', 'Noch keine Videos.'));
    else { const ul = el('ul', 'flist'); for (const f of s.videos) ul.append(el('li', null, f.replace(/^Medien\//, ''))); v.append(ul); }
  }

  async function measure(auto) {
    if (!current) return;
    const name = current.name;
    if (!auto) toast('Messe Länge und Tempo …');
    const r = await api.analyse(name);
    if (!current || current.name !== name) return;
    if (r.ok) refresh(r.data); else toast('Messen ging nicht: ' + r.error);
  }

  // ---------- Import ----------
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
  $('pv-import').onclick = () => current && doImport(api.importDialog(current.name));
  $('pv-reveal').onclick = () => current && api.reveal(current.name);
  api.onProgress(p => toast('Kopiere ' + p.file + ' …'));

  // Ziehen und Ablegen ins Fenster (nur in der Projektansicht)
  let dragDepth = 0;
  const inProject = () => !!current && !$('project').hidden;
  window.addEventListener('dragenter', e => { if (!inProject()) return; e.preventDefault(); dragDepth++; $('drop').classList.add('on'); });
  window.addEventListener('dragover', e => { e.preventDefault(); });
  window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('drop').classList.remove('on'); } });
  window.addEventListener('drop', e => {
    e.preventDefault(); dragDepth = 0; $('drop').classList.remove('on');
    if (!inProject()) return;
    const files = [...(e.dataTransfer.files || [])].map(f => api.pathFor(f)).filter(Boolean);
    if (files.length) doImport(api.import(current.name, files));
  });

  // ---------- Einstellungen: Projektordner ----------
  window.LYR_UI.settingsExtra = async body => {
    const root = await call(api.root());
    const path = el('div', 'mono', root.dir);
    const row = el('div', 'row');
    const upd = r => { path.textContent = r.dir; std.disabled = r.isDefault; };
    const std = btn('Standard', 'set-std', async () => { upd(await call(api.chooseRoot(true))); toast('Projektordner: Standard'); });
    row.append(btn('Ändern …', 'set-dir', async () => upd(await call(api.chooseRoot(false)))), std, btn('Öffnen', 'set-open', () => api.reveal()));
    std.disabled = root.isDefault;
    body.append(el('h3', 'sh', 'Projektordner'), el('p', null, 'Hier liegen deine Songs, ein Ordner pro Song. Standard ist der bisherige Ordner Songs im Projekt Lyricster.'), path, row);
  };
});
