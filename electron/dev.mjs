import { execFile, spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import electronBinary from 'electron';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const VITE_URL = 'http://localhost:5173';

async function waitForVite(timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(VITE_URL);
      if (res.ok) return;
    } catch {
      // Vite starting up
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Vite dev server did not become ready on ${VITE_URL}`);
}

function killTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => {});
  } else {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      // ignore
    }
  }
}

let viteProc = null;

async function isViteRunning() {
  try {
    const res = await fetch(VITE_URL);
    return res.ok;
  } catch {
    return false;
  }
}

let electronProc = null;

function shutdown() {
  if (electronProc?.pid) killTree(electronProc.pid);
  if (viteProc?.pid) killTree(viteProc.pid);
}

process.on('SIGINT', () => {
  shutdown();
  process.exit(0);
});
process.on('SIGTERM', () => {
  shutdown();
  process.exit(0);
});

try {
  if (!(await isViteRunning())) {
    const viteBin = path.join(ROOT_DIR, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js');
    viteProc = spawn(process.execPath, [viteBin], {
      cwd: path.join(ROOT_DIR, 'frontend'),
      stdio: 'inherit',
    });
    await waitForVite();
  }

  const electronEnv = {
    ...process.env,
    FRIDAY_DEV: '1',
    FRIDAY_VITE_URL: VITE_URL,
  };
  delete electronEnv.ELECTRON_RUN_AS_NODE;

  electronProc = spawn(String(electronBinary), ['.'], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: electronEnv,
  });

  electronProc.once('exit', (code) => {
    if (viteProc?.pid) killTree(viteProc.pid);
    process.exit(code ?? 0);
  });
} catch (err) {
  console.error('Failed to start FRIDAY Electron dev mode:', err.message);
  shutdown();
  process.exit(1);
}
