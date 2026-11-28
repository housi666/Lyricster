Lyricster · v0.2.3.0 · Build 38 · 2026-11-29 · Konzept Desktop-App

Status: Entwurf zur Besprechung (RoadMap F8). Gebaut wird erst nach Housis OK.
Entschieden am 28.11.2026 [Housi]: Claude über das Abo (F8.1), Ziel ist ein Lyricvideo komplett ohne Magix (F8.2), Claude kommt vor dem fertigen Video (F8.3), das Repo housi666/Lyricster ist öffentlich und der Ordner wird zum Git-Repo (F8.4). Claude wählt in der App Effekte nur aus und stellt sie ein, neue Effektarten kommen per Update (F8.7).
Legende: [Housi] = von ihm gesagt oder entschieden · [Vorlage] = aus ScreenSaver oder Kreuzung gelesen · [Doku] = in der offiziellen Claude-Doku nachgelesen (28.11.2026) · [Vorschlag] = neu, zur Entscheidung · [Offen] = ungeklärt, siehe F-Liste in Abschnitt 9

## 1. Ziel

- [Housi] Lyricster wird eine eigene Windows-App mit Installer. Ein Song ist ein Projekt. Audio, Bilder und Videos werden importiert, das TapTool und der Renderer sind eingebaut, und Claude arbeitet als Assistent direkt in der App mit, so wie jetzt in Claude Code.
- [Vorschlag] Am Ende steht ein Werkzeug, das aus Song, Text und Hintergrund das fertige Lyricvideo macht, ohne Batch-Dateien, Kommandozeile oder Chroma Key.
- [Vorschlag] Grundsatz bleibt wie im Regelwerk-Vorschlag Lyricvideos: Housi liefert Song, Text und Hintergrund und tippt das Timing. Claude macht die Effekte und hat dabei freie Hand. Vor jedem ganzen Render wird gefragt.
- [Housi] Die App ist für Housi selbst gedacht, Claude läuft über sein Abo (F8.1). Soll sie je weitergegeben werden, braucht es Variante 2 (Abschnitt 5).

## 2. Funktionen

### 2.1 Start und Rahmen (nach Regelwerk)
- [Vorlage] Startbildschirm mit Schriftzug.svg und Icon.svg, Produktname, Version, Build, Phasen-Abzeichen, «Made by Housi · Coded with Claude». Dazu die zuletzt geöffneten Projekte und ein Knopf «Neues Projekt».
- [Vorlage] Schrift Inter, Hell- und Dunkelmodus, Neutralfarben #6b6e7b, #e4e4ea, #fafafb. Die Knöpfe sind wie bei Kreuzung v0.3.15.1 (`css/style.css` und `js/shine.js`): Fläche in der Funktionsfarbe, Text schwarz, Glanz, ein gemeinsamer Lichtstreifen und die Klick-Animation. Schaltknöpfe sind gedämpft oder voll mit weissem Ring. Das TapTool hat das schon (`Tools/shine.js`, `Tools/fonts`).
- [Vorlage] Wie bei ScreenSaver: Changelog-Menü, Support-Knopf (Instagram/TikTok housi_666), Rechtstexte und Update-Funktion (Abschnitt 4.3).

### 2.2 Projekte pro Song
- [Vorschlag] Jedes Projekt ist ein Ordner wie heute (`Songs/<Song>/`), damit Claude Code ausserhalb der App weiter damit arbeiten kann. Neu kommt eine Datei `<Song>_Projekt.json` dazu. Sie hält fest, welche Audiodatei, welcher Hintergrund, welche Tiefenkarte, welche Exporte und welche Einstellungen zum Song gehören.
- [Vorschlag] Die Projektliste zeigt pro Song den Stand: Text da, Timing x/y Zeilen, letzte Textspur, letztes fertiges Video. Scheissegal und Lääri Ouge werden beim ersten Start übernommen. Dabei werden keine Dateien verschoben, nur die Projektdatei kommt dazu.
- [Vorschlag] Unterordner wie bisher: Render/, Sicherung/, Gespeichert/. Neu dazu Medien/ für importierte Bilder und Videos.
- [Housi] Jeder Song ist ein frei gewählter Ordner, egal wo, zum Beispiel direkt im Musikprojekt (F8.5/F10, 2026-11-29). Lyricster merkt sich nur die Liste der Ordner, liest auch Unterordner und speichert Renders und Videos im Unterordner Render des Songordners. Grund: Housi komponiert alles selbst und will alle Dateien eines Songs zusammenhalten.

