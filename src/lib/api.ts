import JSZip from 'jszip';
import type {
  BackendFileDetail,
  BackendFileMeta,
  HealthResponse,
  ModelMetrics,
  PredictionResponse,
} from '../types/digit';

const STORAGE_KEY = 'digitvision_flask_api_url';

export function getSavedCustomApiUrl(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveCustomApiUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (!cleaned) {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    return '';
  }
  const parsed = new URL(cleaned);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('API URL must begin with http:// or https://');
  }
  const normalized = parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
  try {
    localStorage.setItem(STORAGE_KEY, normalized);
  } catch {
    // ignore storage errors
  }
  return normalized;
}

function buildApiUrl(endpoint: string, customBaseUrl: string): string {
  const base = customBaseUrl.trim().replace(/\/+$/, '');
  if (!base) {
    return endpoint; // Proxied through Express server.ts -> FLASK_API_URL
  }
  return `${base}${endpoint}`;
}

export async function checkBackendHealth(customBaseUrl: string): Promise<HealthResponse> {
  const url = buildApiUrl('/api/health', customBaseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    const data = (await res.json().catch(() => ({}))) as HealthResponse;
    if (!res.ok) {
      return {
        connected: false,
        model_loaded: false,
        error: data.error || 'Python Flask backend is not reachable.',
        hint: data.hint || 'Start backend/app.py locally or verify your Flask API URL.',
        target: data.target || (customBaseUrl || 'http://127.0.0.1:5000 (via server proxy)'),
      };
    }
    return {
      ...data,
      connected: true,
      target: customBaseUrl || 'Server proxy (/api)',
    };
  } catch {
    return {
      connected: false,
      model_loaded: false,
      error: customBaseUrl
        ? `Could not reach ${customBaseUrl}/api/health.`
        : 'Python Flask backend is not reachable.',
      hint: 'Ensure backend/app.py is running and CORS allows this origin.',
      target: customBaseUrl || 'http://127.0.0.1:5000 (via server proxy)',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function predictDigitImage(
  imageDataUrl: string,
  customBaseUrl: string
): Promise<PredictionResponse> {
  const url = buildApiUrl('/api/predict', customBaseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: imageDataUrl }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Prediction request failed (HTTP ${res.status}).`);
    }
    return data as PredictionResponse;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Prediction request timed out. Confirm the Flask server is responsive.');
    }
    if (err instanceof TypeError) {
      throw new Error(
        'Cannot connect to the Python Flask backend. Start it locally with "python backend/app.py" or configure your API URL in Python Setup.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchModelMetrics(customBaseUrl: string): Promise<{
  metrics: ModelMetrics | null;
  error: string | null;
  status: number;
}> {
  const url = buildApiUrl('/api/metrics', customBaseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        metrics: null,
        error: data.error || 'Model evaluation metrics are unavailable.',
        status: res.status,
      };
    }
    return { metrics: data as ModelMetrics, error: null, status: res.status };
  } catch {
    return {
      metrics: null,
      error: 'Python Flask backend is not reachable to fetch evaluation metrics.',
      status: 503,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchBackendFileList(): Promise<{
  files: BackendFileMeta[];
  flaskTarget: string;
}> {
  const res = await fetch('/api/backend-files');
  if (!res.ok) {
    throw new Error('Could not load backend file listing.');
  }
  return res.json();
}

export async function fetchBackendFileContent(fileId: string): Promise<BackendFileDetail> {
  const res = await fetch(`/api/backend-files/${encodeURIComponent(fileId)}`);
  if (!res.ok) {
    throw new Error(`Could not load source file "${fileId}".`);
  }
  return res.json();
}

export async function downloadBackendZip(): Promise<void> {
  const { files } = await fetchBackendFileList();
  const zip = new JSZip();

  await Promise.all(
    files
      .filter((f) => f.exists)
      .map(async (meta) => {
        const detail = await fetchBackendFileContent(meta.id);
        zip.file(meta.archivePath, detail.content);
      })
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'DigitVision-AI-Backend.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
