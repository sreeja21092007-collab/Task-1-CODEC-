import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname);
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Strict server-configured Flask backend URL (never accepted from client query/body to prevent SSRF).
const FLASK_API_URL = (process.env.FLASK_API_URL || 'http://127.0.0.1:5000').replace(/\/+$/, '');

// Strict allowlist of downloadable project files for the Python Setup view and .zip export.
interface BackendFileSpec {
  id: string;
  label: string;
  archivePath: string;
  language: string;
  description: string;
  absolutePath: string;
}

const BACKEND_FILES: BackendFileSpec[] = [
  {
    id: 'train_model.py',
    label: 'backend/train_model.py',
    archivePath: 'backend/train_model.py',
    language: 'python',
    description: 'Keras CNN definition, MNIST training pipeline, evaluation, and digit_model.keras export.',
    absolutePath: path.resolve(ROOT_DIR, 'backend', 'train_model.py'),
  },
  {
    id: 'app.py',
    label: 'backend/app.py',
    archivePath: 'backend/app.py',
    language: 'python',
    description: 'Flask REST API serving /api/health, /api/predict, /api/metrics, and /api/model-info.',
    absolutePath: path.resolve(ROOT_DIR, 'backend', 'app.py'),
  },
  {
    id: 'preprocessing.py',
    label: 'backend/preprocessing.py',
    archivePath: 'backend/preprocessing.py',
    language: 'python',
    description: 'Grayscale conversion, auto-polarity inversion, bbox crop, 20x20 resize, and center-of-mass framing.',
    absolutePath: path.resolve(ROOT_DIR, 'backend', 'preprocessing.py'),
  },
  {
    id: 'test_api.py',
    label: 'backend/test_api.py',
    archivePath: 'backend/test_api.py',
    language: 'python',
    description: 'Pytest suite covering preprocessing invariants, API contracts, and edge cases.',
    absolutePath: path.resolve(ROOT_DIR, 'backend', 'test_api.py'),
  },
  {
    id: 'requirements.txt',
    label: 'backend/requirements.txt',
    archivePath: 'backend/requirements.txt',
    language: 'text',
    description: 'Python dependency specification (TensorFlow, Flask, NumPy, Pillow, scikit-learn, pytest).',
    absolutePath: path.resolve(ROOT_DIR, 'backend', 'requirements.txt'),
  },
  {
    id: 'README.md',
    label: 'README.md',
    archivePath: 'README.md',
    language: 'markdown',
    description: 'Setup instructions, CNN architecture notes, API docs, and sample test cases.',
    absolutePath: path.resolve(ROOT_DIR, 'README.md'),
  },
];

const BACKEND_FILE_MAP = new Map<string, BackendFileSpec>(
  BACKEND_FILES.map((file) => [file.id, file])
);

function isInsideRoot(targetPath: string): boolean {
  const normalized = path.resolve(targetPath);
  return normalized.startsWith(ROOT_DIR + path.sep);
}

async function proxyToFlask(
  endpoint: string,
  options: RequestInit,
  res: Response,
  timeoutMs = 8000
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstream = await fetch(`${FLASK_API_URL}${endpoint}`, {
      ...options,
      signal: controller.signal,
    });
    const contentType = upstream.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await upstream.json();
      res.status(upstream.status).json(data);
    } else {
      const text = await upstream.text();
      res.status(upstream.status).json({ error: text.slice(0, 400) || 'Unexpected response from Flask API.' });
    }
  } catch {
    res.status(503).json({
      connected: false,
      error: 'Python Flask backend is not reachable at the configured address.',
      hint: 'Run "python backend/train_model.py" followed by "python backend/app.py" locally, or enter a reachable Flask API URL in Python Setup.',
      target: FLASK_API_URL,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '7mb' }));

  // Serve safe metadata list of Python backend source files
  app.get('/api/backend-files', (_req: Request, res: Response) => {
    const files = BACKEND_FILES.map((file) => {
      let exists = false;
      let sizeBytes = 0;
      if (isInsideRoot(file.absolutePath) && fs.existsSync(file.absolutePath)) {
        exists = true;
        sizeBytes = fs.statSync(file.absolutePath).size;
      }
      return {
        id: file.id,
        label: file.label,
        archivePath: file.archivePath,
        language: file.language,
        description: file.description,
        exists,
        sizeBytes,
      };
    });
    res.json({ files, flaskTarget: FLASK_API_URL });
  });

  // Serve raw contents of an allowlisted backend file
  app.get('/api/backend-files/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const spec = BACKEND_FILE_MAP.get(id);
    if (!spec || !isInsideRoot(spec.absolutePath) || !fs.existsSync(spec.absolutePath)) {
      res.status(404).json({ error: 'Requested file not found.' });
      return;
    }
    const content = fs.readFileSync(spec.absolutePath, 'utf-8');
    res.json({
      id: spec.id,
      label: spec.label,
      archivePath: spec.archivePath,
      language: spec.language,
      description: spec.description,
      content,
    });
  });

  // Proxy Flask API endpoints safely to server-configured FLASK_API_URL
  app.get('/api/health', async (_req: Request, res: Response) => {
    await proxyToFlask('/api/health', { method: 'GET' }, res, 2500);
  });

  app.get('/api/metrics', async (_req: Request, res: Response) => {
    await proxyToFlask('/api/metrics', { method: 'GET' }, res, 4000);
  });

  app.get('/api/model-info', async (_req: Request, res: Response) => {
    await proxyToFlask('/api/model-info', { method: 'GET' }, res, 4000);
  });

  app.post('/api/predict', async (req: Request, res: Response) => {
    const image = typeof req.body?.image === 'string' ? req.body.image : '';
    if (!image) {
      res.status(400).json({ error: 'Missing image data payload.' });
      return;
    }
    await proxyToFlask(
      '/api/predict',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image }),
      },
      res,
      10000
    );
  });

  // Return 404 JSON for any unknown /api route
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DigitVision AI server listening on http://localhost:${PORT}`);
    console.log(`Flask API proxy target: ${FLASK_API_URL}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DigitVision AI server:', err);
  process.exit(1);
});