### 2.3 Import
- [Vorschlag] Audio (WAV, MP3, FLAC), Bilder (PNG, JPG) und Videos (MP4, MOV) per Ziehen ins Fenster oder über einen Knopf. Die Dateien werden in den Songordner kopiert und die Originale bleiben unberührt.
- [Vorschlag] Beim Audio-Import werden gleich Länge, Tempo und Beats gemessen, wie es der Renderer heute schon aus der WAV macht. Die Werte landen in der Projektdatei und in `@bpm`.
- [Vorschlag] Bilder werden auf 16:9 4K geprüft. Ist ein Bild kleiner oder hat es ein anderes Format, zeigt die App den Ausschnitt an. Eine Tiefenkarte (wie bei Scheissegal) wird dem Bild zugeordnet.
- [Vorschlag] Liegt der Text als PDF, Word oder TXT vor, macht Claude daraus die Zeilendatei `<Song>.txt`, wie bei Lääri Ouge.

### 2.4 TapTool (eingebaut)
- [Vorschlag] `Tools/tap.html` wird eine Ansicht der App, mit allen heutigen Funktionen: Tippen, Marker, Vorschau, Latenz, Zoom, Ziehen, Einrasten, Text bearbeiten, Speichern und Laden von Ständen, «Bearbeiten aus».
- [Vorschlag] Die Sicherungsregeln von `Tools/server.js` bleiben genau gleich: vor jedem Schreiben sichern, nie überschreiben, was ausserhalb geändert wurde.

### 2.5 Renderer (eingebaut)
- [Vorschlag] Knopf «Prüfbilder» (heute `--frames`) und Knopf «Textspur rendern» mit Fortschritt (Bild x von y, Restzeit), Abbrechen und einer Warteschlange.
- [Vorschlag] Eingebauter Player für die Vorschau mit Ton und Sprung zur Zeile.
- [Vorschlag] Dateinamen mit Build-Nummer und nie überschreiben, wie im Regelwerk-Vorschlag. Nach dem Render prüft die App automatisch Bildanzahl, Länge und ob das Schwarz sauber ist (Y=16).
- [Vorschlag] Die Effekte für Scheissegal stecken heute direkt in `Tools/render.js`. Für die App wird der Renderer zweigeteilt: eine allgemeine Engine mit allen Effektarten und pro Song ein Effekt-Drehbuch (`<Song>_Effekte.json`). Darin steht pro Zeile oder Songteil, welcher Auftritt, welche Akzentwörter und welche Intensität gelten. Claude schreibt das Drehbuch, die Engine zeichnet. [Housi, F8.7, 28.11.2026] Claude in der App wählt nur aus den eingebauten Effekten aus und stellt sie ein. Ganz neue Effektarten baut Claude in Claude Code in die Engine ein, sie kommen mit dem nächsten App-Update.

### 2.6 Claude als Assistent in der App
- [Housi] Claude arbeitet in der App mit, so wie jetzt in Claude Code.
- [Vorschlag] Eine Seitenleiste rechts mit Chat. Claude sieht das offene Projekt (Text, Timing, Drehbuch, Medien, Prüfbilder) und kann Prüfbilder rendern und zeigen. Beispiel: «Zeile 12 härter, Mässer rot» → Claude ändert das Drehbuch, rendert zwei Prüfbilder und zeigt sie im Chat.
- [Vorschlag] Die Varianten stehen in Abschnitt 5, die Rechte in Abschnitt 6.

