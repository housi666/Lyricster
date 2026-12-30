// Lyricster · v0.3.19.7 · Build 103 · 2026-12-30
// Changelog im Programm (Regelwerk: neueste Version zuerst; Typen neu, besser, fix, intern).
// Die ausführliche Fassung pro Build steht in Changelog.txt im Projektordner.
'use strict';
module.exports = [
  { version: '0.3.19.7', date: '2026-12-30', items: [
    { type: 'neu', text: 'Neues App-Symbol: buntes Klemmbrett mit LC und zwei Textzeilen' },
    { type: 'fix', text: 'Startbildschirm zeigt wieder das richtige Datum zum Build (stand seit Ende November auf 2026-11-30)' }
  ] },
  { version: '0.3.19.6', date: '2026-12-20', items: [
    { type: 'besser', text: 'Code aufgeräumt: nicht mehr benutzte Funktionen und Schnittstellen entfernt; alle Module werden weiter gebraucht. Für dich ändert sich nichts' }
  ] },
  { version: '0.3.19.5', date: '2026-12-18', items: [
    { type: 'fix', text: 'TapTool spielt den Master des Projekts: wer unter Audio eine andere Datei zum Master macht, hört sie jetzt auch im TapTool (vorher galt weiter die Datei aus der Zeile @audio im Text)' }
  ] },
  { version: '0.3.19.4', date: '2026-12-18', items: [
    { type: 'besser', text: 'TapTool: beim Ein- und Ausschalten von «Bearbeiten» erscheint oben kein Hinweis mehr («Bearbeiten aus: Leertaste = Abspielen/Pause»); der Knopf zeigt den Zustand' }
  ] },
  { version: '0.3.19.3', date: '2026-12-14', items: [
    { type: 'neu', text: 'Zeiten als Text: bei jedem Speichern im TapTool entsteht zusätzlich <Song>_Zeiten.txt im Songordner, jede Zeile mit Start, Ende und Text, nach Songteilen gegliedert' }
  ] },
  { version: '0.3.19.2', date: '2026-12-06', items: [
    { type: 'neu', text: 'Hochformat 9:16 für Reels, TikTok, YouTube Shorts und Stories: im Render-Fenster «Seitenverhältnis 16:9 quer / 9:16 hoch» und die Vorlage «Reels/TikTok 9:16»; der Text bricht schmaler um (bis drei Reihen), das Bild wird auf die Mitte zugeschnitten, Logo, Links und Nebel passen sich an. Auch Prüfbilder im Hochformat (Knopf neben «Prüfbilder machen»)' },
    { type: 'neu', text: 'Drei Inhalte zum Exportieren: nur Text, Text + Atmosphäre, Text + Atmosphäre + Hintergrund; dazu per Knopf mit oder ohne Ton. Text + Atmosphäre geht auch durchsichtig (ProRes 4444) fürs eigene Video darunter' },
    { type: 'fix', text: 'Durchsichtige Ausgabe (ProRes 4444): halbdurchsichtige Lichter, Nebel und die Glow-Ränder des Texts waren zu dunkel; die Farben stimmen jetzt' },
    { type: 'besser', text: '«Social 1080p» (war querformatig) ersetzt durch «Reels/TikTok 9:16»; Prüfbilder im Hochformat werden in der Übersicht ganz gezeigt' }
  ] },
  { version: '0.3.19.1', date: '2026-12-06', items: [
    { type: 'neu', text: 'Render/Export: ein Knopf «Rendern …» öffnet ein Fenster mit Vorlagen (Entwurf 720p, YouTube 4K60, Social 1080p, Textspur transparent, Textspur auf Schwarz), Format (MP4 H.264, MP4 H.265, MOV ProRes 422, WebM VP9, MOV ProRes 4444 transparent), Auflösung (4K, 1440p, 1080p, 720p), Bilder pro Sekunde (60, 50, 30, 25, 24) und Qualität; die letzte Wahl bleibt gemerkt. Ersetzt die Knöpfe «Entwurf 720p», «Video 4K60» und «Textspur für Magix»' },
    { type: 'neu', text: 'Textspur mit durchsichtigem Hintergrund (ProRes 4444): im Schnittprogramm ohne Chroma Key über das Video legen' },
    { type: 'neu', text: 'Eigenes Logo: unter Einstellungen «Logo im Video» Housi-Logo, ein eigenes Bild (PNG, JPG oder WebP) oder kein Logo; das eigene Logo wird mit leichtem Leuchten ein- und ausgeblendet, am Anfang oder im Abspann wie im Drehbuch gewählt' },
    { type: 'besser', text: 'Fertige Dateien: auch .mov und .webm erscheinen in der Liste und lassen sich löschen' }
  ] },
  { version: '0.3.19.0', date: '2026-12-06', items: [
    { type: 'neu', text: 'Logo als Abspann: Beginnt der Gesang gleich am Anfang, kommen Titel und Logo nach der letzten Zeile statt über den ersten Zeilen; das Video wird dafür wenn nötig ein paar Sekunden länger (am Schluss Stille)' },
    { type: 'neu', text: 'Im Drehbuch «Logo: automatisch / am Anfang / als Abspann / aus»' },
    { type: 'neu', text: 'Links im Abspann: unter Einstellungen «Meine Links» eintragen, im Drehbuch pro Song bis zu vier auswählen; sie stehen als Text unter dem Logo' },
    { type: 'fix', text: 'Atmosphäre und Hintergrund in Songteilen ohne Text (z. B. eine Bridge nur mit Musik): sie bekommen jetzt die Zeit zwischen dem Teil davor und danach; vorher erschienen dort gewählte Effekte wie die Augen gar nicht' },
    { type: 'besser', text: 'Bilder: «Verfügbare Bilder» lässt sich auf- und zuklappen (mit Anzahl und aktuellem Hintergrund)' }
  ] },
  { version: '0.3.18.9', date: '2026-12-06', items: [
    { type: 'besser', text: 'Der Bereich «Video und Textspur» heisst jetzt «Render/Export»' }
  ] },
  { version: '0.3.18.8', date: '2026-12-05', items: [
    { type: 'neu', text: 'Render-Dateien löschen: unter «Fertige Dateien» ankreuzen (einzeln, alle oder «Angefangene auswählen») und «Ausgewählte löschen»; sie kommen mit Rückfrage in den Papierkorb' }
  ] },
  { version: '0.3.18.7', date: '2026-12-05', items: [
    { type: 'besser', text: 'Bild packen scrollt gleich hinunter zu den Songteil-Kacheln; am oberen und unteren Rand scrollt die Ansicht beim Ziehen weiter' }
  ] },
  { version: '0.3.18.6', date: '2026-12-05', items: [
    { type: 'besser', text: 'Hintergrund pro Songteil als Kacheln: Bild aus der Galerie auf einen Songteil ziehen oder den Songteil anklicken und das Bild wählen; × setzt zurück' },
    { type: 'neu', text: '«alle Chorus gleich» (und so für jeden Songteil, der mehrmals vorkommt): ein Bild für alle gleichen Songteile auf einmal' }
  ] },
  { version: '0.3.18.5', date: '2026-12-05', items: [
    { type: 'besser', text: 'Reaktionsausgleich und «Latenz messen» sind jetzt unter Einstellungen → TapTool und gelten für alle Songs' },
    { type: 'neu', text: 'Claude lässt sich unter Einstellungen ein- und ausschalten; bei der Installation ist es aus (dann keine Kachel, kein Knopf und kein «Claude räumt auf»)' },
    { type: 'besser', text: 'Tipps auf den neuesten Stand gebracht (Atmosphäre-Gruppen, Augen, rote Wörter in Farbe, Bilder pro Songteil, Einstellungen)' }
  ] },
  { version: '0.3.18.4', date: '2026-12-05', items: [
    { type: 'besser', text: 'Update und Support sind jetzt unter Einstellungen; ist die automatische Suche eingeschaltet, meldet Lyricster beim Start ein neues Update unten rechts (mit «Ansehen»), und der Knopf Einstellungen bekommt einen Punkt' },
    { type: 'besser', text: 'Heller Modus etwas grauer, Knöpfe darin etwas dunkler als der Hintergrund' },
    { type: 'behoben', text: 'Drehbuch: die Liste der Songteile zeigt alle Teile statt nur der ersten sechs' }
  ] },
  { version: '0.3.18.3', date: '2026-12-05', items: [
    { type: 'besser', text: 'Alles im Glas-Look: Auswahlfelder sind Glasknöpfe in der Farbe des Bereichs (mit Glanz und Lichtstreifen), Eingabefelder, Lautstärke und Abspieler oben sind Glas' }
  ] },
  { version: '0.3.18.2', date: '2026-12-05', items: [
    { type: 'neu', text: 'Bilder zeigen, wo sie verwendet werden: ✓ = in diesem Projekt (Hintergrund, Tiefenkarte oder Songteil), ↗ = in einem anderen Projekt, auch als Kopie; der Hinweis beim Darüberfahren nennt wofür bzw. welches Projekt' }
  ] },
  { version: '0.3.18.1', date: '2026-12-05', items: [
    { type: 'neu', text: 'Hintergrund pro Songteil: unter Bilder wählst du für jeden Songteil ein eigenes Bild (mit eigener Tiefenkarte); beim Wechsel blendet es in einer Sekunde weich über, kurz bevor der Songteil beginnt' }
  ] },
  { version: '0.3.18.0', date: '2026-12-05', items: [
    { type: 'neu', text: 'Augen in drei Arten: Raubtier (Schlitzpupille), Dämon (runde Glut, flackert) und Spinne (acht kleine Augen); beliebig mischen, dazu «einzeln» (immer nur ein Paar) oder «mehrere»' },
    { type: 'neu', text: 'Bühnenlicht: Scheinwerfer (Lichtkegel von oben, schwenken im Takt), Farblicht (Farbflächen von unten, Farbwechsel jeden Takt) und Strobo (Blitze auf kräftigen Schlägen, Salve bei Drops)' },
    { type: 'neu', text: 'Audiovisualizer aus der Musik: Balken von Bass bis Höhen am unteren Rand, Kreis um die Bildmitte, der ausschlägt und mit dem Bass pumpt, und Welle (die Schwingung als Linie); Farbe und Grösse wählbar' },
    { type: 'besser', text: 'Atmosphäre in Gruppen: Wetter und Natur, Wesen, Licht und Bühne, Audiovisualizer' }
  ] },
  { version: '0.3.17.0', date: '2026-12-05', items: [
    { type: 'neu', text: 'Song überall abspielen: Abspieler oben in der Kopfzeile (Abspielen/Pause, Springen, Zeit). Er spielt den Song des offenen Projekts und läuft weiter, wenn du die Ansicht wechselst; Texteditor und Kopfzeile teilen denselben Ton. Strg+Leertaste überall' },
    { type: 'neu', text: 'Farbe der «roten» Wörter wählbar: Rot, Orange, Gelb, Gold, Grün, Blau, Violett, Pink, Weiss oder frei' },
    { type: 'besser', text: 'Atmosphäre im Drehbuch als Klappmenü; die Kopfzeile zeigt, welche Effekte eingeschaltet sind' }
  ] },
  { version: '0.3.16.0', date: '2026-12-05', items: [
    { type: 'neu', text: 'Atmosphäre «Augen»: mehrere leuchtende Augenpaare im Dunkeln mit Schlitzpupillen. Sie gehen auf, blinzeln, schauen umher und gehen wieder zu; bei Drops öffnen sich mehrere auf einmal. Farbe (Gelb, Rot, Grün, Blau, Weiss) und Grösse wählbar, Standard hinter dem Text und hinter Bäumen' }
  ] },
  { version: '0.3.15.2', date: '2026-12-05', items: [
    { type: 'besser', text: 'TapTool: Knopf «Tipps» oben rechts (auch Taste H) mit allen Tasten nach Themen geordnet; die Hinweiszeilen unten im Bild sind weg, die Zeilenliste hat mehr Platz' }
  ] },
  { version: '0.3.15.1', date: '2026-12-05', items: [
    { type: 'fix', text: 'Songteil einfügen (Klick oder Ziehen): der Text springt nicht mehr nach oben, die Ansicht bleibt, wo sie war' }
  ] },
  { version: '0.3.15.0', date: '2026-12-05', items: [
    { type: 'neu', text: 'Texteditor mit Abspielen: Song abspielen und pausieren (auch Strg+Leertaste), 5 Sekunden zurück und vor, Zeitleiste zum Springen. Mit getippten Zeiten leuchtet die aktuelle Zeile im Textblatt, und «Ab Zeile» spielt ab der Zeile mit dem Cursor' }
  ] },
  { version: '0.3.14.2', date: '2026-12-05', items: [
    { type: 'neu', text: 'Text bearbeiten: Songteile lassen sich jetzt auch packen und an die gewünschte Stelle im Text ziehen (Klick fügt weiterhin an der Cursorstelle ein)' },
    { type: 'besser', text: 'Songteil am Ende einer Strophe nutzt die vorhandene Leerzeile als Abstand, keine doppelte Leerzeile mehr' }
  ] },
  { version: '0.3.14.1', date: '2026-12-05', items: [
    { type: 'besser', text: 'Hell/Dunkel nur noch in den Einstellungen; die Auswahl oben im Hauptbildschirm ist weg' }
  ] },
  { version: '0.3.14.0', date: '2026-12-05', items: [
    { type: 'neu', text: 'Text bearbeiten: Songteil einfügen per Klick (Intro, Verse, Pre-Chorus, Chorus, Bridge, Break, Breakdown, 2Step, Clean, Solo, Interlude, Outro, Schluss oder eigener Name) an der Cursorstelle; gleichnamige Songteile werden neu nummeriert, Strg+Z macht es rückgängig' }
  ] },
  { version: '0.3.13.0', date: '2026-12-01', items: [
    { type: 'neu', text: 'KI-Hinweis: Entwurf und Video mit Hintergrund tragen in den Metadaten «Hintergrundbilder mit KI erstellt» (Text und Schalter im Drehbuch). Unter Rendern kopierst du dieselbe Zeile für die Videobeschreibung' }
  ] },
  { version: '0.3.12.0', date: '2026-12-01', items: [
    { type: 'besser', text: 'Rendern rund 2,4-mal schneller: Video und Entwurf laufen in Stücken gleichzeitig auf mehreren Prozessorkernen, Hintergrund und Vordergrund werden nur noch einmal gelesen' },
    { type: 'neu', text: 'Kodieren mit der Grafikkarte (NVIDIA, AMD oder Intel), wenn vorhanden, sonst wie bisher mit dem Prozessor. Gleiche Qualität, die Videodatei wird etwa doppelt so gross' }
  ] },
  { version: '0.3.11.2', date: '2026-11-30', items: [
    { type: 'besser', text: '«Video 4K60» macht nur noch das 4K-Video. Die zusätzliche 1080p-Kopie entfällt, zum Anschauen gibt es den Entwurf 720p. Das spart ein paar Minuten und rund 130 MB pro Render' }
  ] },
  { version: '0.3.11.1', date: '2026-11-30', items: [
    { type: 'besser', text: 'Das App-Symbol (Taskleiste, Startmenü, Installer) zeigt das LC jetzt im bunten Lyricster-Verlauf wie Schriftzug und Logo' }
  ] },
  { version: '0.3.11.0', date: '2026-11-30', items: [
    { type: 'neu', text: 'TapTool: Rückgängig mit Strg+Z und Wiederherstellen mit Strg+R (auch Strg+Y) für alle Änderungen: getippte Zeiten, Feinkorrektur, Verschieben, Marker, Laden eines Stands und Text. Bis 200 Schritte' },
    { type: 'besser', text: 'TapTool: Strg+Z machte bisher nur Textänderungen rückgängig' }
  ] },
  { version: '0.3.10.1', date: '2026-11-30', items: [
    { type: 'neu', text: 'TapTool: in der Wellenform mit der Maus einen Rahmen ziehen (auf leerer Stelle, mit Umschalt überall) markiert alle Zeilen darin' },
    { type: 'neu', text: 'TapTool: Ansicht greifen und verschieben mit rechter oder mittlerer Maustaste, bei «Bearbeiten aus» auch mit der linken' }
  ] },
  { version: '0.3.10.0', date: '2026-11-30', items: [
    { type: 'neu', text: 'TapTool: Umschalt+Mausrad über der Wellenform zoomt weit hinein und hinaus, von 0,5 Sekunden bis zum ganzen Song. Die Einstellung bleibt gespeichert' },
    { type: 'neu', text: 'TapTool: mehrere Zeilen direkt in der Wellenform markieren. Umschalt+Klick für einen Bereich, Strg+Klick für einzelne, Umschalt gedrückt ziehen für alle Zeilen im Rahmen (mit Strg dazu)' }
  ] },
  { version: '0.3.9.0', date: '2026-11-30', items: [
    { type: 'neu', text: 'TapTool: mehrere Zeilen markieren (Umschalt+Klick oder Umschalt+↑↓ für einen Bereich, Strg+Klick einzeln dazu oder weg, Esc hebt auf) und gemeinsam verschieben: markierten Block in der Zoom-Ansicht ziehen, oder Y / X (10 ms, mit Umschalt 50 ms). Abstände bleiben gleich, Marker darin wandern mit, Einrasten an den Rändern der Auswahl' },
    { type: 'besser', text: 'TapTool: Q/W/A/S (Anfang und Ende fein) wirken auf alle markierten Zeilen' }
  ] },
  { version: '0.3.8.1', date: '2026-11-30', items: [
    { type: 'besser', text: 'Klar gesagt: Lyricster läuft selbstverständlich ganz ohne KI und ohne Internet. Steht jetzt auf dem Startbildschirm, als erster Tipp und in den Nutzungsbedingungen; Claude und Updates sind freiwillige Zusätze' }
  ] },
  { version: '0.3.8.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Import mit Zielordner: Nach «Kopieren …» oder dem Ziehen von Dateien ins Fenster fragt Lyricster «Wohin kopieren?»: automatisch, Hauptordner, ein Unterordner, ein weiterer Ordner des Songs oder ein anderer Ordner nach Wahl. Was schon im Zielordner liegt, wird nicht kopiert; ein Ordner ausserhalb kommt als weiterer Ordner zum Song' },
    { type: 'besser', text: 'Knopf «Name ändern» neben dem Songnamen (bisher nur per Klick auf den Namen)' },
    { type: 'fix', text: 'Ordner im Hauptordner wurden nicht als solche erkannt, wenn der Pfad mit / statt \\ gespeichert war' }
  ] },
  { version: '0.3.7.3', date: '2026-11-29', items: [
    { type: 'neu', text: 'Zurück- und Vor-Tasten an der Maus (und Browser-Tasten der Tastatur): Zurück schliesst ein offenes Fenster oder geht eine Stufe zurück (Bereich → Übersicht → Projekte → Start, TapTool und Schreibwerkzeug → Projekt), Vor geht wieder dorthin. Funktioniert auch über dem TapTool' }
  ] },
  { version: '0.3.7.2', date: '2026-11-29', items: [
    { type: 'besser', text: 'TapTool-Hilfe nachgeführt: Textfenster nennt alle Kopfangaben (@datum, @stimmung, @kuenstler, @version), Leerzeile = Strophe, dass die Version hochzählt und Strg+S; Tastenleiste mit Strg+S und «Laden»' },
    { type: 'besser', text: 'TapTool: oben links ohne «LC», wie in der App' }
  ] },
  { version: '0.3.7.1', date: '2026-11-29', items: [
    { type: 'besser', text: 'Tipps auf den neuesten Stand gebracht und neu gegliedert: Allgemein, Projekt, Text, Effekte, Video, Claude, Bedienung, Update (unter anderem Kacheln, Schreibwerkzeug, Atmosphäre, Schnitt, Claude, Lautstärke, offline)' }
  ] },
  { version: '0.3.7.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Schnitt: Im Bereich «Video und Textspur» schneidest du Stille am Anfang und Ende automatisch ab, setzt Start und Ende von Hand (z. B. 0:05 bis 3:50,5) und lässt das Video ein- und ausblenden. Lyricster zeigt, wo im Master wirklich Ton ist und wie lang das Video wird' },
    { type: 'neu', text: 'Dein Timing bleibt dabei unverändert; Bild und Ton werden gemeinsam verschoben. Gilt für Entwurf und Video, die Textspur für Magix bleibt ganz' }
  ] },
  { version: '0.3.6.0', date: '2026-11-29', items: [
    { type: 'besser', text: 'Projektansicht in Kategorien: Die Übersicht zeigt farbige Kacheln (Ordner, Audio, Text und Timing, Text schreiben, Effekte und Atmosphäre, Video und Textspur, Bilder, Videos, Claude) mit dem Stand und einem Punkt grün, gelb oder rot. Ein Klick öffnet den Bereich als eigene Seite, «‹ Übersicht» führt zurück' }
  ] },
  { version: '0.3.5.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Version des Songtexts: Jede gespeicherte Änderung zählt die zweite Zahl hoch (1.0, 1.1, 1.2 …), im Schreibwerkzeug und im TapTool. Die erste Zahl bestimmst du im Feld «Version»; setzt du sie auf 2, geht es mit 2.0 weiter' },
    { type: 'neu', text: 'Die Version steht im Textblatt unten links (PDF, DOCX und Vorschau), die Seitenzahl wie bisher rechts' }
  ] },
  { version: '0.3.4.1', date: '2026-11-29', items: [
    { type: 'besser', text: 'Schreibwerkzeug: Knopf «Heute» neben dem Datum trägt das heutige Datum ein' }
  ] },
  { version: '0.3.4.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Schreibwerkzeug: «Text schreiben» im Projekt öffnet den Songtext mit Live-Vorschau im Layout deines Textblatts. Künstler, Datum, bpm und Stimmung stehen oben als Felder. Eine Datei für beides: Video und Textblatt' },
    { type: 'neu', text: 'Export als PDF und DOCX nach deiner Vorlage: Titel und Datum auf jeder Seite, bpm und Stimmung auf Seite 1, Songteile fett, Text eingerückt, Seitenzahl unten rechts. Landet im Hauptordner, nie überschrieben' },
    { type: 'neu', text: 'Import von TXT, DOCX und PDF (alte Textblätter); dabei wird aufgeräumt, und du siehst das Ergebnis, bevor es übernommen wird' },
    { type: 'neu', text: '«Aufräumen» repariert zusammengewürfelte Notizen: erkennt Songteile ([Chorus], CHORUS:, Refrain, Strophe 1 …), entfernt Akkord-Zeilen, Aufzählungszeichen und Seitenzahlen, vereinheitlicht Apostrophe und Leerzeilen, holt Tempo, Stimmung und Datum heraus. «Claude räumt auf» lässt Claude den Rest ordnen' },
    { type: 'besser', text: 'Speichern sichert vorher in Sicherung/ und verweigert, wenn die Datei inzwischen im TapTool oder von Claude geändert wurde' }
  ] },
  { version: '0.3.3.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Blitze: gezackte Blitze mit Ästen zucken vom Himmel und flackern zweimal, der Himmel leuchtet kurz auf; in Abständen und bei Drops, manchmal mit Nachschlag' },
    { type: 'neu', text: 'Laserstrahlen: zwei Fächer von unten schwenken mit jedem Schlag weiter und leuchten auf der Kick auf (Farbe im Drehbuch, Standard grün)' },
    { type: 'besser', text: 'Atmosphäre: Songteile wählst du jetzt per Klick statt einzutippen; «ganzer Song» wählt alle' },
    { type: 'fix', text: '«Break» galt bei der Atmosphäre auch für «Breakdown»; jetzt nur noch genau der gewählte Teil' }
  ] },
  { version: '0.3.2.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Neue Atmosphäre: Regen, Schnee, Blätter, Krähen, Fledermäuse und Schatten. Krähen und Fledermäuse fliegen in Schwärmen mit Flügelschlag über das Bild, auch bei Drops; Blätter taumeln, Schatten huschen gross und weich vorbei' },
    { type: 'neu', text: 'Dritte Lage «vor dem Text, hinter Bäumen und Figur»: zum Beispiel fliegt eine Krähe vor der Schrift durch, aber hinter den Ästen aus der Tiefenkarte' },
    { type: 'fix', text: 'Glut und Asche hatten leicht verfälschte Farben (Schwarz wurde dunkelgrau)' }
  ] },
  { version: '0.3.1.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Atmosphäre im Video: Nebel zieht in Schwaden durchs Bild (in der Ferne und am Boden dichter), Glut und Funken steigen auf und schiessen bei Drops hoch, Asche rieselt' },
    { type: 'neu', text: 'Im Drehbuch unter «Atmosphäre» pro Ebene: ein oder aus, Stärke, hinter oder vor dem Text, und in welchen Songteilen (leer = ganzer Song). Ein- und Ausblenden geschieht weich' },
    { type: 'besser', text: 'Claude kann die Atmosphäre im Chat einstellen' }
  ] },
  { version: '0.3.0.0', date: '2026-11-29', items: [
    { type: 'besser', text: 'Lyricster ist bunt wie StageMate: Jeder Bereich der Projektansicht hat seine Farbe (Ordner grau, Audio türkis, Text und Timing blau, Effekte violett, Video und Textspur pink, Bilder gold, Videos grün), die Kacheln sind darin getönt und leuchten leicht' },
    { type: 'besser', text: 'Der Schriftzug LYRICSTER verläuft bunt von Gold über Pink und Violett zu Blau und Türkis, oben und auf dem Startbildschirm' },
    { type: 'besser', text: 'Oben links steht nur noch der Schriftzug, ohne «LC»' },
    { type: 'besser', text: 'Projektkarten in wechselnden Farben, Claude-Leiste violett, Kopfleiste mit goldenem Verlauf' }
  ] },
  { version: '0.2.10.1', date: '2026-11-29', items: [
    { type: 'fix', text: '«ohni dini Seel» erschien kleiner und blasser als alle anderen Zeilen. Das war eine fest eingebaute Sonderregel aus der ersten Textspur; jetzt sind alle Zeilen im Clean-Teil gleich gross' }
  ] },
  { version: '0.2.10.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Das fertige Video direkt aus Lyricster: Ist unter Bilder ein Hintergrund gewählt, legt Lyricster den Text direkt auf das Bild, mit echter Transparenz statt Chroma Key. Der Glow läuft weich ins Bild aus' },
    { type: 'neu', text: 'Text hinter dem Vordergrund: Mit einer Tiefenkarte liegen nahe Teile des Bildes (Strasse, Bäume, Figur) vor dem Text. Im Drehbuch stellst du «Tiefe von» und «Tiefe bis» ein, wie Schwellwert Video 1 und 2 in Magix (Standard 60 und 76)' },
    { type: 'neu', text: 'Rendern: «Video 4K60» macht das fertige Video mit Ton in 4K60 und 1080p. Prüfbilder und Entwurf zeigen den Hintergrund auch. «Textspur für Magix» gibt es weiterhin als Notausgang' },
    { type: 'besser', text: 'Claude kennt Hintergrund, Tiefenkarte und das Drehbuch-Feld «tiefe»' }
  ] },
  { version: '0.2.9.2', date: '2026-11-29', items: [
    { type: 'fix', text: 'Claude in der App: Claude durfte seine Lyricster-Werkzeuge (Status, Prüfbilder, Render) nicht nachladen und kam deshalb nicht an sie heran' },
    { type: 'besser', text: 'Claude weiss jetzt, dass Lyricster bisher nur die Textspur auf Schwarz rendert und der Hintergrund erst mit Phase E dazukommt' }
  ] },
  { version: '0.2.9.1', date: '2026-11-29', items: [
    { type: 'neu', text: 'Lautstärkeregler oben in der Kopfleiste: gilt für Videos und Entwürfe in der App und für Song und Klicks im TapTool, bleibt gespeichert. Doppelklick setzt auf 100 %' },
    { type: 'besser', text: 'Die Kopfleiste bricht in schmalen Fenstern in zwei Zeilen um, statt Knöpfe abzuschneiden' }
  ] },
  { version: '0.2.9.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Claude in der App: Knopf «Claude» in der Projektansicht öffnet rechts ein Gespräch pro Song. Sag in Worten, was im Video anders werden soll; Claude stellt das Effekt-Drehbuch ein, macht Prüfbilder und schaut sie an' },
    { type: 'neu', text: 'Läuft über dein installiertes Claude Code mit deinem Abo. Ist es noch nicht angemeldet, öffnet «Bei Claude anmelden» die Anmeldung' },
    { type: 'neu', text: 'Claude liest nur in den Ordnern des Songs und ändert nur das Drehbuch und die Zeilendatei (vorher Sicherung in Sicherung/). Das Timing, andere Dateien, Befehle und Internet sind gesperrt' },
    { type: 'neu', text: 'Einen ganzen Render fragt Claude nur an; du gibst ihn im Gespräch frei oder lehnst ab' },
    { type: 'besser', text: 'Datenschutzerklärung um «Claude in der App» ergänzt' }
  ] },
  { version: '0.2.8.0', date: '2026-11-29', items: [
    { type: 'besser', text: 'Sind zwei Zeilen zu sehen (Hook oben, Doppelzeile), steht die aktuelle Zeile jetzt in der Mitte; was vorher kam, rückt nach oben (Wunsch Housi)' },
    { type: 'neu', text: 'Bass und Gitarre: Chugs geben einen seitlichen Ruck, die Gitarre lässt den Text in harten Teilen leicht vibrieren' },
    { type: 'neu', text: 'Screams Wort für Wort: Laute Zeilen (oder die im Drehbuch genannten Songteile) zeigen jedes Wort mit seinem Einsatz aus der Gesangsspur' },
    { type: 'neu', text: 'Drehbuch: «Wort für Wort (Screams)» und «Aktuelle Zeile in der Mitte»' }
  ] },
  { version: '0.2.7.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Effekte aus den Stems: Der Text pumpt auf jeden echten Kick aus der Drum-Spur, ruckt auf Snares, Becken blitzen am Bildrand, Drops aus der Effekt-Spur geben eine Druckwelle, und der Glow atmet mit dem Gesang' },
    { type: 'neu', text: 'Benutzt werden automatisch die Audiodateien mit den Rollen Drums, Snare, Effekt und Gesang; im Drehbuch lässt sich das ein- und ausschalten' },
    { type: 'besser', text: 'Instrumentalteile bleiben leer: Drops blitzen nur, wenn Text zu sehen ist' }
  ] },
  { version: '0.2.6.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Tempowechsel: Gibt es eine Spur mit der Rolle Click, nimmt Lyricster jeden Klick als Schlag. Die Effekte sitzen so auch nach Tempowechseln auf dem Takt (Scheissegal: 160 → 100 → 160 bpm); die Tempokurve steht in der Projektansicht' },
    { type: 'neu', text: 'Effekt-Drehbuch pro Song (<Song>_Effekte.json): Titel im Intro, Hook, rote Wörter, Silbenzeilen im Schluss, Logo und die Art jedes Songteils, einstellbar unter «Effekte»' },
    { type: 'intern', text: 'Renderer aufgeteilt in Engine und Drehbuch (Phase C2); Scheissegal mit eigenem Drehbuch rendert weiterhin identisch wie B22' }
  ] },
  { version: '0.2.5.5', date: '2026-11-29', items: [
    { type: 'besser', text: 'Neues Icon «LC» und neuer Schriftzug «LYRICSTER» von Housi: Kopfzeile (Icon in Gold), Startbildschirm, TapTool und App-Symbol' }
  ] },
  { version: '0.2.5.4', date: '2026-11-29', items: [
    { type: 'besser', text: 'Neues Markenzeichen von Housi in der Kopfzeile (in Build 47 aufgeteilt in Icon und Schriftzug)' }
  ] },
  { version: '0.2.5.3', date: '2026-11-29', items: [
    { type: 'fix', text: 'Rendern mit einem MP3-Master (oder FLAC, 24-bit-WAV) brach mit «WAV muss 16 bit PCM sein» ab; der Renderer liest jetzt jedes Audioformat' },
    { type: 'besser', text: 'Bei einem Renderfehler zeigt Lyricster die eigentliche Meldung statt der letzten technischen Zeile' }
  ] },
  { version: '0.2.5.2', date: '2026-11-29', items: [
    { type: 'besser', text: 'Testen mit halbem Timing: Prüfbilder, Entwurf und Final gehen schon ab der ersten getippten Zeile; gerendert werden nur die getippten Zeilen' }
  ] },
  { version: '0.2.5.1', date: '2026-11-29', items: [
    { type: 'fix', text: 'Die Zeilendatei darf jetzt beliebig heissen (z. B. «Housi - Scheissegal.txt»): Lyricster erkennt jede TXT mit @audio oder Songteilen im Hauptordner; bei mehreren wählst du eine aus' },
    { type: 'fix', text: 'Das TapTool spielt in der App immer den Master, auch wenn im Text noch ein alter Audio-Name steht' }
  ] },
  { version: '0.2.5.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Ein Song aus mehreren Ordnern: Hauptordner (Lyricster speichert hier) und beliebig viele weitere Ordner zum Lesen, z. B. Tracks und Artwork an anderen Orten' },
    { type: 'neu', text: 'Songname frei wählbar (Klick auf den Namen); bei Ordnern wie «Lyric Video» schlägt Lyricster den übergeordneten Ordner vor' },
    { type: 'neu', text: 'Rollen für alle Audiodateien (Master, Click, Drums, Snare, Bass, Gitarre, Gesang, Effekt, nicht verwenden), erraten aus dem Namen und änderbar; der Master ist das Haupt-Audio' },
    { type: 'besser', text: 'Haupt-Audio wird besser erraten: WAV mit dem Songnamen statt Stems, Cuts oder Click' },
    { type: 'besser', text: 'TapTool und Renderer finden das Haupt-Audio auch in einem weiteren Ordner' }
  ] },
  { version: '0.2.4.2', date: '2026-11-29', items: [
    { type: 'neu', text: 'Nach einem Update zeigt Lyricster beim ersten Start, was neu ist' },
    { type: 'besser', text: 'Akzentfarbe von Lyricster ist Gold (Name in der Kopfzeile, Hervorhebungen, Rahmen beim Überfahren)' }
  ] },
  { version: '0.2.4.1', date: '2026-11-29', items: [
    { type: 'besser', text: 'Nach Regelwerk: grosse Überschriften, glänzende Projektkarten, Klick-Rückmeldung auch auf Prüfbildern und Changelog-Zeilen' },
    { type: 'intern', text: 'Regelwerk (Rev. 52) geprüft: Kopfzeilen in allen Dateien, RoadMap mit erledigten Phasen' }
  ] },
  { version: '0.2.4.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'TapTool in der App: «TapTool öffnen» in der Projektansicht, mit allen Funktionen und den gleichen Sicherungen; neue Songs mit «Text anlegen und TapTool öffnen»' },
    { type: 'neu', text: 'Textspur rendern in der App: Prüfbilder zu frei gewählten Zeiten, ganze Textspur 4K60 und Vorschau 1080p mit Ton, Fortschritt mit Restzeit, Abbrechen, Warteschlange' },
    { type: 'neu', text: 'Renderformate: «Entwurf 720p» (30 Bilder pro Sekunde, mit Ton, schnell zum Anschauen) und «Final 4K60» (Textspur auf Schwarz und Vorschau 1080p)' },
    { type: 'neu', text: 'Nach dem Render prüft Lyricster Bildanzahl, Länge und das Schwarz (Y=16)' },
    { type: 'neu', text: 'Fertige Videos direkt in der App abspielen oder im Standardplayer öffnen' },
    { type: 'besser', text: 'TapTool und Renderer arbeiten mit jedem Songordner, auch wenn das Audio in einem Unterordner liegt' },
    { type: 'intern', text: 'Dateinamen der Renders mit der Build-Nummer der App; bestehende Dateien werden nie überschrieben (-2, -3 …)' }
  ] },
  { version: '0.2.3.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Projekte sind jetzt frei gewählte Songordner, egal wo sie liegen (zum Beispiel dein Musikprojekt): «Ordner hinzufügen …» oder Ordner in die Liste ziehen' },
    { type: 'neu', text: 'Lyricster liest auch Unterordner (bis 3 Ebenen) und findet Audio, Bilder, Videos und Textdateien; bei vielen Audiodateien Auswahl per Liste' },
    { type: 'neu', text: '«Aus Liste entfernen» (Ordner und Dateien bleiben), «Neu verknüpfen» für verschobene Ordner, «Aktualisieren» nach Änderungen im Explorer' },
    { type: 'besser', text: 'Die bisherigen Songs (Scheissegal, Lääri Ouge) werden beim ersten Start in die Liste übernommen und bleiben, wo sie sind' },
    { type: 'intern', text: 'Einstellung «Projektordner» entfernt; gespeichert wird die Liste der Songordner' }
  ] },
  { version: '0.2.2.2', date: '2026-11-29', items: [
    { type: 'besser', text: 'Rechtstexte ergänzt: Projektordner und Projektdatei in der Datenschutzerklärung, Hinweis auf Claude (KI) in den Nutzungsbedingungen' }
  ] },
  { version: '0.2.2.1', date: '2026-11-29', items: [
    { type: 'besser', text: 'Neue Nutzungsbedingungen und Datenschutzerklärung von Housi (Fassung 29. November 2026), mit Abschnitten und Aufzählungen' }
  ] },
  { version: '0.2.2.0', date: '2026-11-29', items: [
    { type: 'neu', text: 'Projekte: ein Projekt pro Song mit Stand auf einen Blick (Text, Timing, Audio mit Länge und Tempo, Hintergrund, Textspur)' },
    { type: 'neu', text: 'Neues Projekt anlegen; bestehende Songordner (Scheissegal, Lääri Ouge) erscheinen von selbst' },
    { type: 'neu', text: 'Import von Audio (WAV, MP3, FLAC), Bildern (PNG, JPG, WEBP) und Videos (MP4, MOV, MKV, WEBM) per Ziehen ins Fenster oder Knopf; Lyricster kopiert, überschreibt nie' },
    { type: 'neu', text: 'Audio wird gemessen: Länge, Tempo mit Auswahl (halbes Tempo erkannt), erster Schlag' },
    { type: 'neu', text: 'Bilder mit Vorschau; Hintergrund und Tiefenkarte per Knopf festlegen (Bilder mit «Depth» im Namen werden Tiefenkarte)' },
    { type: 'neu', text: 'Einstellungen: Projektordner wählen (Standard: der bisherige Ordner Songs)' },
    { type: 'intern', text: 'Lyricster schreibt nur <Song>_Projekt.json; Text, Timing, Audio und Renders werden nur gelesen' }
  ] },
  { version: '0.2.1.4', date: '2026-11-28', items: [
    { type: 'neu', text: 'Einstellungen mit HUD-Grösse in Prozent (75 bis 200 %) und Hell/Dunkel' },
    { type: 'besser', text: 'Das Programmfenster bleibt, wie du es ziehst oder maximierst; Vollbild bleibt Vollbild. Das Mausrad ändert die Grösse nicht mehr' }
  ] },
  { version: '0.2.1.3', date: '2026-11-28', items: [
    { type: 'intern', text: 'Testversion für die Update-Funktion (Suchen, Herunterladen, Prüfsumme, Installieren über GitHub)' }
  ] },
  { version: '0.2.1.2', date: '2026-11-28', items: [
    { type: 'besser', text: 'Fenster und Grösse nach Regelwerk: Standard 1180 × 680, Mausrad über dem Fenster vergrössert oder verkleinert in Schritten von 10 %, Ecke frei ziehbar, die Oberfläche wächst mit; Grösse und Lage bleiben gespeichert' },
    { type: 'besser', text: 'Tipps mit Kategorien (Allgemein, Bedienung, Update, Changelog) und dem Hinweis, dass Lyricster mit Claude (KI) erstellt wurde' },
    { type: 'besser', text: 'Startbildschirm in der Reihenfolge des Regelwerks: Produktname, Version, «Made by Housi», «Coded with Claude»' },
    { type: 'intern', text: 'Kopfzeilen aller Dateien mit Datum JJJJ-MM-TT; Bau-Skript heisst jetzt bauen.bat' }
  ] },
  { version: '0.2.1.1', date: '2026-11-28', items: [
    { type: 'intern', text: 'Testversion für die Update-Funktion (Suchen, Herunterladen, Prüfsumme, Installieren über GitHub)' }
  ] },
  { version: '0.2.1.0', date: '2026-11-28', items: [
    { type: 'neu', text: 'Lyricster als eigene Windows-App mit Installationsfenster (Installer mit Fortschritt, Verknüpfung auf dem Desktop und im Startmenü, Deinstallation)' },
    { type: 'neu', text: 'Startbildschirm mit Schriftzug, Version, Phase und «Made by Housi · Coded with Claude»' },
    { type: 'neu', text: 'Hell- und Dunkelmodus (oder wie Windows), Schrift Inter, glänzende Knöpfe mit gemeinsamem Lichtstreifen' },
    { type: 'neu', text: 'Zoom mit Strg + Mausrad, Strg + Plus, Strg + Minus; Strg + 0 setzt zurück' },
    { type: 'neu', text: 'Update über GitHub (housi666/Lyricster): nur auf Knopfdruck oder einmal beim Start, Download mit Ladebalken, Prüfsumme SHA-256, Installieren erst nach der Prüfung' },
    { type: 'neu', text: 'Changelog, Tipps, Support (Instagram und TikTok), Nutzungsbedingungen und Datenschutz' },
    { type: 'neu', text: 'ffmpeg ist in der App enthalten, nichts muss zusätzlich installiert werden' },
    { type: 'intern', text: 'Gerüst für die Desktop-App nach Konzept.md (Phase A, Electron, NSIS-Installer), Bauen per Doppelklick auf «bauen.bat»' }
  ] },
  { version: '0.2.0.0', date: '2026-11-28', items: [
    { type: 'neu', text: 'TapTool fürs Timing: Tippen, Marker, Vorschau, Latenz, Zoom, Ziehen, Einrasten, Text bearbeiten, Stände speichern und laden, «Bearbeiten aus»' },
    { type: 'neu', text: 'Renderer für die Textspur in 4K60 mit Logo-Intro, Doppelzeilen, Pulsieren auf die Kick, Glitch und Blitzen' },
    { type: 'neu', text: 'Songs Scheissegal (fertig getippt, zweimal gerendert) und Lääri Ouge (Text da)' },
    { type: 'intern', text: 'Produktname Lyricster mit Schriftzug und Icon von Housi; Konzept für die Desktop-App' }
  ] },
  { version: '0.1.0.0', date: '2026-11-28', items: [
    { type: 'intern', text: 'Projektordner, Formattests für Magix (Chroma Key auf Schwarz), ffmpeg installiert, Referenzvideos ausgewertet' }
  ] }
];
