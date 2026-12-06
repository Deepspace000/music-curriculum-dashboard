const { app, BrowserWindow, ipcMain, dialog, session } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Storage lives outside AppData: Windows gives programs started by a Store app (such as Claude)
// a private, merged view of AppData, which split this app's database in two and lost data.
const DATA_DIR = path.join(os.homedir(), '.music-curriculum-dashboard');

function moveOldStorage() {
  if (fs.existsSync(DATA_DIR)) return;
  const old = path.join(app.getPath('appData'), 'music-curriculum-dashboard', 'Partitions', 'music-curriculum');
  const tmp = DATA_DIR + '.moving';
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
    for (const name of ['IndexedDB', 'Local Storage']) {
      const from = path.join(old, name);
      // Chromium refuses stored files whose modification time changed
      if (fs.existsSync(from)) fs.cpSync(from, path.join(tmp, 'Partitions', 'music-curriculum', name), { recursive: true, preserveTimestamps: true });
    }
    if (fs.existsSync(tmp)) fs.renameSync(tmp, DATA_DIR);
  } catch (e) {
    console.error('Could not move the old storage; the disk backup will be used instead', e);
  }
}

moveOldStorage();
fs.mkdirSync(DATA_DIR, { recursive: true });
app.setPath('userData', DATA_DIR);

// A second copy cannot open the database and would look empty
const isFirstInstance = app.requestSingleInstanceLock();
if (!isFirstInstance) app.quit();
app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

// The HTML file lives in the parent folder (the MUSIC CONCEPT APPS folder).
// When packaged, it's copied into the app as app.html.
const HTML_NAME = 'MASTER_MUSIC_Curriculum_Dashboard_v30_Master_Sync.html';

function getHtmlPath() {
  // 1. Check for app.html bundled alongside main.js (packaged app)
  const bundled = path.join(__dirname, 'app.html');
  if (fs.existsSync(bundled)) return bundled;

  // 2. Check parent folder (development mode)
  const parent = path.join(__dirname, '..', HTML_NAME);
  if (fs.existsSync(parent)) return parent;

  // 3. Check same folder
  const same = path.join(__dirname, HTML_NAME);
  if (fs.existsSync(same)) return same;

  return null;
}

let mainWindow;

function createWindow() {
  const htmlPath = getHtmlPath();
  if (!htmlPath) {
    dialog.showErrorBox(
      'File not found',
      `Could not find ${HTML_NAME}.\n\nMake sure it is in the same folder as this app or in the parent folder.`
    );
    app.quit();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    title: 'Music Curriculum Dashboard',
    icon: getIconPath(),
    backgroundColor: '#0b0924',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      // Allow the app's iframes (sub-apps) to work properly
      webviewTag: false,
      // Needed for IndexedDB and localStorage persistence
      partition: 'persist:music-curriculum',
      // Required: sub-apps are loaded as blob: URLs in iframes from a file: origin,
      // which the default same-origin policy blocks. All navigation is restricted
      // to file: and blob: protocols by will-navigate / will-frame-navigate handlers.
      webSecurity: false,
      // Enable the built-in PDF viewer (Chromium's pdf plugin)
      plugins: true,
      // Music apps must be able to start sound without waiting for a click
      autoplayPolicy: 'no-user-gesture-required',
      // Keep timers (metronomes, backing tracks) on time when the window is covered or minimized
      backgroundThrottling: false,
    }
  });

  // Remove the default menu bar entirely for a cleaner look
  mainWindow.setMenu(null);

  // Load the HTML file
  mainWindow.loadFile(htmlPath);

  // Allow fullscreen via F11
  mainWindow.on('enter-full-screen', () => {
    mainWindow.webContents.send('fullscreen-changed', true);
  });
  mainWindow.on('leave-full-screen', () => {
    mainWindow.webContents.send('fullscreen-changed', false);
  });

  // Handle window close
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Auto-grant only the permissions the app actually needs; deny everything else
  const allowedPermissions = new Set([
    'persistent-storage',
    'clipboard-read',
    'clipboard-write',
    'fullscreen',
    'media',
    'midi',
    'midiSysex',
  ]);
  mainWindow.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });

  // Open DevTools in dev mode (Ctrl+Shift+I still works)
  // mainWindow.webContents.openDevTools();
}

function getIconPath() {
  const ico = path.join(__dirname, 'icon.ico');
  if (fs.existsSync(ico)) return ico;
  return undefined;
}

// IPC handlers for native features the preload script exposes