### 2.7 Fertiges Video zusammensetzen
Das ist der grosse Gewinn und steht deshalb in Abschnitt 3.

## 3. Grosser Gewinn: Das fertige Video direkt aus Lyricster

- [Vorschlag] Liegen Hintergrundbild oder -video in der App, kann Lyricster das ganze Video selbst zusammensetzen: Hintergrund, Text und Ton in einem Durchgang, als fertige MP4 für YouTube.
- [Vorschlag] Das bringt echte Transparenz statt Chroma Key. libass zeichnet den Text mit Alphakanal direkt auf den Hintergrund statt auf Schwarz. Was der Chroma Key in Magix heute wegschneidet, bleibt dann erhalten:
  - Der Glow läuft weich bis ins Bild aus, auch die dunklen Teile. F1 in der RoadMap fällt damit weg.
  - Halbtransparente Zeilen (die kleine Hook oben) und das Ausblenden sehen so aus wie gerendert.
  - Blitze dürfen wieder Flächen sein. Die Regel «nie volle weisse Fläche» gibt es nur wegen des Keys.
  - Es braucht keine Regler mehr und keine Black Box mit Schwellwert 90 und Überblendbereich 80.
- [Vorschlag] Text hinter der Figur über die Tiefenkarte (RoadMap F6): Aus der Tiefenkarte wird mit einem Schwellwert eine Maske für den Vordergrund (Figur). Daraus entstehen drei Ebenen: Hintergrund, darüber der Text, darüber noch einmal die Figur, ausgeschnitten mit der Maske. Pro Zeile oder Songteil steht im Drehbuch «hinter Figur». Die Position stimmt immer, weil Bild und Text in derselben Datei entstehen. Die Frage aus F6, ob Claude das Bild für Magix mitliefern soll, wird damit hinfällig.
- [Vorschlag] Bei Standbildern bewegt sich nur der Text. Wenn Housi will, kommen ein langsamer Zoom und ein Parallax-Effekt dazu: Mit der Tiefenkarte wandert der Vordergrund leicht gegen den Hintergrund. Das ist optional pro Song.
- [Vorschlag] Bei Videos als Hintergrund funktioniert das Zusammensetzen genau gleich. Für Text hinter der Figur in einem Video bräuchte jedes Bild eine eigene Tiefenkarte. Das geht nur mit einem KI-Modell auf dem Rechner (grosser Download, langsam auf dem i3-10105F). Siehe F8.9.
- [Vorschlag] Die Textspur auf Schwarz bleibt als Export erhalten. Wer weiter in Magix schneiden will, kann das.
- [Housi] Ideal ist komplett ohne Magix (F8.2, 28.11.2026). Lyricster liefert das fertige Video. Die Textspur auf Schwarz bleibt nur als Notausgang, falls ein Song doch einmal in Magix muss. Braucht ein Song Schnitte zwischen mehreren Clips oder Bandaufnahmen, wird das in Lyricster eingebaut, statt auf Magix auszuweichen.

## 4. Technik

### 4.1 Grundlage: Electron
- [Vorschlag] Electron, weil alles schon in Node und HTML läuft: TapTool (HTML/JS), Server, Renderer und svg2ass (Node). Electron bringt Node mit, auf dem Rechner muss nichts installiert werden.
- [Vorschlag] Die Oberfläche ist in reinem HTML, CSS und JavaScript ohne Framework gebaut, wie Kreuzung und das TapTool.
- [Vorschlag] Aufteilung:
  - Hauptprozess: Projekte, Dateien, Sicherungen, ffmpeg, Claude-Anschluss, Update
  - Rendern in einem eigenen Hintergrundprozess, damit die Oberfläche flüssig bleibt (ein ganzer Song braucht auf dem i3-10105F rund 12 bis 25 Minuten)
  - Fenster mit contextIsolation, ohne nodeIntegration; die Oberfläche spricht nur über eine schmale Schnittstelle (preload/IPC) mit dem Hauptprozess
