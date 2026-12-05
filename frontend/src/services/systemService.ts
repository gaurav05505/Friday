import type { SystemSnapshot } from '../types/friday';

interface PerformanceMemory {
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
}

interface PerformanceWithMemory extends Performance {
  memory?: PerformanceMemory;
}

export interface ISystemService {
  getSnapshot(uptimeSeconds: number): Promise<SystemSnapshot>;
}

let cachedCpu = 24;
let cachedMockRam = 11.4;

/**
 * Browser-safe system telemetry adapter.
 * Uses performance.memory when available in Chromium; otherwise clearly provides mocked telemetry.
 * Replace getSnapshot() with a real backend / IPC call later.
 */
export const systemService: ISystemService = {
  async getSnapshot(uptimeSeconds: number): Promise<SystemSnapshot> {
    const perf = performance as PerformanceWithMemory;
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
    const platform =
      typeof navigator !== 'undefined' ? navigator.platform || 'Desktop Web' : 'Desktop Web';

    // Gentle organic drift for simulated metrics
    cachedCpu = Math.max(8, Math.min(78, Math.round(cachedCpu + (Math.random() * 8 - 4))));

    let ramUsedGb = 11.4;
    let ramTotalGb = 32;
    let ramPercent = 36;
    let isMockRam = true;

    if (perf?.memory && perf.memory.jsHeapSizeLimit > 0) {
      // Chromium exposes JS heap memory; convert to readable MB/GB ratio while noting browser scope
      const usedMb = perf.memory.usedJSHeapSize / (1024 * 1024);
      const limitMb = perf.memory.jsHeapSizeLimit / (1024 * 1024);
      ramUsedGb = Number((usedMb / 1024).toFixed(2));
      ramTotalGb = Number((limitMb / 1024).toFixed(1));
      ramPercent = Math.max(4, Math.min(95, Math.round((usedMb / limitMb) * 100)));
      isMockRam = false;
    } else {
      cachedMockRam = Number(
        Math.max(8.2, Math.min(22.8, cachedMockRam + (Math.random() * 0.6 - 0.3))).toFixed(1)
      );
      ramUsedGb = cachedMockRam;
      ramTotalGb = 32;
      ramPercent = Math.round((ramUsedGb / ramTotalGb) * 100);
    }

    return {
      isMockRam,
      ramUsedGb,
      ramTotalGb,
      ramPercent,
      cpuPercent: cachedCpu,
      cpuCores: cores,
      batteryPercent: 86,
      batteryCharging: true,
      uptimeMinutes: Math.floor(uptimeSeconds / 60),
      browserPlatform: platform,
    };
  },
};
