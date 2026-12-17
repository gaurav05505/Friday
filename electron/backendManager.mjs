import fs from 'fs';
import path from 'path';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export function createBackendManager({
  backendDir,
  userDataDir,
  port = 5000,
  onStatusChange,
}) {
  const baseUrl = `http://127.0.0.1:${port}`;
  const pidFile = path.join(userDataDir, 'backend.pid');

  let child = null;
  let mode = 'stopped'; // 'stopped' | 'starting' | 'owned' | 'external' | 'error'
  let lastError = null;
  let healthTimer = null;

  function getStatus() {
    return {
      status: mode,
      backendUrl: baseUrl,
      port,
      pid: child?.pid ?? null,
      error: lastError,
    };
  }

  function notify() {
    onStatusChange?.(getStatus());
  }

  async function checkHealth(timeoutMs = 1500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${baseUrl}/api/health`, { signal: controller.signal });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.ok ? data : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function writePidLock(pid) {
    try {
      fs.mkdirSync(path.dirname(pidFile), { recursive: true });
      fs.writeFileSync(pidFile, String(pid), 'utf8');
    } catch {
      // Non-fatal
    }
  }

  function clearPidLock() {
    try {
      if (fs.existsSync(pidFile)) fs.unlinkSync(pidFile);
    } catch {
      // Non-fatal
    }
  }

  function resolveNodeCommand() {
    const entryScript = path.join(backendDir, 'server.js');
    if (!fs.existsSync(entryScript)) {
      throw new Error(`Backend entry point not found at ${entryScript}`);
    }

    // In packaged Electron apps, process.execPath runs Node cleanly with ELECTRON_RUN_AS_NODE=1
    // so the user does not need a separate global Node.js runtime, unless system node is preferred in dev.
    const isElectronExe = path.basename(process.execPath).toLowerCase().includes('electron');
    const useSystemNode = isElectronExe && fs.existsSync(path.join(backendDir, '..', 'package.json'));

    if (useSystemNode) {
      return {
        command: 'node',
        args: [entryScript],
        env: { ...process.env },
      };
    }

    return {
      command: process.execPath,
      args: [entryScript],
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    };
  }

  async function waitForHealth(maxWaitMs = 35000) {
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      if (mode === 'error') {
        throw new Error(lastError || 'Backend exited before becoming healthy.');
      }
      const health = await checkHealth(1200);
      if (health) return health;
      await new Promise((r) => setTimeout(r, 350));
    }
    throw new Error(`FRIDAY backend did not become healthy on ${baseUrl} within ${Math.round(maxWaitMs / 1000)}s.`);
  }

  async function start() {
    lastError = null;
    const existing = await checkHealth(1200);
    if (existing) {
      mode = 'external';
      notify();
      startHealthPolling();
      return getStatus();
    }

    // Clean up stale pid file if previous run crashed
    clearPidLock();
    mode = 'starting';
    notify();

    try {
      const { command, args, env } = resolveNodeCommand();
      env.PORT = String(port);
      env.FRIDAY_DATA_DIR = userDataDir;

      const spawned = spawn(command, args, {
        cwd: backendDir,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });

      child = spawned;
      if (spawned.pid) writePidLock(spawned.pid);

      let recentStderr = '';
      spawned.stdout?.on('data', (chunk) => {
        const line = chunk.toString().trim();
        if (line) console.log(`[backend] ${line}`);
      });
      spawned.stderr?.on('data', (chunk) => {
        const line = chunk.toString().trim();
        if (line) {
          recentStderr = line.slice(-500);
          console.error(`[backend:err] ${line}`);
        }
      });

      spawned.once('error', (err) => {
        lastError = `Failed to launch backend: ${err.message}`;
        mode = 'error';
        child = null;
        clearPidLock();
        notify();
      });

      spawned.once('exit', (code, signal) => {
        if (child === spawned) {
          child = null;
          clearPidLock();
          if (mode === 'starting' || (mode === 'owned' && code !== 0 && code !== null)) {
            lastError = recentStderr || `Backend exited unexpectedly (code=${code ?? signal}).`;
            mode = 'error';
            notify();
          } else if (mode !== 'error') {
            mode = 'stopped';
            notify();
          }
        }
      });

      await waitForHealth();
      mode = 'owned';
      notify();
      startHealthPolling();
      return getStatus();
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Backend startup failed.';
      mode = 'error';
      notify();
      await stop();
      throw err;
    }
  }

  function startHealthPolling() {
    if (healthTimer) clearInterval(healthTimer);
    healthTimer = setInterval(async () => {
      if (mode !== 'owned' && mode !== 'external') return;
      const health = await checkHealth(1500);
      if (!health && mode === 'external') {
        mode = 'stopped';
        lastError = 'External backend connection lost.';
        notify();
      }
    }, 10000);
    healthTimer.unref?.();
  }

  async function stop() {
    if (healthTimer) {
      clearInterval(healthTimer);
      healthTimer = null;
    }

    const proc = child;
    child = null;
    clearPidLock();

    if (!proc) {
      if (mode === 'external') mode = 'stopped';
      return;
    }

    const pid = proc.pid;
    mode = 'stopped';
    notify();

    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      proc.once('exit', finish);
      try {
        proc.kill('SIGTERM');
      } catch {
        finish();
        return;
      }

      setTimeout(async () => {
        if (settled) return;
        if (process.platform === 'win32' && pid) {
          try {
            await execFileAsync('taskkill', ['/PID', String(pid), '/T', '/F'], {
              timeout: 3000,
              windowsHide: true,
            });
          } catch {
            // Process already exited
          }
        } else {
          try {
            proc.kill('SIGKILL');
          } catch {
            // Already gone
          }
        }
        finish();
      }, 2200).unref?.();
    });
  }

  async function restart() {
    await stop();
    return start();
  }

  return {
    getStatus,
    checkHealth,
    start,
    stop,
    restart,
  };
}