- [Vorschlag] TapTool-Umzug in zwei Schritten: Zuerst läuft `server.js` unverändert im Hauptprozess, nur auf 127.0.0.1. So bleibt `tap.html` fast unverändert und es geht nichts kaputt. Später werden die `/api/...`-Aufrufe durch IPC ersetzt.
- [Vorschlag] Live-Vorschau in der App: Dieselbe ASS-Datei kann im Fenster mit libass als WebAssembly (z. B. JASSUB) abgespielt werden, ohne zu rendern. [Offen: in Phase C prüfen, ob das in 4K mit den vielen Ereignissen flüssig läuft, sonst Vorschau in kleiner Auflösung]
- [Vorschlag] Einstellungen unter %APPDATA%\Lyricster. Sie bleiben bei Updates und Deinstallation erhalten.

### 4.2 Installer
- [Vorschlag] electron-builder mit NSIS, im «assisted»-Modus (oneClick aus). So gibt es ein richtiges Installationsfenster mit Fortschritt, deutscher Sprache, Desktop- und Startmenü-Verknüpfung und Deinstallation.
- [Vorlage] Wie bei ScreenSaver (`installer/ScreenSaver.iss`): Eine feste App-ID wird nie geändert, damit eine neue Version die alte ersetzt. Herausgeber Housi Guntern (@housi_666). Dateiname `Lyricster-Setup-v<Version>-Build<N>.exe`, gleiches Schema wie `ScreenSaver-Setup-v0.5.7-Build18.exe`. Laufende Lyricster-Fenster werden vor dem Kopieren geschlossen. Jede Version wird in Versionen\ archiviert.
- [Vorschlag] Installation pro Benutzer ohne Adminrechte. ScreenSaver braucht Admin nur, weil Bildschirmschoner in System32 liegen müssen; Lyricster braucht das nicht.
- [Vorschlag] Mitgeliefert werden ffmpeg (Gyan-Build wie heute, mit libass), die Schriften Inter und Antonio Bold sowie Housis Logo. Die App sucht ffmpeg nicht mehr im WinGet-Ordner. Der Installer wird grob geschätzt 150 bis 200 MB gross (Electron rund 100 MB, ffmpeg rund 100 MB, gepackt).
- [Vorschlag] Gebaut wird mit `bauen.bat` per Doppelklick wie bei ScreenSaver und Kreuzung: mit Log-Datei und klarer Fehlermeldung «Meldungen an Claude schicken», Version und Build automatisch aus einer Datei.
- [Offen] Ohne Code-Signatur zeigt Windows SmartScreen beim ersten Start eine Warnung («Weitere Informationen → Trotzdem ausführen»). Für eine App nur für Housi reicht das. Bei ScreenSaver hat Defender einmal angeschlagen, das muss beim ersten Installer-Test geprüft werden.

### 4.3 Update nach Regelwerk
- [Vorlage] Wie ScreenSaver (`Source/Update.h`, end-to-end getestet am 27.11.2026): Konto housi666, ein Repo je Produkt, also `housi666/Lyricster`. Die App holt das neueste GitHub-Release und nimmt daraus die Setup-Datei.
- [Vorlage] Regeln:
  - Prüfen nur auf Knopfdruck oder einmal beim Öffnen, Standard aus
  - Nie automatisch herunterladen
  - Download mit Ladebalken und MB-Anzeige
  - Prüfsumme gegen die von GitHub gemeldete vergleichen
  - «Installieren» ist von Anfang an sichtbar, aber gesperrt, bis die Prüfung bestanden ist
