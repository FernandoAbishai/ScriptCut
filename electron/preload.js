const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openFile: (options) => ipcRenderer.invoke('dialog:openFile', options),
  openDirectory: (options) => ipcRenderer.invoke('dialog:openDirectory', options),
  saveFile: (options) => ipcRenderer.invoke('dialog:saveFile', options),
  saveTextFile: (filename, content) => ipcRenderer.invoke('dialog:saveText', filename, content),
  openProject: () => ipcRenderer.invoke('dialog:openProject'),
  openSampleProject: () => ipcRenderer.invoke('project:openSample'),
  getBackendUrl: () => ipcRenderer.invoke('get-backend-url'),
  getBackendFileUrl: (path) => ipcRenderer.invoke('file:getUrl', path),
  getStartupStatus: () => ipcRenderer.invoke('app:getStartupStatus'),
  getAppInfo: () => ipcRenderer.invoke('app:getInfo'),
  quit: () => ipcRenderer.invoke('app:quit'),
  encryptString: (data) => ipcRenderer.invoke('safe-storage:encrypt', data),
  decryptString: (encrypted) => ipcRenderer.invoke('safe-storage:decrypt', encrypted),
  readProjectFile: (path) => ipcRenderer.invoke('project:read', path),
  writeProjectFile: (path, content) => ipcRenderer.invoke('project:write', path, content),
  writeClipManifest: (path, content) => ipcRenderer.invoke('clip-manifest:write', path, content),
  revealPath: (path) => ipcRenderer.invoke('shell:revealPath', path),
  openPath: (path) => ipcRenderer.invoke('shell:openPath', path),
});
