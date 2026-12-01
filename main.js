const { app, BrowserWindow, ipcMain, dialog, session } = require('electron');
const path = require('path');
const fs = require('fs');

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
      // Allow file:// access for loading local HTML apps
      webSecurity: false,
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

  // Set a generous quota for IndexedDB storage (the app stores hundreds of MB)
  mainWindow.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
    // Auto-grant storage and media permissions
    const allowed = [
      'persistent-storage',
      'clipboard-read',
      'clipboard-write',
      'fullscreen',
      'media',
      'midi',
      'midiSysex',
    ];
    if (allowed.includes(permission)) {
      callback(true);
    } else {
      callback(true); // Be permissive for this educational app
    }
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

// App lifecycle
app.whenReady().then(() => {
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

// Prevent navigation to external URLs
app.on('web-contents-created', (event, contents) => {
  contents.on('will-navigate', (event, navigationUrl) => {
    // Allow file:// and blob: URLs (needed for the app's functionality)
    const parsed = new URL(navigationUrl);
    if (parsed.protocol !== 'file:' && parsed.protocol !== 'blob:') {
      // Allow about:blank for iframes
      if (navigationUrl !== 'about:blank') {
        event.preventDefault();
      }
    }
  });
});