- [Vorschlag] Umsetzung mit electron-updater (gehört zu electron-builder, Anbieter GitHub) mit `autoDownload` aus und `autoInstallOnAppQuit` aus. electron-updater prüft die Prüfsumme (SHA-512 aus `latest.yml`) selbst. Ablauf und Anzeige werden genau nach den Regeln oben gebaut. Kommt electron-updater den Regeln in die Quere, wird der Ablauf von ScreenSaver nachgebaut (GitHub-API, `digest` SHA-256, Setup starten).
- [Vorschlag] Während eines Renders gibt es kein Update. «Installieren» wartet, bis die Warteschlange leer ist.
- [Housi] Das Repo housi666/Lyricster ist öffentlich wie bei ScreenSaver, Updates laufen also ohne Schlüssel in der App (F8.4, 28.11.2026).
- [Housi] Der Ordner wird zum Git-Repo (F8.4). Das passiert zu Beginn von Phase A. Grosse Dateien wie Songs, Renders, das Magix-Handbuch und die Referenzvideos kommen nicht ins Repo (.gitignore). Den ersten Upload auf GitHub zeigt Claude vorher.

### 4.4 Entwicklung
- [Vorschlag] Entwickelt wird weiter mit Claude Code in diesem Ordner, so wie bisher. Claude in der App arbeitet an den Songs, nicht am Code der App (Abschnitt 6). Neue Effektarten kommen über ein App-Update.

## 5. Claude in der App: Varianten

[Housi] Entschieden am 28.11.2026: Variante 1, also das installierte Claude Code mit Housis Abo (F8.1). Variante 2 wird nicht gebaut. Der Claude-Anschluss bekommt trotzdem eine saubere Schnittstelle, damit Variante 2 nachrüstbar bleibt, falls sich die Regeln von Anthropic ändern oder die App einmal weitergegeben wird.

Was die Doku sagt [Doku, gelesen am 28.11.2026 auf code.claude.com: agent-sdk/overview, agent-sdk/quickstart, agent-sdk/permissions, headless, legal-and-compliance]:
- Anthropic erlaubt Drittentwicklern ohne vorherige Genehmigung nicht, in ihren Produkten den claude.ai-Login anzubieten. Das gilt ausdrücklich auch für Agenten, die mit dem Agent SDK gebaut sind. Verlangt wird stattdessen API-Schlüssel-Authentifizierung.
- Die Anmeldung mit dem Abo (OAuth) ist für Abo-Kunden gedacht und für die gewöhnliche Nutzung von Claude Code und anderen Anthropic-Apps bestimmt. Entwickler dürfen claude.ai-Zugangsdaten oder Sitzungs-Tokens weder sammeln noch speichern noch weiterreichen.
- Ausdrücklich nicht verboten ist, dass sich ein Nutzer mit seinem eigenen Abo im unveränderten Claude Code anmeldet.
- Die Nutzungsgrenzen der Abos gehen von gewöhnlicher, individueller Nutzung von Claude Code und dem Agent SDK aus.
- Zu einer persönlichen App, die nur der Abo-Inhaber selbst nutzt, sagt die Doku nichts ausdrücklich, weder erlaubt noch verboten.
- `claude -p` (Claude Code ohne Fenster) nutzt die bestehende Abo-Anmeldung, ausser im Modus `--bare`. Ausgabe als `stream-json` für laufende Anzeige; Gespräche lassen sich mit `--resume <session_id>` fortsetzen; Werkzeuge und Rechte über `--allowedTools`, `--disallowedTools` und `--permission-mode` steuerbar.
- Agent SDK: Das Paket `@anthropic-ai/claude-agent-sdk` braucht Node 18.14 oder neuer und bringt Claude Code als Programm gleich mit. Angemeldet wird mit `ANTHROPIC_API_KEY` oder über einen Cloud-Anbieter (Bedrock, Vertex, Foundry). Rechte lassen sich über Hooks, Regeln, Modus, `allowedTools`/`disallowedTools` und die Rückfrage `canUseTool` steuern, Ordner über `cwd` und `additionalDirectories`.

