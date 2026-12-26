const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  invoke: (name, ...args) => ipcRenderer.invoke(name, ...args),
  onAlert: cb => ipcRenderer.on('alert', (_e, data) => cb(data))
});
