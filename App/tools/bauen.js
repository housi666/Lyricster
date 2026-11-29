// Lyricster · v0.3.4.0 · Build 60 · 2026-11-29
// Baut den Installer: liest Version und Build aus src/version.js, setzt sie in package.json, prüft Symbol und ffmpeg,
// ruft electron-builder (NSIS) auf und legt das Setup in Versionen ab. Nur die neueste Version bleibt (ältere in den Papierkorb).
// Start: «bauen.bat» im Projektordner (Doppelklick) oder  node tools/bauen.js
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process');
const APPDIR = path.join(__dirname, '..'), ROOT = path.join(APPDIR, '..');
const V = require('../src/version');
const step = t => console.log('\n--- ' + t);
const fail = t => { console.error('\n*** FEHLER: ' + t); process.exit(1); };

step(`Lyricster v${V.version} · Build ${V.build}`);
const [X, Y, Z, R] = V.version.split('.').map(Number);
const pkgFile = path.join(APPDIR, 'package.json'), pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
pkg.version = `${X}.${Y}.${Z}`;                       // electron-builder braucht drei Stellen
pkg.build.buildVersion = `${X}.${Y}.${Z}.${R || 0}`;   // Dateiversion der EXE mit allen vier Stellen
fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');

step('Abhängigkeiten');
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx', npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const run = (cmd, args, env) => { const r = spawnSync([cmd, ...args].join(' '), { cwd: APPDIR, stdio: 'inherit', shell: true, env: { ...process.env, ...env } }); return r.status === 0; };
if (!fs.existsSync(path.join(APPDIR, 'node_modules', 'electron-builder'))) { if (!run(npm, ['install'])) fail('npm install hat nicht geklappt'); }
else console.log('vorhanden');

step('App-Symbol');
if (!fs.existsSync(path.join(APPDIR, 'build', 'icon.png'))) { if (!run(npx, ['electron', 'tools/icon.js'])) fail('Symbol liess sich nicht erzeugen'); }
else console.log('build/icon.png vorhanden');

step('ffmpeg');
const ffDst = path.join(APPDIR, 'vendor', 'ffmpeg');
if (!fs.existsSync(path.join(ffDst, 'ffmpeg.exe'))) {
  const base = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages');
  let found = null; const stack = [base];
  while (stack.length && !found) { const d = stack.pop(); let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) {}
    for (const e of ents) { const p = path.join(d, e.name); if (e.isDirectory()) stack.push(p); else if (e.name.toLowerCase() === 'ffmpeg.exe') { found = p; break; } } }
  if (!found) fail('ffmpeg.exe nicht gefunden (winget install Gyan.FFmpeg)');
  fs.mkdirSync(ffDst, { recursive: true });
  fs.copyFileSync(found, path.join(ffDst, 'ffmpeg.exe'));
  const lic = path.join(path.dirname(found), '..', 'LICENSE'); if (fs.existsSync(lic)) fs.copyFileSync(lic, path.join(ffDst, 'LICENSE.txt'));
  console.log('kopiert aus ' + found);
} else console.log('vendor/ffmpeg/ffmpeg.exe vorhanden');

step('pdf.js (PDF-Import im Schreibwerkzeug)');
// nur die zwei nötigen Dateien und die Lizenz nach vendor/pdfjs; im Installer resources\pdfjs, ausserhalb des App-Archivs
{
  const src = path.join(APPDIR, 'node_modules', 'pdfjs-dist'), dst = path.join(APPDIR, 'vendor', 'pdfjs');
  if (!fs.existsSync(path.join(src, 'legacy', 'build', 'pdf.min.mjs'))) fail('pdf.js fehlt: im Ordner App «npm install» ausführen');
  fs.mkdirSync(dst, { recursive: true });
  for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) fs.copyFileSync(path.join(src, 'legacy', 'build', f), path.join(dst, f));
  fs.copyFileSync(path.join(src, 'LICENSE'), path.join(dst, 'LICENSE.txt'));
  console.log('pdf.js ' + require(path.join(src, 'package.json')).version + ' kopiert');
}

