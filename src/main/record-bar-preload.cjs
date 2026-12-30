const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('recorderBar', {
  send: (command) => ipcRenderer.send('recorder:bar', command),
  onState: (callback) => ipcRenderer.on('recorder:state', (_event, state) => callback(state))
});
