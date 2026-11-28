// Lyricster · v0.2.1.0 · Build 30 · 28.11.2026
// Oberfläche Phase A: Startbildschirm, Hell/Dunkel, Zoom, Phase, Tipps, Changelog, Support, Rechtstexte, Update
'use strict';
(async function () {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (text, cls, fn) => { const b = el('button', cls, text); if (fn) b.onclick = fn; return b; };

  const INFO = await window.lyr.info();
  const APP = INFO.app;
  let settings = INFO.settings;
  document.title = APP.name;

  // ---------- Hell / Dunkel ----------
  function paintTheme(dark) {
    document.documentElement.classList.toggle('light', !dark);
    document.querySelectorAll('#theme button').forEach(b => b.classList.toggle('on', b.dataset.t === settings.theme));
  }
  document.querySelectorAll('#theme button').forEach(b => b.onclick = async () => {
    settings = await window.lyr.setting('theme', b.dataset.t);
    const info = await window.lyr.info(); paintTheme(info.dark);
  });
  window.lyr.onTheme(dark => paintTheme(dark));
  paintTheme(INFO.dark);

  // ---------- Zoom: Strg + Mausrad, Strg + Plus/Minus, Strg + 0 ----------
  let toastT = 0;
  function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1200); }
  async function zoom(z) { settings = await window.lyr.setting('zoom', z); toast('Zoom ' + Math.round(settings.zoom * 100) + ' %'); }
  window.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); zoom((settings.zoom || 1) + (e.deltaY < 0 ? 0.1 : -0.1)); }, { passive: false });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('modal').classList.contains('open')) { closeModal(); return; }
    if (!e.ctrlKey) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoom((settings.zoom || 1) + 0.1); }
    else if (e.key === '-') { e.preventDefault(); zoom((settings.zoom || 1) - 0.1); }
    else if (e.key === '0') { e.preventDefault(); zoom(1); }
  });

  // ---------- Kopf und Start ----------
  $('b-phase').textContent = APP.phase;
  $('ver').textContent = `${APP.phase} · v${APP.version} · Build ${APP.build} · ${APP.date}`;
  window.lyr.ffmpeg().then(r => { $('ff').textContent = 'Werkzeug: ' + r.text; $('tools').classList.add(r.ok ? 'ok' : 'err'); });

  // ---------- Fenster ----------
  let onClose = null;
  function openModal(title, wide) {
    $('mtitle').textContent = title; $('box').classList.toggle('wide', !!wide);
    const b = $('mbody'); b.replaceChildren(); b.scrollTop = 0;
    $('modal').classList.add('open'); onClose = null; return b;
  }
  function closeModal() { $('modal').classList.remove('open'); if (onClose) onClose(); onClose = null; }
  $('mclose').onclick = closeModal;
  $('modal').addEventListener('mousedown', e => { if (e.target === $('modal')) closeModal(); });

  // Phase
  $('b-phase').onclick = () => {
    const b = openModal(APP.phase);
    b.append(el('p', null, `${APP.name} ist in der Phase ${APP.phase}. Das Programm kann Fehler enthalten und sich noch stark ändern.`),
      el('p', null, 'Gebaut wird in Phasen nach Konzept.md: A Gerüst mit Installer (jetzt), B Projekte und Import, C TapTool und Renderer in der App, D Claude in der App, E fertiges Video ohne Magix, F Feinschliff bis 1.0.0.'));
  };

  // Tipps
  $('b-tips').onclick = () => {
    const b = openModal('Tipps'); const ul = el('ul', 'tips');
    const tip = html => { const li = el('li'); li.innerHTML = html; ul.append(li); };   // nur feste Texte von hier
    tip('<b>Zoom:</b> <kbd>Strg</kbd> + Mausrad oder <kbd>Strg</kbd> + <kbd>+</kbd> / <kbd>-</kbd>. <kbd>Strg</kbd> + <kbd>0</kbd> setzt zurück. Der Zoom bleibt gespeichert.');
    tip('<b>Hell oder Dunkel:</b> oben rechts umschalten. «Wie Windows» folgt der Einstellung von Windows.');
    tip('<b>Update:</b> Lyricster sucht nur, wenn du «Update suchen» drückst oder «Automatische Updates» einschaltest. Heruntergeladen und installiert wird nie von selbst.');
    tip('<b>Fenster schliessen:</b> <kbd>Esc</kbd> oder ein Klick neben das Fenster.');
    tip('<b>TapTool und Renderer:</b> bis Phase C weiter über «TapTool starten.bat» und «Textspur rendern.bat» im Projektordner.');
    tip('<b>Deine Songs</b> bleiben, wo sie sind. Deinstallieren oder Updaten löscht nichts davon.');
    b.append(ul);
  };

  // Changelog: Hauptversion -> Nebenversion -> Version, aufklappbar
  function showChangelog() {
    const b = openModal('Changelog', true);
    const tree = new Map();
    for (const v of INFO.changelog) {
      const p = v.version.split('.'), major = p[0], minor = p[0] + '.' + p[1];
      if (!tree.has(major)) tree.set(major, new Map());
      const m = tree.get(major); if (!m.has(minor)) m.set(minor, []); m.get(minor).push(v);
    }
    const cl = el('div', 'cl'); let first = true;
    for (const [major, minors] of tree) {
      const dM = el('details'); dM.open = true; dM.append(el('summary', null, 'Version ' + major + '.x'));
      for (const [minor, vers] of minors) {
        const dm = el('details'); dm.open = first; dm.append(el('summary', null, 'v' + minor));
        for (const v of vers) {
          const dv = el('details'); dv.open = first; first = false;
          const s = el('summary', null, 'v' + v.version); s.append(el('span', 'd', v.date)); dv.append(s);
          const ul = el('ul');
          for (const it of v.items) { const li = el('li'); li.append(el('span', 'ty ' + it.type, it.type), document.createTextNode(it.text)); ul.append(li); }
          dv.append(ul); dm.append(dv);
        }
        dM.append(dm);
      }
      cl.append(dM);
    }
    const row = el('div', 'row');
    row.append(btn('Alle aufklappen', 'c-all', () => cl.querySelectorAll('details').forEach(d => d.open = true)),
               btn('Alle zuklappen', 'c-all', () => cl.querySelectorAll('details details').forEach(d => d.open = false)));
    b.append(row, cl);
  }
  $('b-changelog').onclick = showChangelog;

  // Rechtstexte mit zwei Reitern
  function showLegal(tab) {
    const b = openModal('Nutzungsbedingungen · Datenschutz', true);
    const tabs = el('div', 'seg'), body = el('div', 'legal');
    const paint = t => {
      tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.tab === t));
      body.replaceChildren();
      INFO.legal[t].forEach(([h, p], i) => { if (i === 0) body.append(el('h3', null, h)); else { if (h) body.append(el('h3', null, h)); body.append(el('p', null, p)); } });
      body.append(el('div', 'stand', 'Fassung vom ' + APP.legalDate));
    };
    [['terms', 'Nutzungsbedingungen'], ['privacy', 'Datenschutz']].forEach(([k, n]) => { const x = btn(n, 'l-tab', () => paint(k)); x.dataset.tab = k; tabs.append(x); });
    b.append(tabs, body); paint(tab);
  }

  // Support
  $('b-support').onclick = () => {
    const b = openModal('Support & Social Media');
    b.append(el('p', null, `Fragen, Probleme oder Ideen zu ${APP.name}? Schreib mir über einen dieser Kanäle, das ist gleichzeitig der Support-Kontakt.`));
    const r1 = el('div', 'row');
    r1.append(btn('Instagram · housi_666', 's-insta', () => window.lyr.open('instagram')), btn('TikTok · @housi_666', 's-tiktok', () => window.lyr.open('tiktok')));
    const r2 = el('div', 'row');
    r2.append(btn('Nutzungsbedingungen', 's-terms', () => showLegal('terms')), btn('Datenschutzerklärung', 's-priv', () => showLegal('privacy')), btn('Changelog', 's-chg', showChangelog));
    b.append(r1, el('p', null, 'Rechtliches und Versionen:'), r2);
  };

  // ---------- Update ----------
  const MB = n => (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
  let U = await window.lyr.upd.state(), paintUpd = null;
  window.lyr.upd.onState(s => { U = s; if (paintUpd) paintUpd(); if (s.phase === 'available' && !$('modal').classList.contains('open')) toast(s.message); });
  $('b-update').onclick = () => {
    const b = openModal('Update');
    const top = el('div', 'row');
    const auto = btn('', 'tog u-auto', async () => { settings = await window.lyr.setting('autoUpdate', !settings.autoUpdate); paint(); });
    const check = btn('Update suchen', 'u-check', () => window.lyr.upd.check());
    top.append(auto, check);
    const info = el('p', null, `Installiert: v${APP.version} · Build ${APP.build}. Updates kommen von GitHub (${APP.repo}).`);
    const msg = el('div', 'msg');
    const mid = el('div');
    const dl = btn('Herunterladen', 'u-dl', () => window.lyr.upd.download());
    const cancel = btn('Abbrechen', 'u-cancel', () => window.lyr.upd.cancel());
    const bar = el('div', 'bar'), fill = el('i'); bar.append(fill);
    const mb = el('div', 'mb');
    const bottom = el('div', 'row end');
    const gh = btn('Releases auf GitHub', 'u-gh', () => window.lyr.open('github'));
    // Installieren: von Anfang an sichtbar, aber gesperrt bis der Download fertig und die Summe geprüft ist
    const inst = btn('Installieren', 'tog u-inst', async () => { if (!(await window.lyr.upd.install())) toast('Installer liess sich nicht starten'); });
    bottom.append(gh, inst);
    b.append(info, top, msg, mid, bottom);
    function paint() {
      const p = U.phase, busy = p === 'checking' || p === 'downloading' || p === 'verifying';
      auto.textContent = 'Automatische Updates: ' + (settings.autoUpdate ? 'Ein' : 'Aus');
      auto.classList.toggle('on', !!settings.autoUpdate);
      check.disabled = busy;
      msg.textContent = U.message || 'Noch nicht gesucht.';
      msg.className = 'msg' + (p === 'error' ? ' err' : (p === 'uptodate' || p === 'ready') ? ' ok' : '');
      mid.replaceChildren();
      if (p === 'available') mid.append(dl);
      if (p === 'downloading' || p === 'verifying' || p === 'ready') {
        const tot = U.total || U.size || 0;
        fill.style.width = tot ? Math.min(100, U.got / tot * 100).toFixed(1) + '%' : '0';
        mb.textContent = MB(U.got || 0) + (tot ? ' von ' + MB(tot) : '');
        mid.append(bar, mb);
        if (p === 'downloading') { const r = el('div', 'row'); r.append(cancel); mid.append(r); }
      }
      inst.disabled = p !== 'ready'; inst.classList.toggle('on', p === 'ready');
    }
    paintUpd = paint; onClose = () => { paintUpd = null; };
    paint();
  };
})();
