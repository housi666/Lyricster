// Lyricster · v0.2.1.1 · Build 31 · 28.11.2026
// Changelog im Programm (Regelwerk: neueste Version zuerst; Typen neu, besser, fix, intern).
// Die ausführliche Fassung pro Build steht in Changelog.txt im Projektordner.
'use strict';
module.exports = [
  { version: '0.2.1.1', date: '28.11.2026', items: [
    { type: 'intern', text: 'Testversion für die Update-Funktion (Suchen, Herunterladen, Prüfsumme, Installieren über GitHub)' }
  ] },
  { version: '0.2.1.0', date: '28.11.2026', items: [
    { type: 'neu', text: 'Lyricster als eigene Windows-App mit Installationsfenster (Installer mit Fortschritt, Verknüpfung auf dem Desktop und im Startmenü, Deinstallation)' },
    { type: 'neu', text: 'Startbildschirm mit Schriftzug, Version, Phase und «Made by Housi · Coded with Claude»' },
    { type: 'neu', text: 'Hell- und Dunkelmodus (oder wie Windows), Schrift Inter, glänzende Knöpfe mit gemeinsamem Lichtstreifen' },
    { type: 'neu', text: 'Zoom mit Strg + Mausrad, Strg + Plus, Strg + Minus; Strg + 0 setzt zurück' },
    { type: 'neu', text: 'Update über GitHub (housi666/Lyricster): nur auf Knopfdruck oder einmal beim Start, Download mit Ladebalken, Prüfsumme SHA-256, Installieren erst nach der Prüfung' },
    { type: 'neu', text: 'Changelog, Tipps, Support (Instagram und TikTok), Nutzungsbedingungen und Datenschutz' },
    { type: 'neu', text: 'ffmpeg ist in der App enthalten, nichts muss zusätzlich installiert werden' },
    { type: 'intern', text: 'Gerüst für die Desktop-App nach Konzept.md (Phase A, Electron, NSIS-Installer), Bauen per Doppelklick auf «App bauen.bat»' }
  ] },
  { version: '0.2.0.0', date: '28.11.2026', items: [
    { type: 'neu', text: 'TapTool fürs Timing: Tippen, Marker, Vorschau, Latenz, Zoom, Ziehen, Einrasten, Text bearbeiten, Stände speichern und laden, «Bearbeiten aus»' },
    { type: 'neu', text: 'Renderer für die Textspur in 4K60 mit Logo-Intro, Doppelzeilen, Pulsieren auf die Kick, Glitch und Blitzen' },
    { type: 'neu', text: 'Songs Scheissegal (fertig getippt, zweimal gerendert) und Lääri Ouge (Text da)' },
    { type: 'intern', text: 'Produktname Lyricster mit Schriftzug und Icon von Housi; Konzept für die Desktop-App' }
  ] },
  { version: '0.1.0.0', date: '28.11.2026', items: [
    { type: 'intern', text: 'Projektordner, Formattests für Magix (Chroma Key auf Schwarz), ffmpeg installiert, Referenzvideos ausgewertet' }
  ] }
];
