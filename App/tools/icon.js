// Lyricster · v0.3.11.1 · Build 74 · 2026-11-30
// Macht aus Housis Icon.svg das App-Symbol build/icon.png (512 x 512): Icon im bunten Lyricster-Verlauf auf dunklem, abgerundetem Feld.
// Start: npx electron tools/icon.js  (macht «bauen.bat» automatisch, wenn build/icon.png fehlt)
'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  // Farbverlauf wie Schriftzug und Logo in der App (style.css --logo-grad), seit Build 74.
  // Der Pfad enthält den ganzen Schriftzug (viewBox schneidet LC heraus): Verlauf darum über die LC-Breite im Pfad-Koordinatensystem
  // (viewBox x 92.2631 … 117.4175 minus translate 207.73852)
  const grad = '<defs><linearGradient id="lcGrad" gradientUnits="userSpaceOnUse" x1="-115.4754" y1="0" x2="-90.3210" y2="0"><stop offset="0" stop-color="#e8a33d"/><stop offset=".3" stop-color="#ff2d78"/><stop offset=".55" stop-color="#9040f0"/><stop offset=".8" stop-color="#2a6bff"/><stop offset="1" stop-color="#1ba3a8"/></linearGradient></defs>';
  const svg = fs.readFileSync(path.join(__dirname, '..', '..', 'Icon.svg'), 'utf8')
    .replace(/(<svg[^>]*>)/, '$1' + grad).replace(/fill:#1a1a1a/g, 'fill:url(#lcGrad)');
  const src = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  const html = `<html><body style="margin:0;background:transparent"><div style="width:512px;height:512px;border-radius:96px;background:linear-gradient(160deg,#232733,#0e1014);display:flex;align-items:center;justify-content:center"><img src="${src}" style="width:420px"></div></body></html>`;
  const w = new BrowserWindow({ width: 512, height: 512, show: false, transparent: true, frame: false, useContentSize: true, webPreferences: { offscreen: true } });
  await w.loadURL('data:text/html;base64,' + Buffer.from(html).toString('base64'));
  await new Promise(r => setTimeout(r, 400));
  const img = await w.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
  fs.mkdirSync(path.join(__dirname, '..', 'build'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'build', 'icon.png'), img.resize({ width: 512, height: 512 }).toPNG());
  console.log('build/icon.png geschrieben');
  app.quit();
});