### Variante 1: Installiertes Claude Code im Hintergrund (Housis Abo)
- So geht es: Die App startet Housis installiertes, unverändertes Claude Code mit `claude -p --output-format stream-json` im Songordner, zeigt die Antworten im Chat und setzt das Gespräch mit `--resume` fort. Die App liest, speichert und berührt keine Zugangsdaten, Claude Code meldet sich selbst an. Die App-eigenen Werkzeuge (Prüfbild rendern, Sicherung anlegen) bekommt Claude über einen kleinen lokalen MCP-Server der App (`--mcp-config`).
- Vorteile:
  - Keine zusätzlichen Kosten, es läuft über das bestehende Abo
  - Housi ist schon angemeldet
  - Gleiches Modell und gleiche Fähigkeiten wie jetzt
- Nachteile:
  - Claude Code muss installiert und angemeldet sein; die App prüft das beim Start und sagt sonst, was fehlt
  - Teilt die Nutzungsgrenzen mit der übrigen Arbeit in Claude Code
  - Ausgabeformat und Schalter der Kommandozeile können sich mit Claude-Code-Updates ändern; nach Updates kurz prüfen
- Erlaubt? Meine Einschätzung, nicht wörtlich in der Doku: Für eine App nur für Housi auf seinem eigenen Rechner ist das vertretbar. Er nutzt das unveränderte Claude Code mit seinem eigenen Abo, und die App fasst keine Zugangsdaten an. Sobald die App an andere geht, ist dieser Weg nicht mehr zulässig, dann nur noch Variante 2.

### Variante 2: Agent SDK mit eigenem API-Schlüssel
- So geht es: Die App bindet `@anthropic-ai/claude-agent-sdk` ein. Housi erstellt in der Claude Console einen API-Schlüssel (Konto mit Zahlungsmittel, das macht Housi selbst) und trägt ihn in der App ein. Der Schlüssel wird mit Windows-Verschlüsselung gespeichert (Electron safeStorage) und nie angezeigt.
- Vorteile:
  - Der offiziell vorgesehene Weg für eigene Apps, auch wenn die App einmal weitergegeben wird
  - Am feinsten steuerbar: eigene Werkzeuge direkt im Prozess, `canUseTool` für Rückfragen im Chat, Hooks für Sicherungen
  - Unabhängig vom Abo und von dessen Nutzungsgrenzen
  - Braucht kein separat installiertes Claude Code
- Nachteile:
  - Kosten pro Nutzung, abgerechnet nach Tokens, zusätzlich zum Abo. Wie viel, hängt vom Modell und von der Länge der Gespräche ab. Vor dem Entscheid die aktuellen Preise auf der Preisseite von Anthropic ansehen und in der Console ein Ausgabenlimit setzen.
  - Ein zweites Konto (Console) und ein Schlüssel, der geschützt werden muss

### Variante 3: Beides mit Umschalter [Vorschlag]
- Die App bekommt eine Schnittstelle «Claude-Anschluss» mit zwei Antrieben. Chat, Rechte und Werkzeuge sind bei beiden gleich.
- Start mit Variante 1 für Housi. Variante 2 lässt sich später ohne Umbau zuschalten, etwa wenn das Abo-Limit stört oder die App weitergegeben wird.
- Das Agent SDK wird nicht mit der Abo-Anmeldung betrieben, auch wenn es technisch ginge. Die Doku nennt das SDK beim Login-Verbot ausdrücklich.

## 6. Was Claude in der App darf

