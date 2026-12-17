import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const require = createRequire(import.meta.url);
const {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  net,
  protocol,
  screen,
  session,
  Tray,
} = require('electron');
import {
  COLLAPSED_SIZE,
  computeExpandedBounds,
  createConfigStore,
  getSafeCollapsedPosition,
} from './configStore.mjs';
import { createBackendManager } from './backendManager.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');
const ICON_PATH = path.join(__dirname, 'assets', 'icon.png');
const TRAY_ICON_PATH = path.join(__dirname, 'assets', 'tray.png');
const DEV_URL = process.env.FRIDAY_VITE_URL || 'http://localhost:5173';
const IS_DEV = process.env.FRIDAY_DEV === '1';

// Required for smooth transparent frameless overlay rendering across Windows GPUs
if (process.platform === 'win32') {
  app.setAppUserModelId('com.friday.desktop');
}
if (process.env.FRIDAY_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.FRIDAY_USER_DATA));
}

// Register secure custom protocol so built Vite ES modules & getUserMedia work cleanly without file:// CORS blocks
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let configStore = null;
let config = null;
let backendManager = null;
let overlayWindow = null;
let dashboardWindow = null;
let tray = null;

let isQuitting = false;
let isExpanded = false;
let collapsedPosition = { x: 100, y: 100 };
let shortcutStatus = {
  toggleOverlay: { accelerator: 'CommandOrControl+Space', ok: false, error: null },
  activateVoice: { accelerator: 'CommandOrControl+Shift+Space', ok: false, error: null },
};

function resolveBackendDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'backend');
  }
  return path.join(ROOT_DIR, 'backend');
}

function resolveFrontendIndex() {
  return path.join(ROOT_DIR, 'frontend', 'dist', 'index.html');
}

function getDesktopState() {
  return {
    isElectron: true,
    appVersion: app.getVersion(),
    expanded: isExpanded,
    overlayVisible:
      overlayWindow && !overlayWindow.isDestroyed()
        ? overlayWindow.isVisible()
        : Boolean(config?.overlayVisible),
    assistantEnabled: Boolean(config?.assistantEnabled),
    launchOnStartup: Boolean(config?.launchOnStartup),
    shortcuts: config?.shortcuts,
    shortcutStatus,
    overlayBounds: collapsedPosition,
    backend: backendManager?.getStatus() || {
      status: 'stopped',
      backendUrl: 'http://127.0.0.1:5000',
      port: 5000,
      pid: null,
      error: null,
    },
  };
}

function broadcastState() {
  const state = getDesktopState();
  for (const win of [overlayWindow, dashboardWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('friday:state-changed', state);
    }
  }
  refreshTrayMenu();
}

function sendOverlayAction(action) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (overlayWindow.webContents.isLoading()) {
    overlayWindow.webContents.once('did-finish-load', () => {
      if (!overlayWindow.isDestroyed()) {
        overlayWindow.webContents.send('friday:action', action);
      }
    });
    return;
  }
  overlayWindow.webContents.send('friday:action', action);
}

function sendDashboardAction(action) {
  if (!dashboardWindow || dashboardWindow.isDestroyed()) return;
  if (dashboardWindow.webContents.isLoading()) {
    dashboardWindow.webContents.once('did-finish-load', () => {
      if (!dashboardWindow.isDestroyed()) {
        dashboardWindow.webContents.send('friday:action', action);
      }
    });
    return;
  }
  dashboardWindow.webContents.send('friday:action', action);
}