ipcMain.handle('toggle-fullscreen', () => {
  if (mainWindow) {
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
    return mainWindow.isFullScreen();
  }
  return false;
});

ipcMain.handle('is-fullscreen', () => {
  return mainWindow ? mainWindow.isFullScreen() : false;
});

ipcMain.handle('show-open-dialog', async (event, options) => {
  if (!mainWindow) return { canceled: true };
  return dialog.showOpenDialog(mainWindow, options);
});

ipcMain.handle('show-save-dialog', async (event, options) => {
  if (!mainWindow) return { canceled: true };
  return dialog.showSaveDialog(mainWindow, options);
});

ipcMain.handle('get-app-path', () => {
  return app.getPath('userData');
});

// Find the latest Master backup JSON in the MUSIC CONCEPT APPS folder.
// The path is kept in the main process only; the renderer cannot choose which file to read.
let latestBackupPath = null;

ipcMain.handle('find-latest-backup', () => {
  const searchDirs = [
    path.join(__dirname, '..'),
    path.join(__dirname, '..', '..'),
    path.join(path.dirname(app.getPath('exe')), '..'),
    path.dirname(app.getPath('exe')),
  ];

  latestBackupPath = null;
  let bestTime = 0;

  for (const dir of searchDirs) {
    try {
      const files = fs.readdirSync(dir);
      for (const f of files) {
        if (/^Curriculum_Master_Backup_.*\.json$/.test(f)) {
          const full = path.join(dir, f);
          const stat = fs.statSync(full);
          if (stat.mtimeMs > bestTime) {
            bestTime = stat.mtimeMs;
            latestBackupPath = full;
          }
        }
      }
    } catch (e) { /* skip inaccessible dirs */ }
  }

  if (!latestBackupPath) return null;
  return { name: path.basename(latestBackupPath), size: fs.statSync(latestBackupPath).size };
});

// Read only the backup file that find-latest-backup identified
ipcMain.handle('read-backup-file', () => {
  if (!latestBackupPath) return null;
  try {
    return fs.readFileSync(latestBackupPath, 'utf-8');
  } catch (e) {
    return null;
  }
});

// --- FILESYSTEM AUTO-SAVE ---
// The browser version uses the File System Access API (showDirectoryPicker) for its
// safety-net backup. That API doesn't exist in Electron, so we replace it with direct
// Node.js file writes to the MUSIC CONCEPT APPS folder.

function getBackupDir() {
  // The exe lives inside "Music Curriculum Dashboard" which is inside MUSIC CONCEPT APPS
  const candidates = [
    path.join(path.dirname(app.getPath('exe')), '..'),
    path.join(__dirname, '..'),
    path.join(__dirname, '..', '..'),
  ];
  for (const dir of candidates) {
    try {
      const resolved = fs.realpathSync(dir);
      // Verify it's the right folder by checking for known files
      const files = fs.readdirSync(resolved);
      if (files.some(f => /^Curriculum_Master_Backup_|^state\.json$/.test(f)) ||
          files.includes(HTML_NAME)) {
        return resolved;
      }
    } catch (e) { /* skip */ }
  }
  // Fallback: use the exe's parent
  try {
    return fs.realpathSync(path.join(path.dirname(app.getPath('exe')), '..'));
  } catch (e) {
    return null;
  }
}

let backupDir = null;

// Write beside the file, then swap, so a crash never leaves half a backup
function writeFileSafely(file, data) {
  fs.writeFileSync(file + '.tmp', data);
  fs.renameSync(file + '.tmp', file);
}

function isSafeFileId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);
}

