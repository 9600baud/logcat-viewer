const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow;
let adbProcess = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, 'assets', 'icon.png'),
    titleBarStyle: 'default',
    show: false
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (adbProcess) {
      adbProcess.kill();
      adbProcess = null;
    }
  });

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }
}

function createMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Clear Logs',
          accelerator: 'CmdOrCtrl+K',
          click: () => {
            mainWindow.webContents.send('clear-logs');
          }
        },
        {
          label: 'Export Logs',
          accelerator: 'CmdOrCtrl+E',
          click: () => {
            mainWindow.webContents.send('export-logs');
          }
        },
        { type: 'separator' },
        {
          label: 'Quit',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
          click: () => {
            app.quit();
          }
        }
      ]
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Start Logcat',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            startLogcat();
          }
        },
        {
          label: 'Stop Logcat',
          accelerator: 'CmdOrCtrl+S',
          click: () => {
            stopLogcat();
          }
        },
        { type: 'separator' },
        {
          label: 'Toggle Developer Tools',
          accelerator: process.platform === 'darwin' ? 'Alt+Cmd+I' : 'Ctrl+Shift+I',
          click: () => {
            mainWindow.webContents.toggleDevTools();
          }
        }
      ]
    }
  ];

  if (process.platform === 'darwin') {
    template.unshift({
      label: app.getName(),
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideothers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    });
  }

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function startLogcat() {
  if (adbProcess) {
    stopLogcat();
  }

  adbProcess = spawn('adb', ['logcat'], {
    stdio: ['ignore', 'pipe', 'pipe']
  });

  adbProcess.stdout.on('data', (data) => {
    const logLine = data.toString();
    mainWindow.webContents.send('logcat-data', logLine);
  });

  adbProcess.stderr.on('data', (data) => {
    const errorLine = data.toString();
    mainWindow.webContents.send('logcat-error', errorLine);
  });

  adbProcess.on('close', (code) => {
    mainWindow.webContents.send('logcat-status', `Logcat process exited with code ${code}`);
    adbProcess = null;
  });

  adbProcess.on('error', (error) => {
    mainWindow.webContents.send('logcat-error', `Failed to start logcat: ${error.message}`);
    adbProcess = null;
  });

  mainWindow.webContents.send('logcat-status', 'Logcat started');
}

function stopLogcat() {
  if (adbProcess) {
    adbProcess.kill();
    adbProcess = null;
    mainWindow.webContents.send('logcat-status', 'Logcat stopped');
  }
}

ipcMain.handle('start-logcat', () => {
  startLogcat();
});

ipcMain.handle('stop-logcat', () => {
  stopLogcat();
});

ipcMain.handle('check-adb', () => {
  return new Promise((resolve) => {
    const adbCheck = spawn('adb', ['version']);
    adbCheck.on('close', (code) => {
      resolve(code === 0);
    });
    adbCheck.on('error', () => {
      resolve(false);
    });
  });
});

app.whenReady().then(() => {
  createWindow();
  createMenu();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (adbProcess) {
    adbProcess.kill();
  }
});