function setupRendererProtocol() {
  const distDir = path.join(ROOT_DIR, 'frontend', 'dist');
  protocol.handle('app', (request) => {
    const reqUrl = new URL(request.url);
    let relPath = decodeURIComponent(reqUrl.pathname || '/');
    if (relPath === '/' || !relPath) relPath = '/index.html';
    const candidate = path.resolve(distDir, relPath.replace(/^\/+/, ''));
    // Guard against path traversal outside frontend/dist
    const safeTarget = candidate.startsWith(distDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : path.join(distDir, 'index.html');
    return net.fetch(pathToFileURL(safeTarget).toString());
  });
}

function setupPermissions() {
  const isTrustedLocalOrigin = (originUrl) => {
    if (!originUrl) return false;
    return (
      originUrl.startsWith('http://localhost:') ||
      originUrl.startsWith('http://127.0.0.1:') ||
      originUrl.startsWith('app://') ||
      originUrl.startsWith('file://')
    );
  };

  session.defaultSession.setPermissionCheckHandler((_wc, permission, requestingOrigin) => {
    if (permission === 'media' || permission === 'audioCapture') {
      return isTrustedLocalOrigin(requestingOrigin);
    }
    return false;
  });

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'media' || permission === 'audioCapture') {
      callback(isTrustedLocalOrigin(webContents.getURL()));
      return;
    }
    callback(false);
  });
}

async function loadWindowTarget(win, mode, section = null) {
  const params = new URLSearchParams();
  if (mode === 'overlay') params.set('mode', 'overlay');
  if (section) params.set('section', section);
  const query = params.toString() ? `?${params.toString()}` : '';

  if (IS_DEV) {
    await win.loadURL(`${DEV_URL}/${query}`);
    return;
  }

  const indexHtml = resolveFrontendIndex();
  if (!fs.existsSync(indexHtml)) {
    throw new Error(`Built frontend not found at ${indexHtml}. Run "npm run build:frontend" first.`);
  }
  await win.loadURL(`app://friday/index.html${query}`);
}

async function createOverlayWindow() {
  collapsedPosition = getSafeCollapsedPosition(config.overlayBounds, screen);

  overlayWindow = new BrowserWindow({
    width: COLLAPSED_SIZE.width,
    height: COLLAPSED_SIZE.height,
    x: collapsedPosition.x,
    y: collapsedPosition.y,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    focusable: false,
    show: false,
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  overlayWindow.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    setOverlayExpanded(false);
    overlayWindow.hide();
    broadcastState();
  });

  overlayWindow.once('ready-to-show', () => {
    if (config.assistantEnabled && config.overlayVisible) {
      overlayWindow.showInactive();
    }
  });

  overlayWindow.webContents.on('console-message', (event) => {
    if (event.level >= 2) {
      console.error(`[overlay:console:${event.level}] ${event.message} (${event.sourceId}:${event.lineNumber})`);
    }
  });

  overlayWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error(`[overlay:load-fail] ${code} ${desc} (${url})`);
  });

  await loadWindowTarget(overlayWindow, 'overlay');
}

