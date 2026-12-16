import type {
  VisionAnalyzeResult,
  VisionLocateResult,
  VisionStatusResult,
} from '../types/friday';

const VISION_API_BASE = import.meta.env.DEV
  ? '/api/vision'
  : 'http://localhost:5000/api/vision';

async function postVision<T>(endpoint: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${VISION_API_BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok && res.status !== 409) {
    throw new Error(
      (typeof data.error === 'string' && data.error) || `Vision request failed (${res.status})`
    );
  }
  return data as T;
}

export const visionService = {
  async getStatus(): Promise<VisionStatusResult | null> {
    try {
      const res = await fetch(`${VISION_API_BASE}/status`);
      if (!res.ok) return null;
      return (await res.json()) as VisionStatusResult;
    } catch {
      return null;
    }
  },

  async analyze(options: {
    focus?: string;
    maxElements?: number;
    includeScreenshot?: boolean;
  } = {}): Promise<VisionAnalyzeResult> {
    return postVision<VisionAnalyzeResult>('/analyze', options);
  },

  async locate(options: {
    query: string;
    includeScreenshot?: boolean;
  }): Promise<VisionLocateResult> {
    return postVision<VisionLocateResult>('/locate', options);
  },

  async describe(options: {
    question?: string;
    includeScreenshot?: boolean;
  } = {}): Promise<{
    ok: boolean;
    description: string;
    screenWidth: number;
    screenHeight: number;
  }> {
    return postVision('/describe', options);
  },

  async clickElement(options: {
    query: string;
    button?: 'left' | 'right' | 'middle';
    doubleClick?: boolean;
  }): Promise<Record<string, unknown>> {
    return postVision('/click-element', options);
  },
};
