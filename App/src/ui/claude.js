// Lyricster · v0.2.9.0 · Build 51 · 2026-11-29
// Oberfläche Phase D: Claude in der App. Seitenleiste rechts in der Projektansicht: Gespräch pro Song, Werkzeug-Schritte,
// Prüfbilder, Freigabe von Renders, Anmeldung über Claude Code. Claude stellt nur das Drehbuch ein (F8.7).
'use strict';
window.addEventListener('lyr-ready', () => {
  const { $, el, btn, toast } = window.LYR_UI;
  const api = window.lyr.cla;
  let pid = null, busy = false, cs = null;   // offenes Projekt, Claude arbeitet, Status von Claude Code

  const mediaUrl = (id, rel, thumb) => 'lyr-media://song/' + id + '/' + rel.split('/').map(encodeURIComponent).join('/') + (thumb ? '?thumb=1' : '');
  const open = () => document.body.classList.contains('chat-on');
  function toggle(on) {
    document.body.classList.toggle('chat-on', on);
    $('pv-claude').classList.toggle('on', on);
    if (on) { checkStatus(); load(); setTimeout(() => $('ch-input').focus(), 50); }
  }
  $('pv-claude').onclick = () => toggle(!open());
  $('ch-close').onclick = () => toggle(false);

  // Projekt gewechselt (projects.js meldet es)
  window.addEventListener('lyr-project', e => { if (e.detail !== pid) { pid = e.detail; if (open()) load(); } });

  // ---------- Status von Claude Code ----------
  async function checkStatus() {
    const st = $('ch-status'); st.replaceChildren(el('span', 'dim small', 'Claude Code wird gesucht …'));
    const r = await api.status(); cs = r.ok ? r.data : { found: false };
    st.replaceChildren();
    if (!cs.found) {
      st.append(el('div', 'small', 'Claude Code ist auf diesem Computer nicht gefunden. Lyricster nutzt dein installiertes Claude Code (Claude-App oder Claude Code) mit deinem Abo.'));
      st.append(btn('Neu prüfen', 'ch-recheck', checkStatus));
    } else if (!cs.loggedIn) {
      st.append(el('div', 'small', 'Claude Code ' + cs.version + ' ist da, aber noch nicht angemeldet. Die Anmeldung öffnet ein Fenster und danach den Browser; Lyricster sieht keine Zugangsdaten.'));
      const row = el('div', 'row');
      row.append(btn('Bei Claude anmelden', 'ch-login', async () => { const x = await api.login(); toast(x.ok ? 'Anmeldefenster geöffnet. Danach «Neu prüfen»' : x.error); }), btn('Neu prüfen', 'ch-recheck', checkStatus));
      st.append(row);
    } else st.append(el('span', 'dim small', 'Claude Code ' + cs.version + ' · angemeldet' + (cs.method ? ' (' + cs.method + ')' : '')));
  }

  // ---------- Verlauf ----------
  async function load() {
    if (!pid) return;
    const r = await api.history(pid); if (!r.ok) return;
    busy = r.data.busy;
    const list = $('ch-list'); list.replaceChildren();
    if (!r.data.items.length) list.append(el('div', 'ch-hello', 'Sag Claude, was im Video anders werden soll, zum Beispiel: «Im zweiten Chorus mehr Wackeln, die Hook rot» oder «Mach Prüfbilder bei 1:00 und 1:12 und sag mir, ob etwas überlappt». Claude ändert nur das Drehbuch und die Zeilendatei (vorher gesichert), nie das Timing. Renders gibst du hier frei.'));
    for (const it of r.data.items) list.append(item(it));
    paintBusy(); scrollDown();
  }
  const scrollDown = () => { const l = $('ch-list'); l.scrollTop = l.scrollHeight; };
  function item(it) {
    const d = el('div', 'ch-item ch-' + it.role);
    if (it.role === 'images') {
      d.append(el('div', 'dim small', it.text));
      const g = el('div', 'ch-imgs');
      for (const rel of it.images || []) { const im = el('img'); im.src = mediaUrl(pid, rel, false) + '?v=' + Date.now(); im.title = 'Klick: gross öffnen'; im.onclick = () => window.lyr.prj.openFile(pid, rel); g.append(im); }
      d.append(g);
    } else if (it.role === 'approval') {
      d.append(el('div', 'ch-ahead', 'Claude möchte rendern: ' + (it.format === 'final' ? 'Final 4K60 (rund 30 Minuten)' : 'Entwurf 720p (2 bis 3 Minuten)')));
      if (it.text) d.append(el('div', 'small', it.text));
      if (it.state === 'offen') {
        const row = el('div', 'row');
        row.append(btn('Freigeben', 'ch-ok', () => decide(it.req, true)), btn('Ablehnen', 'ch-no', () => decide(it.req, false)));
        d.append(row);
      } else d.append(el('div', 'dim small', it.state === 'freigegeben' ? 'freigegeben' : 'abgelehnt'));
    } else if (it.role === 'tool') d.textContent = '› ' + it.text;
    else {
      d.textContent = it.text;
      if (it.login) { const row = el('div', 'row'); row.append(btn('Bei Claude anmelden', 'ch-login', () => api.login())); d.append(row); }
    }
    return d;
  }
  async function decide(req, ok) {
    const r = await api.decide(pid, req, ok);
    if (!r.ok) toast(r.error); load();
  }
  function paintBusy() {
    $('ch-busy').hidden = !busy;
    $('ch-send').hidden = busy; $('ch-stop').hidden = !busy;
  }

  // ---------- Senden ----------
  async function send() {
    const inp = $('ch-input'), text = inp.value.trim();
    if (!text || !pid || busy) return;
    if (cs && cs.found && !cs.loggedIn) { toast('Zuerst bei Claude anmelden'); return; }
    const r = await api.send(pid, text);
    if (!r.ok) { toast(r.error); return; }
    inp.value = ''; busy = true; paintBusy();
  }
  $('ch-send').onclick = send;
  $('ch-input').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
  $('ch-stop').onclick = () => pid && api.stop(pid);
  $('ch-new').onclick = async () => {
    if (!pid) return;
    if (busy) { toast('Claude arbeitet noch'); return; }
    await api.reset(pid); load(); toast('Neue Unterhaltung');
  };

  // Meldungen aus dem Hauptprozess
  api.onEvent(x => {
    if (x.id !== pid) return;
    if (x.item) {
      const list = $('ch-list'); const hello = list.querySelector('.ch-hello'); if (hello) hello.remove();
      if (x.item.role === 'approval' || (x.item.role === 'info' && /freigegeben|abgelehnt/.test(x.item.text))) return load();
      list.append(item(x.item)); scrollDown();
    }
    if (x.busy !== undefined) {
      busy = x.busy; paintBusy();
      if (!x.busy && x.status) { window.dispatchEvent(new CustomEvent('lyr-refresh', { detail: { id: x.id, status: x.status } })); if (!cs || !cs.loggedIn) checkStatus(); }
    }
  });
});
