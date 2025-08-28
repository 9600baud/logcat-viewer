const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  startLogcat: () => ipcRenderer.invoke('start-logcat'),
  stopLogcat: () => ipcRenderer.invoke('stop-logcat'),
  checkAdb: () => ipcRenderer.invoke('check-adb'),

  onLogcatData: (callback) => {
    ipcRenderer.on('logcat-data', (event, data) => callback(data));
  },

  onLogcatError: (callback) => {
    ipcRenderer.on('logcat-error', (event, error) => callback(error));
  },

  onLogcatStatus: (callback) => {
    ipcRenderer.on('logcat-status', (event, status) => callback(status));
  },

  onClearLogs: (callback) => {
    ipcRenderer.on('clear-logs', () => callback());
  },

  onExportLogs: (callback) => {
    ipcRenderer.on('export-logs', () => callback());
  },

  removeAllListeners: (channel) => {
    ipcRenderer.removeAllListeners(channel);
  }
});
