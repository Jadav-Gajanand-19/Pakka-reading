import type {
  BuddyCheckRequest,
  BuddyCheckResponse,
  DashboardSummary,
  HealthResponse,
  MonitorRecord,
  ReadingRecord,
  SamplesResponse,
  VerifyReadingRequest,
  VerifyReadingResponse,
  VisionExtraction,
} from '../types';

const API_BASE = '/api';
const DEFAULT_TIMEOUT_MS = 12_000;

async function request<T>(path: string, init?: RequestInit & { timeoutMs?: number }): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = init?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  // Chain external signal if caller provided one
  if (init?.signal) {
    if (init.signal.aborted) controller.abort();
    else init.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(init?.headers ?? {}),
      },
    });

    if (!res.ok) {
      let detail = `${res.status} ${res.statusText}`;
      try {
        const errBody = await res.json();
        detail = errBody.detail || errBody.message || detail;
      } catch {
        // keep default detail
      }
      throw new Error(detail);
    }

    return (await res.json()) as Promise<T>;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out. Please retry.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export const api = {
  getHealth: () => request<HealthResponse>('/health'),

  getMonitors: () => request<MonitorRecord[]>('/monitors'),

  getSamples: () => request<SamplesResponse>('/samples'),

  extractVision: (payload: { file?: File; sampleId?: string }) => {
    const form = new FormData();
    if (payload.file) {
      form.append('file', payload.file);
    } else if (payload.sampleId) {
      form.append('sample_id', payload.sampleId);
    }
    return request<VisionExtraction>('/vision/extract', {
      method: 'POST',
      body: form,
    });
  },

  verifyReading: (payload: VerifyReadingRequest) =>
    request<VerifyReadingResponse>('/readings/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getReadings: () => request<ReadingRecord[]>('/readings'),

  runBuddyCheck: (payload: BuddyCheckRequest) =>
    request<BuddyCheckResponse>('/buddy-check', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDashboard: () => request<DashboardSummary>('/dashboard'),

  resetDemo: () =>
    request<{ status: string; message: string }>('/demo/reset', {
      method: 'POST',
    }),
};
