const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

const backendPort = Number(process.env.PORT || 5000);

contextBridge.exposeInMainWorld('fridayDesktop', {
  isElectron: true,
  backendUrl: `http://127.0.0.1:${backendPort}`,
  getState: () => ipcRenderer.invoke('friday:get-state'),
  setExpanded: (expanded) => ipcRenderer.invoke('friday:set-expanded', Boolean(expanded)),
  hideOverlay: () => ipcRenderer.invoke('friday:hide-overlay'),
  showOrb: () => ipcRenderer.invoke('friday:show-orb'),
  moveOverlayBy: (dx, dy) => ipcRenderer.invoke('friday:move-overlay-by', Number(dx) || 0, Number(dy) || 0),
  resetOverlayPosition: () => ipcRenderer.invoke('friday:reset-overlay-position'),
  openDashboard: (section) => ipcRenderer.invoke('friday:open-dashboard', section || null),
  updateSettings: (patch) => ipcRenderer.invoke('friday:update-settings', patch || {}),
  restartBackend: () => ipcRenderer.invoke('friday:restart-backend'),
  emergencyStop: () => ipcRenderer.invoke('friday:emergency-stop'),
  quitApp: () => ipcRenderer.invoke('friday:quit'),
  onStateChange: (cb) => subscribe('friday:state-changed', cb),
  onAction: (cb) => subscribe('friday:action', cb),
});
