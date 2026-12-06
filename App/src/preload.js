// Lyricster · v0.3.8.0 · Build 68 · 2026-11-29
// Schmale Schnittstelle zwischen Oberfläche und Hauptprozess (contextIsolation, kein Node in der Oberfläche)
'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('lyr', {
  info: () => ipcRenderer.invoke('app:info'),
  ffmpeg: () => ipcRenderer.invoke('app:ffmpeg'),
  setting: (key, value) => ipcRenderer.invoke('app:setting', key, value),
  pickLogo: () => ipcRenderer.invoke('app:pickLogo'),
  logoPreview: () => ipcRenderer.invoke('app:logoPreview'),
  open: which => ipcRenderer.invoke('app:open', which),
  onTheme: fn => ipcRenderer.on('app:theme', (_e, dark) => fn(dark)),
  onNav: fn => ipcRenderer.on('nav:go', (_e, dir) => fn(dir)),
  prj: {
    list: () => ipcRenderer.invoke('prj:list'),
    open: id => ipcRenderer.invoke('prj:open', id),
    role: (id, role, rel) => ipcRenderer.invoke('prj:role', id, role, rel),
    imageUse: id => ipcRenderer.invoke('prj:imageUse', id),
    bgPart: (id, teil, bg, depth) => ipcRenderer.invoke('prj:bgPart', id, teil, bg, depth),
    bpm: (id, bpm) => ipcRenderer.invoke('prj:bpm', id, bpm),
    analyse: id => ipcRenderer.invoke('prj:analyse', id),
    import: (id, files, target) => ipcRenderer.invoke('prj:import', id, files, target),
    importDialog: id => ipcRenderer.invoke('prj:importDialog', id),
    pickFiles: id => ipcRenderer.invoke('prj:pickFiles', id),
    targets: id => ipcRenderer.invoke('prj:targets', id),
    pickDir: id => ipcRenderer.invoke('prj:pickDir', id),
    addDialog: () => ipcRenderer.invoke('prj:addDialog'),
    add: dirs => ipcRenderer.invoke('prj:add', dirs),
    remove: id => ipcRenderer.invoke('prj:remove', id),
    setName: (id, name) => ipcRenderer.invoke('prj:setName', id, name),
    textFile: (id, file) => ipcRenderer.invoke('prj:textFile', id, file),
    fx: (id, patch) => ipcRenderer.invoke('prj:fx', id, patch),
    audioRole: (id, rel, role) => ipcRenderer.invoke('prj:audioRole', id, rel, role),
    addFolderDialog: id => ipcRenderer.invoke('prj:addFolderDialog', id),
    removeFolder: (id, key) => ipcRenderer.invoke('prj:removeFolder', id, key),
    drop: (id, paths) => ipcRenderer.invoke('prj:drop', id, paths),
    relink: id => ipcRenderer.invoke('prj:relink', id),
    reveal: id => ipcRenderer.invoke('prj:reveal', id),
    openFile: (id, rel) => ipcRenderer.invoke('prj:openFile', id, rel),
    trashRender: (id, rels) => ipcRenderer.invoke('prj:trashRender', id, rels),
    pathFor: file => webUtils.getPathForFile(file),          // Pfad einer hereingezogenen Datei oder eines Ordners
    onProgress: fn => ipcRenderer.on('prj:progress', (_e, x) => fn(x))
  },
  tap: {
    url: (id, newText) => ipcRenderer.invoke('tap:url', id, newText)
  },
  rnd: {
    state: () => ipcRenderer.invoke('rnd:state'),
    frames: (id, times, seite) => ipcRenderer.invoke('rnd:frames', id, times, seite),
    full: (id, opts) => ipcRenderer.invoke('rnd:full', id, opts),
    cancel: jobId => ipcRenderer.invoke('rnd:cancel', jobId),
    silence: id => ipcRenderer.invoke('rnd:silence', id),
    onState: fn => ipcRenderer.on('rnd:state', (_e, s) => fn(s))
  },
  txt: {
    get: id => ipcRenderer.invoke('txt:get', id),
    save: (id, text, mtime) => ipcRenderer.invoke('txt:save', id, text, mtime),
    repair: (text, song) => ipcRenderer.invoke('txt:repair', text, song),
    importDialog: id => ipcRenderer.invoke('txt:importDialog', id),
    export: (id, text, kind) => ipcRenderer.invoke('txt:export', id, text, kind),
    openPath: f => ipcRenderer.invoke('txt:openPath', f)
  },
  cla: {
    status: () => ipcRenderer.invoke('cla:status'),
    login: () => ipcRenderer.invoke('cla:login'),
    history: id => ipcRenderer.invoke('cla:history', id),
    send: (id, text) => ipcRenderer.invoke('cla:send', id, text),
    stop: id => ipcRenderer.invoke('cla:stop', id),
    reset: id => ipcRenderer.invoke('cla:reset', id),
    decide: (id, req, ok) => ipcRenderer.invoke('cla:decide', id, req, ok),
    onEvent: fn => ipcRenderer.on('cla:event', (_e, x) => fn(x))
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
