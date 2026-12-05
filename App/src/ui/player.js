// Lyricster · v0.3.17.0 · Build 85 · 2026-12-05
// Abspieler in der Kopfzeile (Housi 05.12.2026: «den Song überall abspielen»). Ein einziger Ton für die ganze App:
// Kopfzeile und Texteditor steuern dasselbe Audio. Es spielt das Haupt-Audio (Rolle Master) des offenen Projekts und
// läuft weiter, wenn du die Ansicht wechselst. Läuft ein anderer Song, bleibt er, bis du pausierst; das nächste
// Abspielen nimmt dann den Song des offenen Projekts. TapTool und Videos halten ihn an. Strg+Leertaste = Abspielen/Pause.
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const aud = $('lyr-audio'), box = $('hp'), pos = $('hp-pos');
  const mmss = t => !isFinite(t) ? '0:00' : Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const url = (id, rel) => 'lyr-media://song/' + id + '/' + rel.split('/').map(encodeURIComponent).join('/');
  let loaded = null, want = null, seeking = false;   // loaded = {id, rel, name}; want = Song des offenen Projekts
  function load(id, rel, name) {
    if (!id || !rel) return false;
    if (loaded && loaded.id === id && loaded.rel === rel) { loaded.name = name || loaded.name; paint(); return true; }
    aud.pause(); loaded = { id, rel, name: name || '' }; aud.src = url(id, rel); paint(); return true;
  }
  function toggle() {
    if (aud.paused && want && (!loaded || loaded.id !== want.id || loaded.rel !== want.rel)) load(want.id, want.rel, want.name);
    if (!aud.getAttribute('src')) return;
    if (aud.paused) aud.play().catch(() => {}); else aud.pause();
  }
  function paint() {
    box.hidden = !loaded && !want;
    const name = loaded ? loaded.name : want ? want.name : '';
    $('hp-name').textContent = name; $('hp-name').title = loaded ? loaded.rel.split('/').pop() : '';
    $('hp-toggle').textContent = aud.paused ? '▶' : '❚❚';
    $('hp-toggle').title = (aud.paused ? 'Abspielen' : 'Pause') + (name ? ': ' + name : '') + ' (Strg+Leertaste)';
    if (!seeking && aud.duration) pos.value = Math.round(aud.currentTime / aud.duration * 1000);
    $('hp-time').textContent = mmss(aud.currentTime) + ' / ' + mmss(aud.duration);
  }
  // offenes Projekt (kommt aus projects.js)
  window.addEventListener('lyr-current', e => {
    const s = e.detail;
    want = s && s.audio && s.audio.file ? { id: s.id, rel: s.audio.file, name: s.name } : null;
    if (want && aud.paused) load(want.id, want.rel, want.name);   // pausiert: gleich zum offenen Song wechseln (Stelle bleibt, wenn es derselbe ist)
    paint();
  });
  $('hp-toggle').onclick = toggle;
  pos.addEventListener('input', () => { seeking = true; if (aud.duration) $('hp-time').textContent = mmss(pos.value / 1000 * aud.duration) + ' / ' + mmss(aud.duration); });
  pos.addEventListener('change', () => { if (aud.duration) aud.currentTime = pos.value / 1000 * aud.duration; seeking = false; });
  for (const ev of ['play', 'pause', 'loadedmetadata', 'seeked', 'ended', 'timeupdate', 'emptied']) aud.addEventListener(ev, paint);
  // Videos (Render abspielen) halten den Song an
  document.addEventListener('play', e => { if (e.target !== aud && e.target.tagName === 'VIDEO') aud.pause(); }, true);
  window.addEventListener('keydown', e => {
    if (!e.ctrlKey || !(e.code === 'Space' || e.key === ' ')) return;
    if (!$('tap').hidden) return;   // im TapTool hat es sein eigenes Abspielen
    e.preventDefault(); toggle();
  });
  window.LYR_PLAYER = { audio: aud, load, toggle, pause: () => aud.pause(), loaded: () => loaded };
  paint();
})();