- [Vorschlag] Arbeitsordner ist nur der offene Songordner (`cwd`). Dateien ausserhalb liest und schreibt Claude nicht. Durchgesetzt wird das mit Sperrregeln für Pfade und einem PreToolUse-Hook, der jeden Dateizugriff ausserhalb des Songordners ablehnt. Laut Doku gilt ein Hook-Verbot in jedem Modus.
- Ohne Rückfrage:
  - Alles im Songordner lesen: Text, Timing, Drehbuch, Bilder, Prüfbilder, Projektdatei
  - Zeilendatei, Effekt-Drehbuch und Projektdatei ändern; die App sichert vorher automatisch nach Sicherung/
  - Prüfbilder rendern und im Chat zeigen
  - Text aus PDF, Word oder TXT in die Zeilendatei übernehmen
- Nur mit Freigabe durch Housi im Chat:
  - Ganzen Render starten. Claude sagt vorher, was sich ändert, wie im Regelwerk-Vorschlag
  - Timing ändern (`<Song>_Timing.json`): nur nach einer Sicherung, die die App selbst anlegt, bevor der Schreibzugriff erlaubt wird. Die Änderung erscheint als Vorher/Nachher und wird erst nach Housis OK geschrieben
  - Medien ersetzen oder neu zuschneiden
- Nie:
  - Dateien löschen. Höchstens in den Papierkorb, und nur mit Freigabe
  - Eine bestehende Textspur oder ein fertiges Video überschreiben (Dateinamen mit Build)
  - Den Code der App ändern, Programme installieren, freie Kommandozeile (Bash aus) oder Netzwerk (Websuche und Webabruf aus)
- [Vorschlag] Jede Änderung von Claude steht im Projektverlauf: was, wann, welche Sicherung. Strg+Z oder «Stand laden» holt sie zurück.

## 7. Oberfläche (Skizze)

- Links: Projekte und die Songteile des offenen Songs
- Mitte, Reiter:
  - Projekt: Medien, Tempo, Länge, Stand
  - Text
  - Timing: das TapTool
  - Effekte: Drehbuch mit Live-Vorschau und Prüfbildern
  - Video: Hintergrund, Tiefenkarte, «hinter Figur», Export
- Rechts: Claude als Chat, ausklappbar
- Unten: Render-Warteschlange mit Fortschritt und Restzeit
- Funktionsfarben wie im TapTool: Abspielen grün (Pause orange), Latenz blau, Vorschau cyan, Einrasten gelb, Alles neu rot. Neu: Rendern, Export und Claude bekommen eigene Farben, festgelegt in Phase A

## 8. Phasen

Jede Phase endet mit einem Installer, den Housi selbst installiert und prüft. Nach jeder Phase gibt Housi die nächste frei.

- Phase A · Gerüst mit Installer
  - Inhalt: Electron-Fenster, Startbildschirm nach Regelwerk, Hell/Dunkel, Inter, Knöpfe mit Glanz, Changelog-Menü, Support, Rechtstexte, NSIS-Installer mit Installationsfenster, ffmpeg dabei, Update über housi666/Lyricster, `bauen.bat`
  - Ergebnis: `Lyricster-Setup-…exe` installiert sich, die App startet vom Desktop, und ein Testupdate von Build N auf N+1 über GitHub klappt (wie bei ScreenSaver am 27.11.2026)
- Phase B · Projekte und Import
  - Inhalt: Projektliste, neues Projekt, Projektdatei, Import von Audio, Bildern und Videos, Tempo- und Beatmessung beim Import, Übernahme von Scheissegal und Lääri Ouge
  - Ergebnis: Beide Songs erscheinen mit richtigem Stand in der App, ein Bild für Lääri Ouge ist importiert, und an den bestehenden Dateien hat sich nichts geändert (vorher und nachher verglichen)
- Phase C · TapTool und Renderer in der App
  - Inhalt: TapTool als Reiter (alle Funktionen, gleiche Sicherungen), Renderer mit Fortschritt, Abbrechen, Warteschlange und Prüfbildern, Player, automatische Prüfung nach dem Render, Aufteilung in Engine und Drehbuch
  - Ergebnis: Lääri Ouge wird in der App getippt, und die Scheissegal-Textspur aus der App stimmt Bild für Bild mit `Scheissegal_Textspur_4K60_B22.mp4` überein (Prüfbilder verglichen)
