// Gives the game page a small, safe window onto the desktop app: its version, update news and quit.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vmDesktop', {
  edition: ipcRenderer.sendSync('vm-edition'),
  getVersion: () => ipcRenderer.invoke('vm-version'),
  onUpdate: (cb) => {
    ipcRenderer.on('vm-update', (_e, state) => cb(state));
    ipcRenderer.invoke('vm-update-state').then((state) => { if (state) cb(state); });
  },
  restart: () => ipcRenderer.send('vm-restart'),
  toggleFullScreen: () => ipcRenderer.send('vm-fullscreen'),
  quit: () => ipcRenderer.send('vm-quit'),
});
