// Lyricster · v0.3.19.7 · Build 103 · 2026-12-30
// Macht das App-Symbol build/icon.png (512 x 512): buntes Klemmbrett mit Housis LC (Icon.svg, Pfad unverändert) und zwei Textzeilen (Build 103).
// Start: npx electron tools/icon.js  (macht «bauen.bat» automatisch, wenn build/icon.png fehlt)
'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  // LC als inneres SVG: seine viewBox schneidet LC aus dem ganzen Schriftzug heraus
  const lc = fs.readFileSync(path.join(__dirname, '..', '..', 'Icon.svg'), 'utf8')
    .replace(/^[\s\S]*?(?=<svg)/, '').replace(/width="[^"]*" height="[^"]*"/, 'x="27" y="34" width="46" height="14.183"').replace(/fill:#1a1a1a/g, 'fill:#ffffff');
  // Farbverlauf wie Schriftzug und Logo in der App (style.css --logo-grad)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100"><defs>
    <linearGradient id="feld" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#232733"/><stop offset="1" stop-color="#0e1014"/></linearGradient>
    <linearGradient id="brett" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8a33d"/><stop offset=".3" stop-color="#ff2d78"/><stop offset=".55" stop-color="#9040f0"/><stop offset=".8" stop-color="#2a6bff"/><stop offset="1" stop-color="#1ba3a8"/></linearGradient></defs>
    <rect width="100" height="100" rx="18.75" fill="url(#feld)"/>
    <rect x="15" y="15" width="70" height="77" rx="9" fill="url(#brett)"/>
    <rect x="22" y="24" width="56" height="61" rx="3.5" fill="#14161c"/>
    <rect x="34" y="7" width="32" height="17" rx="5" fill="#ffffff"/>
    ${lc}
    <path fill="#ffffff" d="M30 56H70V62.5H30ZM30 69H55V75.5H30Z"/></svg>`;
  const html = `<html><body style="margin:0;background:transparent">${svg}</body></html>`;
  const w = new BrowserWindow({ width: 512, height: 512, show: false, transparent: true, frame: false, useContentSize: true, webPreferences: { offscreen: true } });
  await w.loadURL('data:text/html;charset=utf-8;base64,' + Buffer.from(html).toString('base64'));
  await new Promise(r => setTimeout(r, 400));
  const img = await w.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
  fs.mkdirSync(path.join(__dirname, '..', 'build'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'build', 'icon.png'), img.resize({ width: 512, height: 512 }).toPNG());
  console.log('build/icon.png geschrieben');
  app.quit();
});
