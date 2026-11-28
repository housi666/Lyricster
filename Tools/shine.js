// Lyricster · v0.2.0.0 · Build 17 · 28.11.2026
// übernommen aus Kreuzung v0.3.15.1
// Glänzende Display-Knöpfe nach Regelwerk: alle Knöpfe bekommen die Klasse .shiny, den Text in <span class="t">
// und laufen im gleichen Takt (ein gemeinsamer Lichtstreifen über den ganzen Bildschirm, Variable --shp).
(function () {
  'use strict';
  function prep(b) {
    if (b.classList.contains('shiny')) return;
    b.classList.add('shiny');
    const k = b.children;
    if (k.length === 1 && k[0].tagName === 'SPAN') { k[0].classList.add('t'); return; }
    const s = document.createElement('span'); s.className = 't';
    while (b.firstChild) s.appendChild(b.firstChild);
    b.appendChild(s);
  }
  function scan(root) { if (root.tagName === 'BUTTON') prep(root); if (root.querySelectorAll) root.querySelectorAll('button').forEach(prep); }
  function start() {
    scan(document.body);
    new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(n => { if (n.nodeType === 1) scan(n); }); }).observe(document.body, { childList: true, subtree: true });
    const mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq && mq.matches) { document.documentElement.classList.add('calm'); return; }
    const PERIOD = 7000, RUN = 0.5, TILE = 1200;
    let lastT = 0;
    function loop(ts) {
      if (ts - lastT > 33) {
        lastT = ts;
        const p = (ts % PERIOD) / PERIOD, vw = window.innerWidth;
        const x = p < RUN ? -TILE + (vw + TILE) * (p / RUN) : -TILE * 2;
        document.documentElement.style.setProperty('--shp', x + 'px');
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
