const { contextBridge, ipcRenderer } = require('electron');

// Expose a minimal API to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('is-fullscreen'),

  showOpenDialog: (options) => ipcRenderer.invoke('show-open-dialog', options),
  showSaveDialog: (options) => ipcRenderer.invoke('show-save-dialog', options),

  getAppPath: () => ipcRenderer.invoke('get-app-path'),

  onFullscreenChanged: (callback) => {
    ipcRenderer.on('fullscreen-changed', (event, isFullscreen) => callback(isFullscreen));
  },

  // Backup auto-import
  findLatestBackup: () => ipcRenderer.invoke('find-latest-backup'),
  readBackupFile: () => ipcRenderer.invoke('read-backup-file'),

  // Filesystem auto-save (replaces File System Access API in Electron)
  diskSaveState: (stateJson) => ipcRenderer.invoke('disk-save-state', stateJson),
  diskSaveFile: (fileId, base64Data) => ipcRenderer.invoke('disk-save-file', fileId, base64Data),
  diskSaveFileIndex: (indexJson) => ipcRenderer.invoke('disk-save-file-index', indexJson),
  diskGetBackupInfo: () => ipcRenderer.invoke('disk-get-backup-info'),
  diskReadState: () => ipcRenderer.invoke('disk-read-state'),
  diskReadFileIndex: () => ipcRenderer.invoke('disk-read-file-index'),
  diskReadFile: (fileId) => ipcRenderer.invoke('disk-read-file', fileId),
  diskReadPlug: (folder, name) => ipcRenderer.invoke('disk-read-plug', folder, name),
  diskWritePlug: (folder, name, data) => ipcRenderer.invoke('disk-write-plug', folder, name, data),

  // Platform info
  platform: process.platform,
  isElectron: true,
});