step('Rechtstexte');
for (const [src, dst] of [['Lyricster – Nutzungsbedingungen.txt', 'Nutzungsbedingungen.txt'], ['Lyricster – Datenschutzerklärung.txt', 'Datenschutzerklaerung.txt']]) {
  const s = path.join(ROOT, src);
  if (!fs.existsSync(s)) fail('Rechtstext fehlt: ' + src);
  fs.mkdirSync(path.join(APPDIR, 'src', 'legal'), { recursive: true });
  fs.copyFileSync(s, path.join(APPDIR, 'src', 'legal', dst));
  console.log('übernommen: ' + src);
}

step('TapTool und Renderer (Tools)');
// Aufbau wie im Projektordner, damit server.js und render.js ihre Dateien gleich finden: lyr/Tools/…, lyr/Icon.svg
const LYR = path.join(APPDIR, 'lyr');
fs.rmSync(LYR, { recursive: true, force: true });
fs.mkdirSync(path.join(LYR, 'Tools'), { recursive: true });
for (const f of ['tap.html', 'server.js', 'render.js', 'svg2ass.js', 'shine.js', 'claude-hook.js', 'claude-mcp.js']) fs.copyFileSync(path.join(ROOT, 'Tools', f), path.join(LYR, 'Tools', f));
for (const d of ['fonts', 'logo']) fs.cpSync(path.join(ROOT, 'Tools', d), path.join(LYR, 'Tools', d), { recursive: true });
for (const f of ['Icon.svg', 'Schriftzug.svg']) fs.copyFileSync(path.join(ROOT, f), path.join(LYR, f));
console.log('kopiert nach App/lyr');

step('Installer bauen (electron-builder, NSIS)');
if (!run(npx, ['electron-builder', '--win', 'nsis', '--publish', 'never'], { LYR_VER: V.version, LYR_BUILD: String(V.build) })) fail('electron-builder hat nicht geklappt');

const name = `Lyricster-Setup-v${V.version}-Build${V.build}.exe`, setup = path.join(APPDIR, 'dist', name);
if (!fs.existsSync(setup)) fail('Setup-Datei fehlt: ' + setup);
const vers = path.join(ROOT, 'Versionen'); fs.mkdirSync(vers, { recursive: true });
fs.copyFileSync(setup, path.join(vers, name));
const sha = crypto.createHash('sha256').update(fs.readFileSync(setup)).digest('hex');

// Nur die neueste Version behalten (Entscheid Housi 2026-11-29, Abweichung von E15): ältere Setups aus Versionen\
// kommen in den Papierkorb, ältere Bauergebnisse in dist\ werden gelöscht
step('Alte Versionen aufräumen');
const old = f => /^Lyricster-Setup-v.*\.exe(\.blockmap)?$/i.test(f) && !f.startsWith(name);
for (const f of fs.readdirSync(path.join(APPDIR, 'dist')).filter(old)) fs.rmSync(path.join(APPDIR, 'dist', f), { force: true });
const oldVers = fs.readdirSync(vers).filter(old).map(f => path.join(vers, f));
if (oldVers.length) {
  const ps = 'Add-Type -AssemblyName Microsoft.VisualBasic; ' + oldVers.map(p =>
    `[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile('${p.replace(/'/g, "''")}','OnlyErrorDialogs','SendToRecycleBin')`).join('; ');
  const r = spawnSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'inherit' });
  console.log(r.status === 0 ? `${oldVers.length} ältere Version(en) im Papierkorb: ${oldVers.map(p => path.basename(p)).join(', ')}` : 'Aufräumen nicht geklappt, alte Versionen bleiben liegen');
} else console.log('nichts aufzuräumen');
step('Fertig');
console.log('Setup:   ' + path.join('Versionen', name));
console.log(`Grösse:  ${(fs.statSync(setup).size / 1048576).toFixed(1)} MB`);
console.log(`SHA-256: ${sha}`);