// Save lesson state to state.json in the MUSIC CONCEPT APPS folder
ipcMain.handle('disk-save-state', (event, stateJson) => {
  if (!backupDir) backupDir = getBackupDir();
  if (!backupDir) return { ok: false, error: 'No backup folder found' };
  try {
    const stateObj = { saved: Date.now(), appData: JSON.parse(stateJson) };
    const text = JSON.stringify(stateObj);
    writeFileSafely(path.join(backupDir, 'state.json'), text);
    // Also write a dated copy (one per day)
    const date = new Date().toISOString().slice(0, 10);
    writeFileSafely(path.join(backupDir, `state_${date}.json`), text);
    return { ok: true, folder: path.basename(backupDir) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// Save an individual file (from IndexedDB) to the files/ subfolder
ipcMain.handle('disk-save-file', (event, fileId, base64Data) => {
  if (!backupDir) backupDir = getBackupDir();
  if (!backupDir) return { ok: false };
  if (!isSafeFileId(fileId) || typeof base64Data !== 'string') return { ok: false, error: 'Invalid file id' };
  try {
    const filesDir = path.join(backupDir, 'files');
    if (!fs.existsSync(filesDir)) fs.mkdirSync(filesDir, { recursive: true });
    const filePath = path.join(filesDir, fileId);
    // Only write if the file doesn't exist or is a different size
    const buf = Buffer.from(base64Data.split(',').pop(), 'base64');
    if (fs.existsSync(filePath)) {
      const existing = fs.statSync(filePath);
      if (existing.size === buf.length) return { ok: true, skipped: true };
    }
    fs.writeFileSync(filePath, buf);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// Save the files_index.json
ipcMain.handle('disk-save-file-index', (event, indexJson) => {
  if (!backupDir) backupDir = getBackupDir();
  if (!backupDir) return { ok: false };
  try {
    writeFileSafely(path.join(backupDir, 'files_index.json'), indexJson);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// Get the backup folder name for display
ipcMain.handle('disk-get-backup-info', () => {
  if (!backupDir) backupDir = getBackupDir();
  return backupDir ? { folder: path.basename(backupDir), path: backupDir } : null;
});

// Read state.json from disk (for startup restore)
ipcMain.handle('disk-read-state', () => {
  if (!backupDir) backupDir = getBackupDir();
  if (!backupDir) return null;
  const statePath = path.join(backupDir, 'state.json');
  try {
    if (!fs.existsSync(statePath)) return null;
    return fs.readFileSync(statePath, 'utf-8');
  } catch (e) { return null; }
});

// Read files_index.json from disk
ipcMain.handle('disk-read-file-index', () => {
  if (!backupDir) backupDir = getBackupDir();
  if (!backupDir) return null;
  const idxPath = path.join(backupDir, 'files_index.json');
  try {
    if (!fs.existsSync(idxPath)) return null;
    return fs.readFileSync(idxPath, 'utf-8');
  } catch (e) { return null; }
});

// Read a single file from files/ as base64 data URL
ipcMain.handle('disk-read-file', (event, fileId) => {
  if (!backupDir) backupDir = getBackupDir();
  if (!backupDir) return null;
  if (!isSafeFileId(fileId)) return null;
  const filePath = path.join(backupDir, 'files', fileId);
  try {
    if (!fs.existsSync(filePath)) return null;
    const buf = fs.readFileSync(filePath);
    return buf.toString('base64');
  } catch (e) { return null; }
});

// What the sub-apps saved: plug_manifest.json, plug/ and plug_blobs/
function plugPath(folder, name) {
  if (!backupDir) backupDir = getBackupDir();
  if (!backupDir || typeof name !== 'string') return null;
  if (folder === '' && name === 'plug_manifest.json') return path.join(backupDir, name);
  if ((folder === 'plug' || folder === 'plug_blobs') && /^[A-Za-z0-9_-]{1,120}(\.json)?$/.test(name)) {
    return path.join(backupDir, folder, name);
  }
  return null;
}

ipcMain.handle('disk-read-plug', (event, folder, name) => {
  const file = plugPath(folder, name);
  return file && fs.existsSync(file) ? fs.readFileSync(file) : null;
});

ipcMain.handle('disk-write-plug', (event, folder, name, data) => {
  const file = plugPath(folder, name);
  if (!file) throw new Error('Invalid app-data name');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileSafely(file, Buffer.from(data));
});

// App lifecycle
app.whenReady().then(() => {
  if (!isFirstInstance) return;
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  app.quit();
});

// Chromium's built-in PDF viewer extension
const PDF_VIEWER_ORIGIN = 'chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai';

function isAllowedUrl(url) {
  if (url === 'about:blank' || url.startsWith('about:srcdoc')) return true;
  if (url.startsWith(PDF_VIEWER_ORIGIN + '/')) return true;
  try {
    const protocol = new URL(url).protocol;
    return protocol === 'file:' || protocol === 'blob:';
  } catch {
    return false;
  }
}

// Restrict navigation and new windows
app.on('web-contents-created', (event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));

  contents.on('will-navigate', (event, navigationUrl) => {
    if (!isAllowedUrl(navigationUrl)) event.preventDefault();
  });

  contents.on('will-frame-navigate', (event) => {
    if (!isAllowedUrl(event.url)) event.preventDefault();
  });
});
