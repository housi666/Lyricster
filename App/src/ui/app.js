// Lyricster · v0.3.19.4 · Build 100 · 2026-12-18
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

  // ---------- Hell / Dunkel (Auswahl nur in den Einstellungen, Housi 05.12.2026) ----------
  function paintTheme(dark) { document.documentElement.classList.toggle('light', !dark); }
  window.lyr.onTheme(dark => paintTheme(dark));
  paintTheme(INFO.dark);

  // ---------- Kurzmeldung und Tasten ----------
  let toastT = 0;
  function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1200); }
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('modal').classList.contains('open')) { closeModal(); return; }
    if (e.ctrlKey && ['+', '=', '-', '0'].includes(e.key)) e.preventDefault();   // kein Seitenzoom; Grösse über Einstellungen
  });
  window.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

  // ---------- Kopf und Start ----------
  $('b-phase').textContent = APP.phase;
  $('ver').textContent = `v${APP.version} · Build ${APP.build} · ${APP.date}`;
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
    b.append(el('p', null, `${APP.name} ist in der Phase ${APP.phase} (Phasenmodell nach Regelwerk: Pre-Alpha, Alpha, Beta, Prerelease, 1.0.0). Das Programm kann Fehler enthalten und sich noch stark ändern.`),
      el('p', null, 'Gebaut wird in Phasen nach Konzept.md: A Gerüst mit Installer (jetzt), B Projekte und Import, C TapTool und Renderer in der App, D Claude in der App, E fertiges Video ohne Magix, F Feinschliff bis 1.0.0.'));
  };

  // Tipps nach Regelwerk P19: Kategorien, zuerst Allgemein; Hinweis auf Claude/KI (P12); Changelog auch hier (E14)
  const TIPS = {
    'Allgemein': [
      '<b>Lyricster</b> macht Lyricvideos zu deinen eigenen Songs: Text schreiben, Timing tippen, Effekte einstellen, fertiges Video mit Hintergrund, ganz ohne Magix.',
      '<b>Ohne KI und ohne Internet:</b> Lyricster läuft selbstverständlich ganz ohne KI und ohne Internetverbindung: Projekte, Text, TapTool, Effekte, Prüfbilder, Video, PDF und DOCX entstehen alle auf deinem Rechner. Claude, Update suchen und die Links unter Support sind freiwillige Zusätze, die das Netz brauchen.',
      '<b>Mit KI erstellt:</b> Lyricster wurde von Housi mit Claude (KI von Anthropic) programmiert. In der App hilft Claude auf Wunsch mit: unter «Einstellungen» einschalten (Standard aus), dann Knopf «Claude» im Projekt.',
      '<b>Deine Songs</b> bleiben, wo sie sind. Lyricster merkt sich nur die Ordner. Deinstallieren oder Updaten löscht nichts davon; vor jedem Speichern legt Lyricster eine Sicherung in <b>Sicherung/</b> an.'
    ],
    'Projekt': [
      '<b>Dateien holen:</b> «Kopieren …» oder Dateien ins Fenster ziehen, dann den Zielordner wählen (automatisch, Hauptordner, Unterordner oder ein Ordner nach Wahl). Doppeltes wird nicht kopiert.',
      '<b>Name ändern:</b> Knopf neben dem Songnamen; die Dateien von Lyricster werden mit umbenannt.',
      '<b>Song hinzufügen:</b> Unter «Projekte» einen Ordner wählen oder ins Fenster ziehen. Ein Song kann aus mehreren Ordnern kommen (z. B. Tracks an einem anderen Ort).',
      '<b>Übersicht mit Kacheln:</b> Jede Kachel zeigt den Stand (Punkt grün, gelb, rot) und öffnet ihren Bereich als eigene Seite. «‹ Übersicht» führt zurück.',
      '<b>Audio:</b> Die Spur mit der Rolle <b>Master</b> ist der Ton im Video. Click, Drums, Snare, Bass, Gitarre, Gesang und Effekt steuern nur die Effekte (Click: Tempowechsel).',
      '<b>Bilder:</b> Ein Bild als <b>Hintergrund</b> wählen macht aus der Textspur das fertige Video; eine <b>Tiefenkarte</b> (hell = nah) lässt Text hinter Bäume oder Figuren gehen.',
      '<b>Hintergrund pro Songteil:</b> Unter Bilder ziehst du ein Bild aus der Galerie auf die Kachel eines Songteils (oder klickst die Kachel an). Mit «alle Chorus gleich» bekommen alle Chorus-Teile dasselbe Bild; eine passende Tiefenkarte kommt von selbst dazu. Beim Wechsel blendet das Bild weich über.',
      '<b>Logo und Abspann:</b> Im Drehbuch wählst du «Logo: automatisch», «am Anfang», «als Abspann» oder «aus». Automatisch kommt das Logo an den Anfang, wenn vorne mindestens 7 Sekunden Musik ohne Gesang sind, sonst als Abspann nach der letzten Zeile (das Video wird dafür wenn nötig ein paar Sekunden länger).',
      '<b>Links im Abspann:</b> Trag deine Links einmal unter Einstellungen → «Meine Links» ein und wähl im Drehbuch pro Song bis zu vier aus. Sie stehen im Abspann unter dem Logo, nur als Text; anklickbar machst du sie in der Beschreibung auf der Plattform.',
      '<b>Bilder-Zeichen:</b> Unter Bilder zeigt ✓, dass ein Bild in diesem Projekt verwendet wird, und ↗, dass es (oder eine Kopie davon) schon in einem anderen Projekt verwendet wird. Fahr mit der Maus darüber für Details.'
    ],
    'Text': [
      '<b>Text schreiben:</b> Kachel «Text schreiben». Eine Zeile = eine Einblendung, <b># Chorus 1</b> = Songteil, Leerzeile = neue Strophe auf dem Textblatt, // = Notiz.',
      '<b>Textblatt:</b> PDF und DOCX im Layout deiner Vorlage (Titel und Datum oben, bpm und Stimmung auf Seite 1). «Heute» setzt das heutige Datum.',
      '<b>Abspielen beim Schreiben:</b> Über dem Text läuft der Song (Strg+Leertaste = Abspielen/Pause). Sind Zeilen getippt, leuchtet die aktuelle Zeile im Textblatt, und «Ab Zeile» spielt ab der Zeile mit dem Cursor.',
      '<b>Songteil einfügen:</b> Songteil oben packen und an die Stelle im Text ziehen, oder Cursor setzen und anklicken. Gleichnamige Teile werden neu nummeriert (z. B. Chorus 2 wird Chorus 3); im Drehbuch gewählte Songteile dann kurz prüfen.',
      '<b>Import und Aufräumen:</b> TXT, DOCX und PDF lassen sich importieren. «Aufräumen» erkennt Songteile und entfernt Akkorde und Aufzählungszeichen; du siehst vorher, was sich ändert.',
      '<b>Version:</b> Jede gespeicherte Änderung zählt die zweite Zahl hoch (1.0, 1.1 …). Die erste Zahl bestimmst du im Feld «Version».',
      '<b>Reaktionsausgleich:</b> unter «Einstellungen → TapTool»; «Latenz messen» bestimmt ihn (Leertaste auf jeden Klick). Er wird von jeder getippten Zeit abgezogen und gilt für alle Songs.',
      '<b>TapTool:</b> Kachel «Text und Timing». Getippte Zeiten bleiben an ihren Zeilen, auch wenn du den Text später änderst. Alle Tasten unter «Tipps» oben rechts (Taste H).',
      '<b>Zeiten als Text:</b> Bei jedem Speichern im TapTool schreibt Lyricster zusätzlich <b>&lt;Song&gt;_Zeiten.txt</b> in den Songordner: jede Zeile mit Start, Ende und Text, nach Songteilen gegliedert. Zum Lesen und Weitergeben; massgebend bleibt die Timing-Datei.',
      '<b>Rückgängig im TapTool:</b> Strg+Z macht jede Änderung rückgängig (Zeiten, Marker, Verschieben, Text), Strg+R stellt sie wieder her.',
      '<b>Welle greifen:</b> Im TapTool mit rechter oder mittlerer Maustaste die Wellenform greifen und verschieben. Auf leerer Stelle ziehen markiert alle Zeilen im Rahmen.',
      '<b>Zoom im TapTool:</b> Umschalt+Mausrad über der Wellenform zoomt hinein und hinaus. Mit Umschalt gedrückt ziehen markierst du alle Zeilen im Rahmen.',
      '<b>Mehrere Zeilen verschieben:</b> Im TapTool mit Umschalt+Klick einen Bereich markieren (Strg+Klick einzeln), dann den markierten Block im Zoom ziehen oder Y / X drücken.'
    ],
    'Effekte': [
      '<b>Bühnenlicht und Audiovisualizer:</b> Unter Atmosphäre im Drehbuch: Scheinwerfer, Farblicht und Strobo sowie Balken, Kreis und Welle, die der Musik folgen. Strobo sparsam einsetzen (Lichtempfindlichkeit), am besten nur in einzelnen Songteilen.',
      '<b>Drehbuch:</b> Kachel «Effekte und Atmosphäre»: Titel, Hook, rote Wörter (Farbe per Farbpunkt oder frei wählbar), Art der Songteile, Wort für Wort, Tiefe, KI-Hinweis.',
      '<b>Atmosphäre:</b> Klappmenü im Drehbuch, in Gruppen: Wetter und Natur (Nebel, Glut, Asche, Regen, Schnee, Blätter), Wesen (Krähen, Fledermäuse, Schatten, Augen), Licht und Bühne (Blitze, Laser, Scheinwerfer, Farblicht, Strobo) und Audiovisualizer (Balken, Kreis, Welle). Pro Ebene Stärke, Lage (hinter dem Text, vor dem Text hinter Bäumen, ganz vorne) und Songteile per Klick.',
      '<b>Augen:</b> Raubtier, Dämon und Spinne beliebig mischen; «einzeln» zeigt immer nur ein Paar, «mehrere» auch viele gleichzeitig. Farbe und Grösse wählbar.',
      '<b>Zurückhaltend:</b> Lieber wenige Ebenen gleichzeitig. Mit «Prüfbilder machen» siehst du in Sekunden, wie es aussieht.'
    ],
    'Video': [
      '<b>Prüfbilder</b> zuerst, dann <b>Rendern …</b> mit der Vorlage «Entwurf 720p» (wenige Minuten) zum Anschauen, am Schluss «YouTube 4K60» mit Ton.',
      '<b>Rendern …</b> öffnet ein Fenster: Vorlagen, Inhalt (nur Text, Text + Atmosphäre oder Text + Atmosphäre + Hintergrund), Ton (mit oder ohne), Seitenverhältnis 16:9 quer oder 9:16 hoch, Format (MP4 H.264 oder H.265, MOV ProRes, WebM VP9), Auflösung (4K bis 720p), Bilder pro Sekunde und Qualität. Lyricster merkt sich deine letzte Wahl.',
      '<b>Eigenes Logo:</b> Unter Einstellungen → «Logo im Video» wählst du Housi-Logo, ein eigenes Bild (am besten PNG mit durchsichtigem Hintergrund) oder kein Logo. Wann es kommt, steht im Drehbuch.',
      '<b>Schnitt:</b> Stille am Anfang und Ende automatisch abschneiden, Start und Ende von Hand, Ein- und Ausblenden. Das Timing bleibt unverändert.',
      '<b>KI-Hinweis:</b> Entwurf und Video mit Hintergrund tragen den Hinweis in den Metadaten. Beim Hochladen dieselbe Zeile in die Beschreibung setzen («Zeile kopieren» unter Rendern); bei YouTube das Häkchen für synthetische Inhalte nur bei realistisch wirkenden Bildern.',
      '<b>Fürs Schnittprogramm</b> (Magix, DaVinci Resolve, Premiere): «Text transparent» oder «Text + Atmosphäre transparent» (ProRes 4444, ohne Chroma Key) oder «Text auf Schwarz» (für Chroma Key). Ohne Ton ist es immer der ganze Song ab 0:00, passt also genau auf die Musik; mit Ton gilt der Schnitt.',
      '<b>Nie überschrieben:</b> Fertige Dateien tragen die Build-Nummer im Namen; gibt es sie schon, kommt -2, -3 dazu. Ein Render läuft im Hintergrund weiter, die Leiste unten zeigt den Stand.'
    ],
    'Claude': [
      '<b>Einschalten:</b> Claude ist bei der Installation aus. Unter «Einstellungen → Claude» einschalten; dann erscheinen die Kachel und der Knopf «Claude» im Projekt und «Claude räumt auf» im Schreibwerkzeug.',
      '<b>Claude in der App</b> nutzt dein installiertes Claude Code mit deinem Abo. Beim ersten Mal «Bei Claude anmelden».',
      '<b>Was Claude darf:</b> in den Ordnern des Songs lesen, Drehbuch und Zeilendatei ändern (vorher gesichert). Das Timing ändert nur du im TapTool.',
      '<b>Renders</b> fragt Claude nur an; du gibst sie im Gespräch frei. «Claude räumt auf» im Schreibwerkzeug ordnet einen Text.'
    ],
    'Bedienung': [
      '<b>Song überall abspielen:</b> Oben in der Kopfzeile spielt der Song des offenen Projekts; er läuft weiter, wenn du die Ansicht wechselst. Strg+Leertaste = Abspielen/Pause (nicht im TapTool, das hat sein eigenes).',
      '<b>Lautstärke:</b> Regler oben in der Kopfleiste, gilt für Videos und das TapTool. Doppelklick setzt 100 %.',
      '<b>Zurück und Vor:</b> Die Seitentasten der Maus führen eine Stufe zurück (Bereich, Übersicht, Projekte, Start; schliessen auch Fenster) und wieder vor.',
      '<b>HUD-Grösse:</b> Unter «Einstellungen» stellst du ein, wie gross Schrift und Knöpfe sind (75 bis 200 %).',
      '<b>Fenster:</b> Ziehen an der Ecke ändert die Grösse frei, maximiert bleibt maximiert. Grösse und Lage bleiben beim nächsten Start erhalten.',
      '<b>Hell oder Dunkel:</b> in den Einstellungen; «Wie Windows» folgt Windows.',
      '<b>Speichern</b> im Schreibwerkzeug auch mit <kbd>Strg</kbd>+<kbd>S</kbd>. Fenster schliessen mit <kbd>Esc</kbd> oder Klick daneben.'
    ],
    'Update': [
      '<b>Wo:</b> Update und Support findest du unter «Einstellungen». Ein Punkt am Knopf Einstellungen zeigt ein gefundenes Update.',
      '<b>Nur auf Knopfdruck:</b> Lyricster sucht nur, wenn du «Update suchen» drückst oder «Automatische Updates» einschaltest (Standard: aus). Eingeschaltet sucht es bei jedem Start und meldet ein neues Update unten rechts.',
      '<b>Sicher:</b> Heruntergeladen und installiert wird nie von selbst. Nach dem Download prüft Lyricster die Prüfsumme (SHA-256), erst dann lässt sich installieren.',
      '<b>Lokal:</b> Ohne GitHub installierst du einfach die neue Setup-Datei; Songs und Einstellungen bleiben.'
    ],
    'Changelog': null
  };
  function showTips(cat) {
    const b = openModal('Tipps', true);
    const tabs = el('div', 'seg tabs'), body = el('div');
    const paint = c => {
      tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.cat === c));
      body.replaceChildren();
      if (c === 'Changelog') { body.append(changelogTree()); return; }
      const ul = el('ul', 'tips');
      for (const html of TIPS[c]) { const li = el('li'); li.innerHTML = html; ul.append(li); }   // nur feste Texte von hier
      body.append(ul);
    };
    Object.keys(TIPS).forEach(c => { const x = btn(c, 'tip-tab', () => paint(c)); x.dataset.cat = c; tabs.append(x); });
    b.append(tabs, body); paint(cat || 'Allgemein');
  }
  $('b-tips').onclick = () => showTips();

  // Einstellungen: Darstellung (Hell/Dunkel) und HUD-Grösse in Prozent
  function showSettings() {
    const b = openModal('Einstellungen');
    b.append(el('h3', 'sh', 'HUD-Grösse'),
      el('p', null, 'Grösse von Schrift, Knöpfen und Fenstern in Lyricster. Das Programmfenster selbst bleibt, wie du es ziehst oder maximierst.'));
    const seg = el('div', 'seg hud');
    INFO.hudSteps.forEach(p => {
      const x = btn(p + ' %', 'hud-step', async () => { settings = await window.lyr.setting('hud', p); paint(); toast('HUD-Grösse ' + p + ' %'); });
      x.dataset.p = p; seg.append(x);
    });
    const paint = () => seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', Number(x.dataset.p) === (settings.hud || 100)));
    const theme = el('div', 'seg');
    [['light', 'Hell'], ['dark', 'Dunkel'], ['system', 'Wie Windows']].forEach(([t, n]) => {
      const x = btn(n, 'th-' + t, async () => { settings = await window.lyr.setting('theme', t); const i = await window.lyr.info(); paintTheme(i.dark); paintT(); });
      x.dataset.t = t; theme.append(x);
    });
    const paintT = () => theme.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.t === settings.theme));
    b.append(seg, el('h3', 'sh', 'Darstellung'), theme);
    // TapTool (Build 91): Reaktionsausgleich und Latenz messen, vorher in der Leiste des TapTools
    const lagIn = el('input', 'inp small-inp'); lagIn.type = 'number'; lagIn.step = 5; lagIn.value = settings.tapLag ?? ''; lagIn.placeholder = '0';
    lagIn.onchange = async () => { settings = await window.lyr.setting('tapLag', lagIn.value === '' ? null : Number(lagIn.value)); lagIn.value = settings.tapLag ?? ''; toast('Reaktionsausgleich ' + (settings.tapLag ?? 0) + ' ms'); };
    const lagRow = el('div', 'row'); lagRow.append(el('span', null, 'Reaktionsausgleich'), lagIn, el('span', 'dim', 'ms'), btn('Latenz messen …', 'set-lat', () => showLatency(v => { lagIn.value = v; lagIn.onchange(); })));
    b.append(el('h3', 'sh', 'TapTool'), el('p', 'dim small', 'Wird von jeder getippten Zeit abgezogen: so viel tippst du samt Tastatur und Kopfhörer zu spät. Am besten mit «Latenz messen» bestimmen. Gilt für alle Songs.'), lagRow);
    // Meine Links (Build 96): einmal hier eintragen, pro Song im Drehbuch auswählen, welche im Abspann stehen
    const NL = String.fromCharCode(10);
    const lk = el('textarea', 'inp links-in'); lk.rows = 4; lk.value = (settings.links || []).join(NL);
    lk.placeholder = ['youtube.com/@deinname', 'instagram.com/deinname', 'spotify: Dein Name'].join(NL);
    lk.onchange = async () => { settings = await window.lyr.setting('links', lk.value.split(NL)); lk.value = (settings.links || []).join(NL); window.dispatchEvent(new CustomEvent('lyr-links')); toast((settings.links || []).length + ' Link(s) gespeichert'); };
    b.append(el('h3', 'sh', 'Meine Links'), el('p', 'dim small', 'Eine Zeile pro Link, so wie er im Video stehen soll (höchstens 10). Im Drehbuch eines Songs wählst du aus, welche im Abspann unter dem Logo erscheinen. Im Video sind sie nur Text; anklickbar machst du sie in der Beschreibung auf der Plattform.'), lk);
    // Logo im Video (Build 97): Housi-Logo, eigenes Bild oder keines; gilt für alle Songs (im Drehbuch: wann es kommt)
    const lgSeg = el('div', 'seg'), lgPrev = el('div', 'logo-prev'), lgInfo = el('div', 'dim small');
    const lgPick = btn('Bild wählen …', 'set-logo', async () => { settings = await window.lyr.pickLogo(); paintLg(); });
    [['housi', 'Housi-Logo'], ['eigen', 'Eigenes Logo'], ['aus', 'Kein Logo']].forEach(([v, n]) => {
      const x = btn(n, 'lg-' + v, async () => {
        if (v === 'eigen' && !settings.logoFile) { settings = await window.lyr.pickLogo(); paintLg(); return; }
        settings = await window.lyr.setting('logo', v); paintLg();
      });
      x.dataset.v = v; lgSeg.append(x);
    });
    async function paintLg() {
      lgSeg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === (settings.logo || 'housi')));
      lgPrev.replaceChildren(); lgInfo.textContent = '';
      if (settings.logo === 'eigen') {
        const p = await window.lyr.logoPreview();
        if (p) { const im = el('img'); im.src = p.url; im.alt = 'Eigenes Logo'; lgPrev.append(im); lgInfo.textContent = p.name + ' · ' + p.w + ' × ' + p.h + ' Pixel'; }
        else lgInfo.textContent = 'Kein Bild gewählt: im Video steht dann das Housi-Logo.';
      }
      lgPick.hidden = settings.logo !== 'eigen';
    }
    const lgRow = el('div', 'row'); lgRow.append(lgSeg, lgPick);
    b.append(el('h3', 'sh', 'Logo im Video'), el('p', 'dim small', 'Am besten ein PNG mit durchsichtigem Hintergrund, gross genug (mindestens 1000 Pixel breit). Lyricster blendet es mit einem leichten Leuchten ein und aus. Wann es kommt (am Anfang, als Abspann oder gar nicht), wählst du pro Song im Drehbuch.'), lgRow, lgPrev, lgInfo);
    paintLg();
    // Claude (Build 91): ein- und ausschaltbar, bei der Installation aus
    const cl = btn('', 'tog set-claude', async () => { settings = await window.lyr.setting('claude', !settings.claude); paintClaude(); paintC(); });
    const paintC = () => { cl.textContent = 'Claude in der App: ' + (settings.claude ? 'ein' : 'aus'); cl.classList.toggle('on', !!settings.claude); };
    b.append(el('h3', 'sh', 'Claude'), el('p', 'dim small', 'Zeigt die Kachel und Leiste «Claude» im Projekt und «Claude räumt auf» im Schreibwerkzeug. Braucht ein installiertes Claude Code mit Abo. Lyricster funktioniert auch ganz ohne.'), cl);
    paintC();
    // Update und Support (seit Build 90 hier statt in der Kopfzeile)
    const uRow = el('div', 'row');
    uRow.append(btn('Update …', 'set-upd', () => showUpdate()), btn('Support & Social Media …', 'set-sup', () => showSupport()));
    const uMsg = el('div', 'dim small', (U.message || 'Noch nicht nach Updates gesucht.') + (settings.autoUpdate ? '' : ' Automatische Suche beim Start: aus (unter «Update …» einschalten).'));
    b.append(el('h3', 'sh', 'Update und Support'), uMsg, uRow);
    paint(); paintT();
    if (window.LYR_UI.settingsExtra && settings.claude) window.LYR_UI.settingsExtra(b);
  }
  $('b-settings').onclick = showSettings;
  // Claude ein/aus (Build 91): ausgeschaltet verschwinden Kachel, Knopf, Leiste und «Claude räumt auf»
  function paintClaude() {
    document.body.classList.toggle('no-claude', !settings.claude);
    if (!settings.claude && document.body.classList.contains('chat-on')) { const c = $('ch-close'); if (c) c.click(); document.body.classList.remove('chat-on'); }
  }
  paintClaude();
  // Latenz messen (Build 91, wie im TapTool): 4 Vorzähler, dann 8 Takte Klick mit 120 bpm; Leertaste auf jeden Klick.
  // Ergebnis = Mittel der Treffer bis 60 ms um den Median, Ausgabelatenz des Geräts schon abgezogen
  function showLatency(apply) {
    const b = openModal('Latenz messen');
    b.append(el('p', null, 'Du hörst 4 Vorzähler-Klicks, dann 8 Takte Klick. Drück die Leertaste genau auf jeden Klick der 8 Takte. Daraus wird berechnet, wie viel du (samt Tastatur und Kopfhörer) zu spät oder zu früh tippst.'));
    const grid = el('div', 'latgrid'), res = el('div', 'msg'), row = el('div', 'row end');
    const COUNT = 4, N = 32, beat = 0.5; let ctx = null, clicks = [], taps = [], running = false, result = null, raf = 0;
    const heard = () => ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0);
    const cells = []; for (let i = 0; i < COUNT + N; i++) { const c = el('div', i < COUNT ? 'count' : '', i < COUNT ? 'vor ' + (i + 1) : (Math.floor((i - COUNT) / 4) + 1) + '.' + ((i - COUNT) % 4 + 1)); cells.push(c); grid.append(c); }
    const go = btn('▶ Start', 'lat-go', () => running ? stop() : start());
    const ok = btn('Übernehmen', 'tog lat-ok', () => { if (result != null) { apply(result); closeModal(); } }); ok.disabled = true;
    row.append(go, ok); b.append(grid, res, row);
    function start() {
      ctx = ctx || new AudioContext({ latencyHint: 'interactive' }); ctx.resume();
      clicks = []; taps = []; result = null; ok.disabled = true; res.textContent = ''; cells.forEach(c => c.classList.remove('hit', 'miss', 'now'));
      const t0 = ctx.currentTime + 0.5, gain = ((settings.volume ?? 100) / 100) ** 2;
      for (let i = 0; i < COUNT + N; i++) {
        const t = t0 + i * beat, o = ctx.createOscillator(), g = ctx.createGain(); clicks.push(t);
        o.frequency.value = i % 4 === 0 ? 1760 : 1100; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.6 * gain, t + 0.002); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.06);
      }
      running = true; go.firstChild.textContent = '■ Stopp';
      const tick = () => { if (!running) return; const now = heard(); let idx = -1; clicks.forEach((t, i) => { if (now >= t - beat / 2) idx = i; }); cells.forEach((c, i) => c.classList.toggle('now', i === idx)); if (now > clicks[clicks.length - 1] + beat) return finish(); raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    }
    function stop() { running = false; cancelAnimationFrame(raf); go.firstChild.textContent = '▶ Start'; cells.forEach(c => c.classList.remove('now')); }
    function finish() {
      stop(); cells.forEach((c, i) => { if (i >= COUNT && !taps.some(x => x.i === i)) c.classList.add('miss'); });
      if (taps.length < 8) { res.textContent = 'Zu wenige Treffer (' + taps.length + ' von ' + N + '). Nochmals versuchen.'; return; }
      const offs = taps.map(x => x.off).sort((a, b) => a - b), med = offs[Math.floor(offs.length / 2)], good = offs.filter(o => Math.abs(o - med) <= 0.06);
      result = Math.round(good.reduce((a, b) => a + b, 0) / good.length * 1000);
      res.textContent = 'Dein Durchschnitt: ' + (result >= 0 ? '+' : '') + result + ' ms (' + good.length + ' Treffer). «Übernehmen» setzt den Reaktionsausgleich.'; ok.disabled = false; ok.classList.add('on');
    }
    const key = e => {
      if (e.code !== 'Space') return; e.preventDefault(); e.stopPropagation(); if (e.repeat || !running) return;
      const t = heard(); let best = -1; for (let i = COUNT; i < clicks.length; i++) if (best < 0 || Math.abs(clicks[i] - t) < Math.abs(clicks[best] - t)) best = i;
      const off = t - clicks[best]; if (Math.abs(off) > beat / 2 || taps.some(x => x.i === best)) return;
      taps.push({ i: best, off }); cells[best].classList.add('hit'); cells[best].textContent = (off >= 0 ? '+' : '') + Math.round(off * 1000);
    };
    document.addEventListener('keydown', key, true);
    onClose = () => { stop(); document.removeEventListener('keydown', key, true); if (ctx) ctx.close(); };
  }

  // Changelog: Hauptversion -> Nebenversion -> Version, aufklappbar
  function changelogTree() {
    const wrap = el('div');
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
    wrap.append(row, cl);
    return wrap;
  }
  function showChangelog() { openModal('Changelog', true).append(changelogTree()); }
  $('b-changelog').onclick = showChangelog;
  // Regelwerk E14: Neuheiten nach einem Update (nur die neueste Version)
  if (INFO.showNews && INFO.changelog.length) {
    const v = INFO.changelog[0], b = openModal('Neu in Lyricster');
    const box = el('div', 'cl news'); box.append(el('h3', null, 'v' + v.version + ' · Build ' + APP.build + ' · ' + v.date));
    const ul = el('ul'); for (const it of v.items) { const li = el('li'); li.append(el('span', 'ty ' + it.type, it.type), document.createTextNode(it.text)); ul.append(li); }
    const row = el('div', 'row end'); row.append(btn('Ganzer Changelog', 'news-all', showChangelog));
    box.append(ul); b.append(box, row);
  }

  // Rechtstexte mit zwei Reitern
  function showLegal(tab) {
    const b = openModal('Nutzungsbedingungen · Datenschutz', true);
    const tabs = el('div', 'seg'), body = el('div', 'legal');
    const paint = t => {
      tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.tab === t));
      body.replaceChildren();
      const L = INFO.legal[t];
      body.append(el('h2', 'ltitle', L.title));
      if (L.stand) body.append(el('div', 'stand', 'Fassung vom ' + L.stand.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, s, c) => s + c.toUpperCase())));
      for (const b of L.blocks) {
        if (b.h) body.append(el('h3', null, b.h));
        else if (b.p) body.append(el('p', null, b.p));
        else if (b.ul) { const ul = el('ul'); b.ul.forEach(x => ul.append(el('li', null, x))); body.append(ul); }
      }
    };
    [['terms', 'Nutzungsbedingungen'], ['privacy', 'Datenschutz']].forEach(([k, n]) => { const x = btn(n, 'l-tab', () => paint(k)); x.dataset.tab = k; tabs.append(x); });
    b.append(tabs, body); paint(tab);
  }

  // Support (seit Build 90 in den Einstellungen)
  const showSupport = () => {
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
  // Hinweis beim Start (Build 90): findet die Suche ein Update, erscheint unten rechts eine Meldung mit «Ansehen»;
  // der Knopf Einstellungen bekommt einen Punkt, bis das Update installiert ist
  const paintDot = () => {
    const on = ['available', 'downloading', 'verifying', 'ready'].includes(U.phase), b = $('b-settings'), d = b.querySelector('.upddot');
    if (on && !d) { const i = el('i', 'upddot'); b.append(i); b.title = 'Update verfügbar: unter Einstellungen'; } else if (!on && d) { d.remove(); b.title = ''; }
  };
  function updNote() {
    if ($('updnote')) return;
    const n = el('div', null); n.id = 'updnote';
    n.append(el('b', null, 'Update verfügbar'), el('div', 'dim small', U.message || ''));
    const row = el('div', 'row end');
    row.append(btn('Später', 'un-later', () => n.remove()), btn('Ansehen', 'tog on un-open', () => { n.remove(); showUpdate(); }));
    n.append(row); document.body.append(n);
  }
  window.lyr.upd.onState(s => { const was = U.phase; U = s; if (paintUpd) paintUpd(); paintDot(); if (s.phase === 'available' && was !== 'available' && !paintUpd) updNote(); });
  paintDot(); if (U.phase === 'available') updNote();
  const showUpdate = () => {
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

  // ---------- Ansichten: Start, Projekte, Projekt ----------
  function show(view) {
    for (const v of ['start', 'projects', 'project', 'tap', 'write']) $(v).hidden = v !== view;
    if (view !== 'tap') $('tv-frame').src = 'about:blank';   // TapTool schliessen (es hat schon gespeichert)
    $('b-home').hidden = view === 'start';
  }
  $('b-home').onclick = () => show('start');

  // ---------- Zurück und Vor (Maus-Seitentasten, Browser-Tasten; Housi 29.11.2026) ----------
  // Zurück geht eine Stufe zurück und merkt sich, wie es wieder vorwärts geht; Vor nimmt den letzten Schritt wieder auf.
  const fwd = []; let lastNav = 0;
  const visible = v => !$(v).hidden;
  function navBack() {
    if ($('modal').classList.contains('open')) { closeModal(); return; }
    const P = window.LYR_PRJ || {};
    if (visible('write')) { const cur = P.current && P.current(); $('wv-back').click(); if (cur && visible('project')) fwd.push(() => window.dispatchEvent(new CustomEvent('lyr-write', { detail: cur }))); return; }
    if (visible('tap')) { $('tv-back').click(); fwd.push(() => P.openTap && P.openTap(false)); return; }
    if (visible('project')) {
      const c = P.cat && P.cat(), id = P.id && P.id();
      $('pv-back').click();
      fwd.push(c ? () => P.openCat(c) : () => P.openProject(id));
      return;
    }
    if (visible('projects')) { show('start'); fwd.push(() => $('b-projects').click()); return; }
  }
  function navForward() { const f = fwd.pop(); if (f) f(); }
  function nav(dir) {
    const now = Date.now(); if (now - lastNav < 250) return; lastNav = now;   // gleiche Taste kann auf zwei Wegen kommen
    dir === 'back' ? navBack() : navForward();
  }
  window.lyr.onNav(nav);
  // Maustaste 4/5 auf der Seite (falls Windows kein app-command schickt) und Tasten «Browser zurück/vor»
  window.addEventListener('mouseup', e => { if (e.button === 3 || e.button === 4) { e.preventDefault(); nav(e.button === 3 ? 'back' : 'forward'); } });
  window.addEventListener('mousedown', e => { if (e.button === 3 || e.button === 4) e.preventDefault(); });
  window.addEventListener('keydown', e => { if (e.key === 'BrowserBack' || e.key === 'BrowserForward') { e.preventDefault(); nav(e.key === 'BrowserBack' ? 'back' : 'forward'); } });
  window.LYR_NAV = { back: () => nav('back'), forward: () => nav('forward') };

  // ---------- Lautstärke (Housi 29.11.2026): ein Regler für alle Wiedergaben, bleibt gespeichert ----------
  // Videos in der App (auch später eingefügte) und das TapTool im Rahmen (per Nachricht)
  let volume = settings.volume ?? 100, volT = 0;
  const applyVolume = () => {
    $('vol').value = volume; $('vol-val').textContent = volume + ' %';
    $('vol').style.setProperty('--p', volume + '%');
    $('vol-ico').textContent = volume === 0 ? 'Stumm' : 'Ton';
    document.querySelectorAll('video, audio').forEach(v => { v.volume = (volume / 100) ** 2; });
    const f = $('tv-frame'); if (f && f.contentWindow) { f.contentWindow.postMessage({ lyrVolume: volume }, '*'); if (settings.tapLag != null) f.contentWindow.postMessage({ lyrLag: settings.tapLag }, '*'); }
  };
  $('vol').addEventListener('input', () => { volume = Number($('vol').value); applyVolume(); clearTimeout(volT); volT = setTimeout(async () => { settings = await window.lyr.setting('volume', volume); }, 300); });
  $('vol').addEventListener('dblclick', () => { volume = 100; applyVolume(); window.lyr.setting('volume', 100); });
  document.addEventListener('play', e => { if (e.target.matches && e.target.matches('video, audio')) e.target.volume = (volume / 100) ** 2; }, true);
  $('tv-frame').addEventListener('load', applyVolume);
  applyVolume();
  // Kopfleiste kann in schmalen Fenstern umbrechen: Höhe für die Claude-Leiste bereitstellen
  const hdr = document.querySelector('header');
  new ResizeObserver(() => document.documentElement.style.setProperty('--hdr', hdr.offsetHeight + 'px')).observe(hdr);
  window.LYR_UI = { $, el, btn, openModal, closeModal, toast, show, INFO, getSettings: () => settings, onModalClose: fn => { onClose = fn; } };
  window.dispatchEvent(new Event('lyr-ready'));
})();