async function openDashboardWindow(section = null) {
  if (!dashboardWindow || dashboardWindow.isDestroyed()) {
    dashboardWindow = new BrowserWindow({
      width: 1360,
      height: 860,
      minWidth: 980,
      minHeight: 680,
      backgroundColor: '#07080A',
      title: 'F.R.I.D.A.Y. — Desktop Command Center',
      autoHideMenuBar: true,
      show: false,
      icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
      webPreferences: {
        preload: PRELOAD_PATH,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    dashboardWindow.on('close', (event) => {
      if (isQuitting) return;
      event.preventDefault();
      dashboardWindow.hide();
    });

    dashboardWindow.once('ready-to-show', () => {
      dashboardWindow?.show();
    });

    await loadWindowTarget(dashboardWindow, 'dashboard', section);
  } else {
    if (dashboardWindow.isMinimized()) dashboardWindow.restore();
    dashboardWindow.show();
    dashboardWindow.focus();
  }

  if (section) {
    sendDashboardAction({ type: 'navigate-section', section });
  }
}

function setOverlayExpanded(expanded) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const next = Boolean(expanded);
  if (next === isExpanded && (!next || overlayWindow.isVisible())) {
    if (next) {
      overlayWindow.focus();
      sendOverlayAction({ type: 'focus-input' });
    }
    return;
  }

  isExpanded = next;

  if (next) {
    collapsedPosition = getSafeCollapsedPosition(collapsedPosition, screen);
    const expandedBounds = computeExpandedBounds(collapsedPosition, screen);
    overlayWindow.setFocusable(true);
    overlayWindow.setBounds(expandedBounds);
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    overlayWindow.show();
    overlayWindow.focus();
    config.overlayVisible = true;
    configStore.save(config);
    sendOverlayAction({ type: 'focus-input' });
  } else {
    if (overlayWindow.isFocused()) {
      overlayWindow.blur();
    }
    collapsedPosition = getSafeCollapsedPosition(collapsedPosition, screen);
    overlayWindow.setBounds({
      x: collapsedPosition.x,
      y: collapsedPosition.y,
      width: COLLAPSED_SIZE.width,
      height: COLLAPSED_SIZE.height,
    });
    overlayWindow.setFocusable(false);
    if (config.assistantEnabled && config.overlayVisible) {
      overlayWindow.showInactive();
    }
  }

  broadcastState();
}

function toggleOverlayVisibility() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (!config.assistantEnabled) {
    config.assistantEnabled = true;
    registerGlobalShortcuts();
  }

  if (overlayWindow.isVisible()) {
    setOverlayExpanded(false);
    overlayWindow.hide();
    config.overlayVisible = false;
  } else {
    config.overlayVisible = true;
    collapsedPosition = getSafeCollapsedPosition(collapsedPosition, screen);
    overlayWindow.setBounds({
      x: collapsedPosition.x,
      y: collapsedPosition.y,
      width: COLLAPSED_SIZE.width,
      height: COLLAPSED_SIZE.height,
    });
    overlayWindow.setFocusable(false);
    overlayWindow.showInactive();
  }
  configStore.save(config);
  broadcastState();
}

function activateVoiceFromDesktop() {
  if (!config.assistantEnabled) {
    config.assistantEnabled = true;
    registerGlobalShortcuts();
  }
  config.overlayVisible = true;
  configStore.save(config);
  setOverlayExpanded(true);
  sendOverlayAction({ type: 'activate-voice' });
}

function registerSingleShortcut(key, accelerator, handler) {
  const clean = String(accelerator || '').trim();
  if (!clean) {
    shortcutStatus[key] = { accelerator: '', ok: false, error: 'Shortcut is empty' };
    return;
  }
  try {
    const ok = globalShortcut.register(clean, handler);
    shortcutStatus[key] = {
      accelerator: clean,
      ok,
      error: ok ? null : `Could not register "${clean}" (already used by another app).`,
    };
  } catch (err) {
    shortcutStatus[key] = {
      accelerator: clean,
      ok: false,
      error: err instanceof Error ? err.message : `Invalid shortcut "${clean}"`,
    };
  }
}

function registerGlobalShortcuts() {
  globalShortcut.unregisterAll();

  if (!config.assistantEnabled) {
    shortcutStatus.toggleOverlay = {
      accelerator: config.shortcuts.toggleOverlay,
      ok: false,
      error: 'Desktop assistant is disabled',
    };
    shortcutStatus.activateVoice = {
      accelerator: config.shortcuts.activateVoice,
      ok: false,
      error: 'Desktop assistant is disabled',
    };
    return;
  }

  registerSingleShortcut('toggleOverlay', config.shortcuts.toggleOverlay, () => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    if (!overlayWindow.isVisible() || !isExpanded) {
      setOverlayExpanded(true);
    } else {
      setOverlayExpanded(false);
    }
  });

  registerSingleShortcut('activateVoice', config.shortcuts.activateVoice, () => {
    activateVoiceFromDesktop();
  });
}

function applyLaunchOnStartup(enabled) {
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      path: process.execPath,
      args: app.isPackaged ? [] : [app.getAppPath()],
    });
  } catch (err) {
    console.warn('Unable to update Windows startup item:', err.message);
  }
}

