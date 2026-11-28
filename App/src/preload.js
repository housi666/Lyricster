// Lyricster · v0.2.1.2 · Build 32 · 2026-11-28
// Schmale Schnittstelle zwischen Oberfläche und Hauptprozess (contextIsolation, kein Node in der Oberfläche)
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('lyr', {
  info: () => ipcRenderer.invoke('app:info'),
  ffmpeg: () => ipcRenderer.invoke('app:ffmpeg'),
  setting: (key, value) => ipcRenderer.invoke('app:setting', key, value),
  open: which => ipcRenderer.invoke('app:open', which),
  zoom: dir => ipcRenderer.invoke('win:zoom', dir),
  onTheme: fn => ipcRenderer.on('app:theme', (_e, dark) => fn(dark)),
  upd: {
    state: () => ipcRenderer.invoke('upd:state'),
    check: () => ipcRenderer.invoke('upd:check'),
    download: () => ipcRenderer.invoke('upd:download'),
    cancel: () => ipcRenderer.invoke('upd:cancel'),
    install: () => ipcRenderer.invoke('upd:install'),
    onState: fn => ipcRenderer.on('upd:state', (_e, s) => fn(s))
  }
});
