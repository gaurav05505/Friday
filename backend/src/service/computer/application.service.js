import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import { pressKeys } from './keyboard.service.js';
import { createSecurityError } from './security.service.js';

const execFileAsync = promisify(execFile);

const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
const systemRoot = process.env.SystemRoot || 'C:\\Windows';

/**
 * Strict allowlist of Windows applications FRIDAY is permitted to launch.
 * Never executes arbitrary shell commands.
 */
export const REGISTERED_APPS = {
  notepad: {
    id: 'notepad',
    name: 'Notepad',
    aliases: ['notepad', 'note pad', 'text editor'],
    candidates: [path.join(systemRoot, 'System32', 'notepad.exe')],
    whereName: 'notepad.exe',
    args: [],
    focusDelayMs: 950,
    sensitive: false,
  },
  calculator: {
    id: 'calculator',
    name: 'Calculator',
    aliases: ['calculator', 'calc'],
    candidates: [path.join(systemRoot, 'System32', 'calc.exe')],
    whereName: 'calc.exe',
    args: [],
    focusDelayMs: 850,
    sensitive: false,
  },
  explorer: {
    id: 'explorer',
    name: 'File Explorer',
    aliases: ['explorer', 'file explorer', 'files', 'my computer', 'this pc'],
    candidates: [path.join(systemRoot, 'explorer.exe')],
    whereName: 'explorer.exe',
    args: [],
    focusDelayMs: 700,
    sensitive: false,
  },
  brave: {
    id: 'brave',
    name: 'Brave Browser',
    aliases: ['brave', 'brave browser'],
    candidates: [
      path.join(programFiles, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(programFilesX86, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
    ],
    whereName: 'brave.exe',
    args: [],
    focusDelayMs: 900,
    sensitive: false,
  },
  chrome: {
    id: 'chrome',
    name: 'Google Chrome',
    aliases: ['chrome', 'google chrome'],
    candidates: [
      path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ],
    whereName: 'chrome.exe',
    args: [],
    focusDelayMs: 1100,
    sensitive: false,
  },
  edge: {
    id: 'edge',
    name: 'Microsoft Edge',
    aliases: ['edge', 'microsoft edge', 'msedge'],
    candidates: [
      path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    ],
    whereName: 'msedge.exe',
    args: [],
    focusDelayMs: 1000,
    sensitive: false,
  },
  vscode: {
    id: 'vscode',
    name: 'Visual Studio Code',
    aliases: ['vscode', 'vs code', 'visual studio code', 'code'],
    candidates: [
      path.join(localAppData, 'Programs', 'Microsoft VS Code', 'Code.exe'),
      path.join(programFiles, 'Microsoft VS Code', 'Code.exe'),
      path.join(programFilesX86, 'Microsoft VS Code', 'Code.exe'),
    ],
    whereName: 'code.cmd',
    args: [],
    focusDelayMs: 1300,
    sensitive: false,
  },
  paint: {
    id: 'paint',
    name: 'Paint',
    aliases: ['paint', 'mspaint', 'ms paint'],
    candidates: [
      path.join(systemRoot, 'System32', 'mspaint.exe'),
      path.join(localAppData, 'Microsoft', 'WindowsApps', 'mspaint.exe'),
    ],
    whereName: 'mspaint.exe',
    args: [],
    focusDelayMs: 800,
    sensitive: false,
  },
  terminal: {
    id: 'terminal',
    name: 'Windows Terminal',
    aliases: ['terminal', 'windows terminal', 'command prompt', 'cmd'],
    candidates: [
      path.join(localAppData, 'Microsoft', 'WindowsApps', 'wt.exe'),
      path.join(systemRoot, 'System32', 'cmd.exe'),
    ],
    whereName: 'wt.exe',
    args: [],
    focusDelayMs: 800,
    sensitive: true,
  },
  task_manager: {
    id: 'task_manager',
    name: 'Task Manager',
    aliases: ['task manager', 'taskmgr', 'task_manager'],
    candidates: [path.join(systemRoot, 'System32', 'taskmgr.exe')],
    whereName: 'taskmgr.exe',
    args: [],
    focusDelayMs: 800,
    sensitive: true,
  },
};

const BLOCKED_FILE_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.ps1',
  '.vbs',
  '.vbe',
  '.js',
  '.jse',
  '.wsf',
  '.msi',
  '.scr',
  '.com',
  '.pif',
]);