function refreshTrayMenu() {
  if (!tray || tray.isDestroyed()) return;
  const orbVisible = Boolean(overlayWindow && !overlayWindow.isDestroyed() && overlayWindow.isVisible());
  const backendStatus = backendManager?.getStatus()?.status || 'stopped';

  const menu = Menu.buildFromTemplate([
    {
      label: `FRIDAY v${app.getVersion()} (${backendStatus})`,
      enabled: false,
    },
    { type: 'separator' },
    {
      label: 'Open FRIDAY',
      click: () => setOverlayExpanded(true),
    },
    {
      label: orbVisible ? 'Hide Floating Orb' : 'Show Floating Orb',
      click: () => toggleOverlayVisibility(),
    },
    {
      label: 'Start Voice Input',
      click: () => activateVoiceFromDesktop(),
    },
    { type: 'separator' },
    {
      label: 'Open Full Dashboard',
      click: () => {
        void openDashboardWindow();
      },
    },
    {
      label: 'Settings',
      click: () => {
        void openDashboardWindow('settings');
      },
    },
    {
      label: 'Enable Desktop Assistant',
      type: 'checkbox',
      checked: Boolean(config?.assistantEnabled),
      click: (item) => {
        updateDesktopSettings({ assistantEnabled: item.checked });
      },
    },
    { type: 'separator' },
    {
      label: 'Quit FRIDAY',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
}

function createTray() {
  const iconFile = fs.existsSync(TRAY_ICON_PATH) ? TRAY_ICON_PATH : ICON_PATH;
  tray = new Tray(iconFile);
  tray.setToolTip('F.R.I.D.A.Y. — Desktop Assistant');
  tray.on('click', () => {
    if (!config.assistantEnabled) {
      updateDesktopSettings({ assistantEnabled: true, overlayVisible: true });
    }
    setOverlayExpanded(!isExpanded);
  });
  refreshTrayMenu();
}

function updateDesktopSettings(patch = {}) {
  if (!config) return getDesktopState();

  if (typeof patch.assistantEnabled === 'boolean') {
    config.assistantEnabled = patch.assistantEnabled;
    if (!config.assistantEnabled) {
      setOverlayExpanded(false);
      overlayWindow?.hide();
    } else if (config.overlayVisible) {
      overlayWindow?.showInactive();
    }
  }

  if (typeof patch.overlayVisible === 'boolean') {
    config.overlayVisible = patch.overlayVisible;
    if (config.overlayVisible && config.assistantEnabled) {
      collapsedPosition = getSafeCollapsedPosition(collapsedPosition, screen);
      overlayWindow?.setPosition(collapsedPosition.x, collapsedPosition.y);
      overlayWindow?.showInactive();
    } else if (!config.overlayVisible) {
      setOverlayExpanded(false);
      overlayWindow?.hide();
    }
  }

  if (typeof patch.launchOnStartup === 'boolean') {
    config.launchOnStartup = patch.launchOnStartup;
    applyLaunchOnStartup(config.launchOnStartup);
  }

  if (patch.shortcuts && typeof patch.shortcuts === 'object') {
    config.shortcuts = {
      toggleOverlay:
        typeof patch.shortcuts.toggleOverlay === 'string' && patch.shortcuts.toggleOverlay.trim()
          ? patch.shortcuts.toggleOverlay.trim()
          : config.shortcuts.toggleOverlay,
      activateVoice:
        typeof patch.shortcuts.activateVoice === 'string' && patch.shortcuts.activateVoice.trim()
          ? patch.shortcuts.activateVoice.trim()
          : config.shortcuts.activateVoice,
    };
  }

  registerGlobalShortcuts();
  configStore.save(config);
  broadcastState();
  return getDesktopState();
}

function registerIpcHandlers() {
  ipcMain.handle('friday:get-state', () => getDesktopState());

  ipcMain.handle('friday:set-expanded', (_e, expanded) => {
    setOverlayExpanded(Boolean(expanded));
    return getDesktopState();
  });

  ipcMain.handle('friday:hide-overlay', () => {
    setOverlayExpanded(false);
    overlayWindow?.hide();
    broadcastState();
    return getDesktopState();
  });

  ipcMain.handle('friday:show-orb', () => {
    config.assistantEnabled = true;
    config.overlayVisible = true;
    configStore.save(config);
    setOverlayExpanded(false);
    overlayWindow?.showInactive();
    registerGlobalShortcuts();
    broadcastState();
    return getDesktopState();
  });

  ipcMain.handle('friday:move-overlay-by', (_e, dx, dy) => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return getDesktopState();
    const [curX, curY] = overlayWindow.getPosition();
    const nextPos = getSafeCollapsedPosition(
      { x: curX + Math.round(Number(dx) || 0), y: curY + Math.round(Number(dy) || 0) },
      screen
    );
    overlayWindow.setPosition(nextPos.x, nextPos.y);
    if (!isExpanded) {
      collapsedPosition = nextPos;
      config.overlayBounds = nextPos;
      configStore.save(config);
    }
    return getDesktopState();
  });

  ipcMain.handle('friday:reset-overlay-position', () => {
    collapsedPosition = getSafeCollapsedPosition({ x: null, y: null }, screen);
    config.overlayBounds = collapsedPosition;
    configStore.save(config);
    if (overlayWindow && !overlayWindow.isDestroyed() && !isExpanded) {
      overlayWindow.setPosition(collapsedPosition.x, collapsedPosition.y);
    }
    broadcastState();
    return getDesktopState();
  });

  ipcMain.handle('friday:open-dashboard', async (_e, section) => {
    await openDashboardWindow(section || null);
    return getDesktopState();
  });

  ipcMain.handle('friday:update-settings', (_e, patch) => updateDesktopSettings(patch));

  ipcMain.handle('friday:restart-backend', async () => {
    await backendManager.restart();
    broadcastState();
    return getDesktopState();
  });

  ipcMain.handle('friday:emergency-stop', async () => {
    try {
      const url = `${backendManager.getStatus().backendUrl}/api/computer/emergency-stop`;
      await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    } catch {
      // Backend might be offline
    }
    sendOverlayAction({ type: 'emergency-stop' });
    sendDashboardAction({ type: 'emergency-stop' });
    return getDesktopState();
  });

  ipcMain.handle('friday:quit', () => {
    isQuitting = true;
    app.quit();
  });
}

if (gotSingleInstanceLock) {
  app.on('second-instance', () => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    if (!config.assistantEnabled) {
      updateDesktopSettings({ assistantEnabled: true, overlayVisible: true });
    }
    setOverlayExpanded(true);
  });

  app.whenReady().then(async () => {
    configStore = createConfigStore(app.getPath('userData'));
    config = configStore.load();

    setupRendererProtocol();
    setupPermissions();

    backendManager = createBackendManager({
      backendDir: resolveBackendDir(),
      userDataDir: app.getPath('userData'),
      port: Number(process.env.PORT || 5000),
      onStatusChange: () => broadcastState(),
    });

    registerIpcHandlers();
    createTray();
    registerGlobalShortcuts();

    try {
      await backendManager.start();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Backend failed to start.';
      console.error('Backend startup error:', message);
      dialog.showErrorBox(
        'FRIDAY Backend Notice',
        `FRIDAY could not start its local backend service cleanly:\n\n${message}\n\nYou can still open the overlay and retry from Settings.`
      );
    }

    await createOverlayWindow();

    // Keep orb safely inside monitor bounds if displays are connected/disconnected
    const clampVisible = () => {
      collapsedPosition = getSafeCollapsedPosition(collapsedPosition, screen);
      config.overlayBounds = collapsedPosition;
      configStore.save(config);
      if (overlayWindow && !overlayWindow.isDestroyed() && !isExpanded) {
        overlayWindow.setPosition(collapsedPosition.x, collapsedPosition.y);
      }
    };
    screen.on('display-metrics-changed', clampVisible);
    screen.on('display-removed', clampVisible);

    broadcastState();
  });

  app.on('window-all-closed', (e) => {
    // Keep persistent tray + shortcuts running even if all windows are hidden
    if (!isQuitting) e.preventDefault();
  });

  let cleanedUp = false;
  app.on('before-quit', async (event) => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    if (tray && !tray.isDestroyed()) {
      tray.destroy();
      tray = null;
    }
    if (!cleanedUp && backendManager) {
      event.preventDefault();
      cleanedUp = true;
      try {
        await backendManager.stop();
      } finally {
        app.quit();
      }
    }
  });
}
