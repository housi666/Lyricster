// Lyricster · v0.2.1.0 · Build 30 · 28.11.2026
// Macht aus Housis Icon.svg das App-Symbol build/icon.png (512 x 512): Icon hell auf dunklem, abgerundetem Feld.
// Start: npx electron tools/icon.js  (macht «App bauen.bat» automatisch, wenn build/icon.png fehlt)
'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '..', '..', 'Icon.svg'), 'utf8').replace(/fill:#1a1a1a/g, 'fill:#e4e4ea');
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