export function listRegisteredApps() {
  return Object.values(REGISTERED_APPS).map((app) => ({
    id: app.id,
    name: app.name,
    aliases: app.aliases,
    sensitive: app.sensitive,
  }));
}

export function resolveRegisteredApp(appQuery) {
  if (!appQuery || typeof appQuery !== 'string') return null;
  const normalized = appQuery.toLowerCase().trim();
  if (!normalized) return null;

  return (
    Object.values(REGISTERED_APPS).find(
      (entry) => entry.id === normalized || entry.aliases.includes(normalized)
    ) || null
  );
}

async function resolveExecutablePath(appEntry) {
  for (const candidate of appEntry.candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  if (appEntry.whereName) {
    try {
      const { stdout } = await execFileAsync('where.exe', [appEntry.whereName], {
        timeout: 3000,
      });
      const firstLine = stdout
        .split(/\r?\n/)
        .map((s) => s.trim())
        .find(Boolean);
      if (firstLine && fs.existsSync(firstLine)) {
        return firstLine;
      }
    } catch {
      // Binary not on PATH
    }
  }

  return null;
}

function launchExecutable(exePath, args = []) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const isCmdScript = exePath.toLowerCase().endsWith('.cmd');

    const child = isCmdScript
      ? spawn(path.join(systemRoot, 'System32', 'cmd.exe'), ['/c', exePath, ...args], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        })
      : spawn(exePath, args, {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.unref();
      resolve({ pid: child.pid ?? null });
    }, 350);

    child.once('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    child.once('exit', (code) => {
      if (settled) return;
      // Note: UWP / single-instance launchers (calc.exe, chrome.exe, code.cmd) may exit 0 cleanly after handoff
      if (code !== null && code !== 0) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Process exited immediately with code ${code}`));
      }
    });
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Launches a registered Windows application from the allowlist.
 */
export async function openApplication({ app, targetPath, newDocument = false } = {}) {
  if (process.platform !== 'win32') {
    throw createSecurityError('Windows application launching is only supported on Windows.', 400);
  }

  if (targetPath) {
    return openSafePath(targetPath);
  }

  const entry = resolveRegisteredApp(app);
  if (!entry) {
    throw createSecurityError(
      `Application "${app || ''}" is not in the registered allowlist. Supported: ${Object.values(
        REGISTERED_APPS
      )
        .map((a) => a.name)
        .join(', ')}.`,
      400,
      'APP_NOT_ALLOWLISTED'
    );
  }

  const exePath = await resolveExecutablePath(entry);
  if (!exePath) {
    throw createSecurityError(
      `${entry.name} is not installed or its executable could not be found on this PC.`,
      404,
      'APP_NOT_INSTALLED'
    );
  }

  try {
    const proc = await launchExecutable(exePath, entry.args);
    await wait(entry.focusDelayMs);

    if (newDocument && (entry.id === 'notepad' || entry.id === 'vscode')) {
      await pressKeys({ keys: ['ctrl', 'n'] });
      await wait(350);
    }

    return {
      ok: true,
      appId: entry.id,
      appName: entry.name,
      executable: exePath,
      pid: proc.pid,
      newDocument: Boolean(newDocument),
      message: `Launched ${entry.name}${newDocument ? ' with a new document' : ''}.`,
    };
  } catch (err) {
    throw createSecurityError(
      `Failed to launch ${entry.name}: ${err.message}`,
      500,
      'APP_LAUNCH_FAILED'
    );
  }
}

/**
 * Opens an existing folder or safe non-executable file in Windows File Explorer.
 */
export async function openSafePath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') {
    throw createSecurityError('Target path must be a non-empty string.', 400, 'INVALID_PATH');
  }

  // Expand ~ or %USERPROFILE%
  let expanded = rawPath.trim();
  if (expanded === '~' || expanded.startsWith('~/') || expanded.startsWith('~\\')) {
    expanded = path.join(os.homedir(), expanded.slice(1));
  }

  const resolved = path.resolve(expanded);
  if (!fs.existsSync(resolved)) {
    throw createSecurityError(`Path does not exist: ${resolved}`, 404, 'PATH_NOT_FOUND');
  }

  const stat = fs.statSync(resolved);
  if (stat.isFile()) {
    const ext = path.extname(resolved).toLowerCase();
    if (BLOCKED_FILE_EXTENSIONS.has(ext)) {
      throw createSecurityError(
        `Opening executable or script files (${ext}) via openPath is blocked for security.`,
        403,
        'BLOCKED_FILE_TYPE'
      );
    }
  }

  const explorerExe = path.join(systemRoot, 'explorer.exe');
  await launchExecutable(explorerExe, [resolved]);
  await wait(600);

  return {
    ok: true,
    appId: 'explorer',
    appName: 'File Explorer',
    targetPath: resolved,
    message: `Opened ${resolved} in File Explorer.`,
  };
}

async function isProcessRunning(imageName) {
  try {
    const { stdout } = await execFileAsync(
      path.join(systemRoot, 'System32', 'tasklist.exe'),
      ['/FI', `IMAGENAME eq ${imageName}`, '/NH'],
      { timeout: 2500 }
    );
    return stdout.toLowerCase().includes(imageName.toLowerCase());
  } catch {
    return false;
  }
}

async function focusProcessWindow(processName) {
  if (!/^[a-z0-9_.-]+$/i.test(processName)) return;
  const ps = [
    `try {`,
    `  $ws = New-Object -ComObject WScript.Shell;`,
    `  $p = Get-Process -Name '${processName}' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1;`,
    `  if ($p) {`,
    `    Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);' -Name Win32F -Namespace TempF -ErrorAction SilentlyContinue;`,
    `    [void][TempF.Win32F]::ShowWindowAsync($p.MainWindowHandle, 9);`,
    `    [void][TempF.Win32F]::SetForegroundWindow($p.MainWindowHandle);`,
    `    [void]$ws.AppActivate($p.Id);`,
    `  }`,
    `} catch {}`,
  ].join(' ');
  try {
    const encoded = Buffer.from(ps, 'utf16le').toString('base64');
    await execFileAsync(
      path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-EncodedCommand', encoded],
      { timeout: 3000 }
    );
  } catch {
    // Non-fatal focus hint
  }
}