- Phase D · Claude in der App (vor dem fertigen Video, F8.3)
  - Inhalt: Chat-Seitenleiste, Claude über das installierte Claude Code mit Housis Abo (F8.1), Rechte nach Abschnitt 6, automatische Sicherungen, Freigabe vor ganzem Render und vor Timing-Änderungen, Projektverlauf
  - Ergebnis: Housi passt die Effekte eines Songteils von Lääri Ouge nur im Chat an. Claude zeigt Prüfbilder und rendert nach dem OK. Ein Versuch, eine Datei ausserhalb des Songordners zu ändern, wird nachweislich abgelehnt
- Phase E · Fertiges Video zusammensetzen
  - Inhalt: Hintergrund plus Text plus Ton mit echter Transparenz, Text hinter der Figur über die Tiefenkarte, Export 4K60 und 1080p, die Textspur auf Schwarz nur noch als Notausgang. Claude hilft dabei schon aus der App heraus
  - Ergebnis: Scheissegal als fertiges Lyricvideo ganz aus Lyricster, ohne Magix (Alpha-Ziel aus der RoadMap)
- Phase F · Feinschliff bis 1.0.0
  - Inhalt: Exportformate nach F8.8 (z. B. 9:16 für Instagram und TikTok), Tipps, Tests mit einem dritten Song von null bis zum fertigen Video, Leistung beim Rendern, Rechtstexte final
  - Ergebnis: Release 1.0.0 als Installer auf GitHub. Ein neuer Song läuft komplett in der App durch, ohne Kommandozeile und ohne Magix

## 9. Offene Entscheidungen für Housi (F-Liste)

Erledigt (Housi, 28.11.2026):
F8.1 Claude-Anschluss: Abo, also das installierte Claude Code (Variante 1)
F8.2 Magix: Ideal ist komplett ohne Magix; die Textspur auf Schwarz bleibt nur als Notausgang
F8.3 Reihenfolge: Claude zuerst (Phase D), danach das fertige Video (Phase E)
F8.4 GitHub: Repo housi666/Lyricster öffentlich; der Ordner wird in Phase A zum Git-Repo
F8.7 Effekte pro Song: Claude in der App wählt nur aus und stellt ein; neue Effektarten kommen per App-Update
F8.5 Projekte: jeder Song ein frei gewählter Ordner (Housi, 2026-11-29)

Noch offen:
F8.6 Version: Startet die App als v0.3.0.0 (neue Nebenversion) und bleibt die Phase Pre-Alpha?
F8.8 Exportformate: Neben 4K60 16:9 auch 1080p und 9:16 für Instagram und TikTok?
F8.9 Videos als Hintergrund: Text hinter der Figur nur bei Standbildern mit Tiefenkarte (Vorschlag), oder später auch bei Videos mit einem lokalen KI-Modell (grosser Download, langsam)?

## 10. Risiken

- Rendern dauert pro Song 12 bis 25 Minuten auf dem i3-10105F. Das Zusammensetzen mit Videohintergrund dauert länger. Ob die Grafikkarte beim Kodieren helfen kann (NVENC oder AMF), wird in Phase E geprüft.
- Die Regeln von Anthropic zur Abo-Anmeldung können sich ändern. Dank der Schnittstelle für den Claude-Anschluss lässt sich dann auf Variante 2 wechseln, ohne die App umzubauen.
- Electron-Apps sind gross (rund 100 MB plus ffmpeg). Das ist für eine Desktop-App normal.
- Ohne Code-Signatur warnen SmartScreen oder Defender womöglich.
- Der Umzug von TapTool und Renderer darf am echten Timing nichts kaputt machen. Getestet wird nur in Wegwerf-Ordnern, das echte `<Song>_Timing.json` wird vorher gesichert und danach verglichen.
