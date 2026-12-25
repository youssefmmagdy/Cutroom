const { contextBridge, ipcRenderer, webUtils } = require('electron');

function listen(channel, callback) {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('cutroom', {
  sample: () => ipcRenderer.invoke('sample:load'),
  import: (audioOnly = false) => ipcRenderer.invoke('media:choose', audioOnly),
  importDropped: (files) => ipcRenderer.invoke('media:drop', files.map((file) => webUtils.getPathForFile(file)).filter(Boolean)),
  relink: (id, minimum) => ipcRenderer.invoke('media:relink', id, minimum),
  sound: (key) => ipcRenderer.invoke('media:sound', key),
  shape: (key) => ipcRenderer.invoke('media:shape', key),
  fonts: () => ipcRenderer.invoke('fonts:list'),
  artwork: (id) => ipcRenderer.invoke('media:artwork', id),
  voice: (id, variant) => ipcRenderer.invoke('media:voice', id, variant),
  work: (id, from, to, work) => ipcRenderer.invoke('media:work', id, from, to, work),
  voices: () => ipcRenderer.invoke('speech:voices'),
  speak: (wish) => ipcRenderer.invoke('speech:speak', wish),
  track: (id, options) => ipcRenderer.invoke('media:track', id, options),
  findPeople: (id, options) => ipcRenderer.invoke('people:find', id, options),
  readFaces: (key) => ipcRenderer.invoke('people:faces', key),
  cancelWork: () => ipcRenderer.invoke('media:work-cancel'),
  onWork: (callback) => listen('media:work', callback),
  beats: (id) => ipcRenderer.invoke('media:beats', id),
  record: (data, skip) => ipcRenderer.invoke('media:record', data, skip),
  measure: (id, time) => ipcRenderer.invoke('media:measure', id, time),
  pixels: (id, time) => ipcRenderer.invoke('media:pixels', id, time),
  chooseLut: () => ipcRenderer.invoke('lut:choose'),
  listLuts: () => ipcRenderer.invoke('lut:list'),
  readLut: (key) => ipcRenderer.invoke('lut:read', key),
  saveLut: (lut) => ipcRenderer.invoke('lut:save', lut),
  proxy: (id) => ipcRenderer.invoke('media:proxy', id),
  save: (project, token, saveAs, time) => ipcRenderer.invoke('project:save', project, token, saveAs, time),
  open: (id, locate) => ipcRenderer.invoke('project:open', id, locate),
  newProject: () => ipcRenderer.invoke('project:new'),
  recentProjects: () => ipcRenderer.invoke('project:recent'),
  removeRecent: (id) => ipcRenderer.invoke('project:remove', id),
  generateCaptions: (project, language) => ipcRenderer.invoke('captions:run', project, language),
  cancelCaptions: () => ipcRenderer.invoke('captions:cancel'),
  saveSubtitles: (project) => ipcRenderer.invoke('captions:save', project),
  captionPresets: (action, name, appearance) => ipcRenderer.invoke('captions:presets', action, name, appearance),
  onCaptionProgress: (callback) => listen('captions:progress', callback),
  export: (project, options) => ipcRenderer.invoke('export:run', project, options),
  saveCover: (project, time, captions) => ipcRenderer.invoke('export:cover', project, time, captions),
  cancelExport: () => ipcRenderer.invoke('export:cancel'),
  reveal: (file) => ipcRenderer.invoke('export:reveal', file),
  onProgress: (callback) => listen('export:progress', callback),
  claude: (action, ...args) => ipcRenderer.invoke(`claude:${['status', 'connect', 'disconnect', 'allow', 'copy', 'answer', 'check',
    'chat-status', 'chat-key', 'chat-forget', 'chat-send', 'chat-stop', 'chat-new', 'chat-page'].includes(action) ? action : 'unknown'}`, ...args),
  onClaude: (channel, callback) => listen(['ask', 'activity', 'link', 'chat'].includes(channel) ? `claude:${channel}` : 'claude:none', callback),
  onClose: (callback) => listen('window:close-request', callback),
  close: () => ipcRenderer.invoke('window:close')
});
