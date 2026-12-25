import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  fetchBackendFileContent,
  fetchBackendFileList,
  saveCustomApiUrl,
} from '../lib/api';
import type { BackendFileDetail, BackendFileMeta, HealthResponse } from '../types/digit';

interface BackendSetupViewProps {
  customApiUrl: string;
  onApiUrlChange: (url: string) => void;
  health: HealthResponse | null;
  checkingHealth: boolean;
  onTestConnection: () => void;
  onDownloadBackend: () => void;
  downloading: boolean;
}

const SETUP_COMMANDS = [
  {
    step: '1. Create virtual environment & install dependencies',
    cmd: 'python3 -m venv .venv && source .venv/bin/activate && pip install -r backend/requirements.txt',
  },
  {
    step: '2. Train CNN on MNIST & save digit_model.keras',
    cmd: 'python backend/train_model.py --epochs 12 --batch-size 128',
  },
  {
    step: '3. Launch Flask API server (http://127.0.0.1:5000)',
    cmd: 'python backend/app.py',
  },
  {
    step: '4. Run sample test suite',
    cmd: 'pytest backend/test_api.py -v',
  },
];

export function BackendSetupView({
  customApiUrl,
  onApiUrlChange,
  health,
  checkingHealth,
  onTestConnection,
  onDownloadBackend,
  downloading,
}: BackendSetupViewProps) {
  const [urlInput, setUrlInput] = useState(customApiUrl);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [files, setFiles] = useState<BackendFileMeta[]>([]);
  const [activeFileId, setActiveFileId] = useState<string>('train_model.py');
  const [activeFile, setActiveFile] = useState<BackendFileDetail | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setUrlInput(customApiUrl);
  }, [customApiUrl]);

  useEffect(() => {
    let mounted = true;
    fetchBackendFileList()
      .then((res) => {
        if (!mounted) return;
        setFiles(res.files);
      })
      .catch(() => {
        if (!mounted) return;
        setFiles([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    setLoadingFile(true);
    fetchBackendFileContent(activeFileId)
      .then((detail) => {
        if (mounted) setActiveFile(detail);
      })
      .catch(() => {
        if (mounted) setActiveFile(null);
      })
      .finally(() => {
        if (mounted) setLoadingFile(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeFileId]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    try {
      const saved = saveCustomApiUrl(urlInput);
      onApiUrlChange(saved);
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Invalid URL');
    }
  };

  return (
    <div className="animate-enter space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-50">
            Python Backend &amp; Local Setup
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Python TensorFlow/Flask execution is unavailable in cloud browser sandboxes. Run the included backend locally to serve real CNN predictions.
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadBackend}
          disabled={downloading}
          className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{downloading ? 'Preparing Zip...' : 'Download All Backend Files (.zip)'}</span>
        </button>
      </div>

      {/* Live Flask API Endpoint Config */}
      <section className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Flask API Connection
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Leave blank to use the built-in server proxy (FLASK_API_URL), or point directly to your local Flask URL.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium">
            {health?.connected ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span className="text-emerald-300">
                  {health.model_loaded ? 'Connected · Model loaded' : 'Connected · Model missing'}
                </span>
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4 text-amber-400" />
                <span className="text-amber-300">Not connected</span>
              </>
            )}
          </div>
        </div>

        <form onSubmit={handleSaveUrl} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Default: /api proxy -> http://127.0.0.1:5000"
            aria-label="Custom Flask API Base URL"
            className="flex-1 rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
          <button
            type="submit"
            className="rounded-lg border border-slate-700 bg-[#0B1120] px-4 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Save Endpoint
          </button>
          <button
            type="button"
            onClick={onTestConnection}
            disabled={checkingHealth}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
            <span>Test Connection</span>
          </button>
        </form>

        {urlError && <p className="mt-2 text-xs text-rose-400">{urlError}</p>}
        {health?.error && !health.connected && (
          <p className="mt-3 text-xs text-slate-400">
            {health.error} {health.hint}
          </p>
        )}
        {health?.connected && health.model_error && (
          <p className="mt-3 text-xs text-amber-300">{health.model_error}</p>
        )}
      </section>

      {/* Step-by-step Local Run Commands */}
      <section className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 sm:p-6">
        <h3 className="text-base font-semibold text-slate-100">
          Train &amp; Run Locally
        </h3>
        <div className="mt-4 divide-y divide-slate-800/90">
          {SETUP_COMMANDS.map((item) => (
            <div key={item.step} className="py-3.5 first:pt-0 last:pb-0">
              <p className="text-xs font-medium text-slate-300">{item.step}</p>
              <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#070B14] px-3.5 py-2.5">
                <code className="overflow-x-auto font-mono text-xs text-violet-300 whitespace-nowrap">
                  {item.cmd}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText(item.cmd, item.step)}
                  aria-label={`Copy command for ${item.step}`}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
                >
                  {copiedKey === item.step ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Source File Browser */}
      <section className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4 sm:px-6">
          <h3 className="text-base font-semibold text-slate-100">
            Included Project Files
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Inspect or copy every Python training, preprocessing, API, and test file directly.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* File list */}
          <div className="border-b border-slate-800 lg:col-span-4 lg:border-b-0 lg:border-r bg-[#0B1120]">
            {files.map((file) => {
              const selected = file.id === activeFileId;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => setActiveFileId(file.id)}
                  className={`flex w-full items-start gap-2.5 border-b border-slate-800/70 px-4 py-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-violet-600/15 text-violet-200'
                      : 'text-slate-300 hover:bg-slate-800/40'
                  }`}
                >
                  <FileCode2
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      selected ? 'text-violet-400' : 'text-slate-500'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-xs font-medium">
                      {file.label}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                      {file.description}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                    {(file.sizeBytes / 1024).toFixed(1)} KB
                  </span>
                </button>
              );
            })}
          </div>

          {/* Code preview */}
          <div className="flex flex-col lg:col-span-8 bg-[#070B14]">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
              <span className="font-mono text-xs text-slate-300">
                {activeFile?.label || activeFileId}
              </span>
              {activeFile && (
                <button
                  type="button"
                  onClick={() => void copyText(activeFile.content, activeFile.id)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-slate-800 cursor-pointer"
                >
                  {copiedKey === activeFile.id ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy file</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="max-h-[480px] overflow-auto p-4">
              {loadingFile ? (
                <p className="font-mono text-xs text-slate-500">Loading source...</p>
              ) : activeFile ? (
                <pre className="font-mono text-[11.5px] leading-relaxed text-slate-300">
                  <code>{activeFile.content}</code>
                </pre>
              ) : (
                <p className="text-xs text-slate-500">Select a file to inspect its source.</p>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
