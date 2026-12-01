# Music Curriculum Dashboard - Windows Desktop App

A standalone Windows desktop version of the Music Curriculum Dashboard, built with Electron.

## Why a Windows app?

- **More stable storage**: Electron uses its own persistent data directory — no risk of the browser clearing your IndexedDB when disk space runs low
- **Handles hundreds of MB**: Better performance for large collections of HTML apps, PDFs, and media files
- **Native window management**: Proper fullscreen, window resizing, and taskbar integration
- **No browser chrome**: Full screen real estate for your content

## Quick Start (Development)

```bash
cd master-app-windows
npm install
npm start
```

## Build a Portable .exe

```bash
npm run build
```

The portable exe will be in `dist/`. It runs without installation.

## Build an Installer

```bash
npm run build-installer
```

Creates a setup .exe in `dist/`.

## How it works

The Electron app loads `app.html` (a copy of the master dashboard HTML file). All your existing features work the same:

- IndexedDB file storage (now with Electron's persistent partition)
- Import/Export master backups
- Theme switching
- Drag and drop between lessons
- Semester concept map
- Sub-app communication via postMessage
- Automatic backup to a folder

## Project Structure

```
master-app-windows/
├── main.js       # Electron main process
├── preload.js    # Secure bridge to renderer
├── app.html      # The dashboard (copied from parent folder)
├── package.json  # Dependencies and build config
└── README.md     # This file
```
