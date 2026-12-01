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

  // Platform info
  platform: process.platform,
  isElectron: true,
});
