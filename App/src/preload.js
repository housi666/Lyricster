// Lyricster · v0.2.2.1 · Build 36 · 2026-11-29
// Schmale Schnittstelle zwischen Oberfläche und Hauptprozess (contextIsolation, kein Node in der Oberfläche)
'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('lyr', {
  info: () => ipcRenderer.invoke('app:info'),
  ffmpeg: () => ipcRenderer.invoke('app:ffmpeg'),
  setting: (key, value) => ipcRenderer.invoke('app:setting', key, value),
  open: which => ipcRenderer.invoke('app:open', which),
  onTheme: fn => ipcRenderer.on('app:theme', (_e, dark) => fn(dark)),
  prj: {
    root: () => ipcRenderer.invoke('prj:root'),
    list: () => ipcRenderer.invoke('prj:list'),
    open: name => ipcRenderer.invoke('prj:open', name),
    create: name => ipcRenderer.invoke('prj:create', name),
    role: (name, role, rel) => ipcRenderer.invoke('prj:role', name, role, rel),
    bpm: (name, bpm) => ipcRenderer.invoke('prj:bpm', name, bpm),
    analyse: name => ipcRenderer.invoke('prj:analyse', name),
    import: (name, files) => ipcRenderer.invoke('prj:import', name, files),
    importDialog: name => ipcRenderer.invoke('prj:importDialog', name),
    reveal: name => ipcRenderer.invoke('prj:reveal', name),
    chooseRoot: reset => ipcRenderer.invoke('prj:chooseRoot', reset),
    pathFor: file => webUtils.getPathForFile(file),          // Pfad einer hereingezogenen Datei
    onProgress: fn => ipcRenderer.on('prj:progress', (_e, p) => fn(p))
  },
  upd: {
    state: () => ipcRenderer.invoke('upd:state'),
    check: () => ipcRenderer.invoke('upd:check'),
    download: () => ipcRenderer.invoke('upd:download'),
    cancel: () => ipcRenderer.invoke('upd:cancel'),
    install: () => ipcRenderer.invoke('upd:install'),
    onState: fn => ipcRenderer.on('upd:state', (_e, s) => fn(s))
  }
});