/**
 * Opens an http/https URL as a tab in the active browser (preferring Brave when running or installed).
 */
export async function openWebsiteUrl({ url, title, preferBrave = true } = {}) {
  if (process.platform !== 'win32') {
    throw createSecurityError('Browser URL opening is only supported on Windows.', 400);
  }

  let candidate = String(url || '').trim();
  if (!candidate) {
    throw createSecurityError('URL is required.', 400, 'INVALID_URL');
  }
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate) && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw createSecurityError(`Invalid URL: "${url}"`, 400, 'INVALID_URL');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw createSecurityError(
      `Unsupported URL protocol "${parsed.protocol}". Only http and https URLs are allowed.`,
      400,
      'UNSAFE_URL_PROTOCOL'
    );
  }

  const browserOrder = preferBrave ? ['brave', 'edge', 'chrome'] : ['chrome', 'brave', 'edge'];
  let selectedEntry = null;
  let selectedExe = null;

  // Prefer a browser that is already running (Brave checked first)
  for (const id of browserOrder) {
    const entry = REGISTERED_APPS[id];
    if (!entry) continue;
    const running = await isProcessRunning(`${id === 'edge' ? 'msedge' : id}.exe`);
    if (running) {
      const exe = await resolveExecutablePath(entry);
      if (exe) {
        selectedEntry = entry;
        selectedExe = exe;
        break;
      }
    }
  }

  // Otherwise pick the first installed browser in preference order
  if (!selectedExe) {
    for (const id of browserOrder) {
      const entry = REGISTERED_APPS[id];
      if (!entry) continue;
      const exe = await resolveExecutablePath(entry);
      if (exe) {
        selectedEntry = entry;
        selectedExe = exe;
        break;
      }
    }
  }

  const displayName = (title && String(title).trim()) || parsed.hostname;
  const targetUrl = parsed.toString();

  if (selectedExe && selectedEntry) {
    await launchExecutable(selectedExe, [targetUrl]);
    await wait(1200);
    await focusProcessWindow(selectedEntry.id === 'edge' ? 'msedge' : selectedEntry.id);
    await wait(600);
    return {
      ok: true,
      url: targetUrl,
      title: displayName,
      browserId: selectedEntry.id,
      browserName: selectedEntry.name,
      message: `Opened ${displayName} in ${selectedEntry.name}.`,
    };
  }

  // Fallback to default OS URL handler when no allowlisted browser path is found
  const explorerExe = path.join(systemRoot, 'explorer.exe');
  await launchExecutable(explorerExe, [targetUrl]);
  await wait(1600);

  return {
    ok: true,
    url: targetUrl,
    title: displayName,
    browserId: 'default',
    browserName: 'Default Browser',
    message: `Opened ${displayName} in your default browser.`,
  };
}
