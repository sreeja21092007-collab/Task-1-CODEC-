import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, RefreshCw } from 'lucide-react';
import { AboutModelView } from './components/AboutModelView';
import { BackendSetupView } from './components/BackendSetupView';
import { DrawingCanvas } from './components/DrawingCanvas';
import { Header } from './components/Header';
import { PerformanceView } from './components/PerformanceView';
import { PredictionPanel } from './components/PredictionPanel';
import { TensorPreview } from './components/TensorPreview';
import {
  checkBackendHealth,
  downloadBackendZip,
  fetchModelMetrics,
  getSavedCustomApiUrl,
  predictDigitImage,
} from './lib/api';
import type {
  AppTab,
  HealthResponse,
  LocalPreprocessResult,
  ModelMetrics,
  PredictionResponse,
} from './types/digit';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('playground');
  const [customApiUrl, setCustomApiUrl] = useState<string>(() => getSavedCustomApiUrl());
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState<boolean>(false);

  const [preprocessResult, setPreprocessResult] = useState<LocalPreprocessResult | null>(null);
  const [prediction, setPrediction] = useState<PredictionResponse | null>(null);
  const [predictionError, setPredictionError] = useState<string | null>(null);
  const [predicting, setPredicting] = useState<boolean>(false);

  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState<boolean>(false);

  const [downloading, setDownloading] = useState<boolean>(false);

  const refreshHealth = useCallback(async (urlOverride?: string) => {
    const targetUrl = urlOverride !== undefined ? urlOverride : customApiUrl;
    setCheckingHealth(true);
    try {
      const res = await checkBackendHealth(targetUrl);
      setHealth(res);
      return res;
    } finally {
      setCheckingHealth(false);
    }
  }, [customApiUrl]);

  const refreshMetrics = useCallback(async (urlOverride?: string) => {
    const targetUrl = urlOverride !== undefined ? urlOverride : customApiUrl;
    setLoadingMetrics(true);
    try {
      const res = await fetchModelMetrics(targetUrl);
      setMetrics(res.metrics);
      setMetricsError(res.error);
    } finally {
      setLoadingMetrics(false);
    }
  }, [customApiUrl]);

  // Initial health and metrics check on mount or API endpoint update
  useEffect(() => {
    void refreshHealth(customApiUrl);
    void refreshMetrics(customApiUrl);
  }, [customApiUrl, refreshHealth, refreshMetrics]);

  const handlePredict = useCallback(
    async (imageDataUrl: string) => {
      setPredicting(true);
      setPredictionError(null);
      try {
        const result = await predictDigitImage(imageDataUrl, customApiUrl);
        setPrediction(result);
        // Update live health badge if we just succeeded
        if (!health?.connected) {
          void refreshHealth();
        }
      } catch (err) {
        setPrediction(null);
        setPredictionError(
          err instanceof Error ? err.message : 'Prediction failed.'
        );
      } finally {
        setPredicting(false);
      }
    },
    [customApiUrl, health?.connected, refreshHealth]
  );

  const handleClearAll = useCallback(() => {
    setPrediction(null);
    setPredictionError(null);
  }, []);

  const handleDownloadBackend = async () => {
    setDownloading(true);
    try {
      await downloadBackendZip();
    } catch {
      setActiveTab('setup');
    } finally {
      setDownloading(false);
    }
  };

  const handleApiUrlChange = (newUrl: string) => {
    setCustomApiUrl(newUrl);
    setPredictionError(null);
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onDownloadBackend={() => void handleDownloadBackend()}
        downloading={downloading}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8 sm:py-10">
        {/* Compact Hero Title Block (Playground) */}
        {activeTab === 'playground' && (
          <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-medium text-violet-300">
                Handwritten Digit Recognition System · MNIST CNN
              </p>
              <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
                DigitVision AI
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
                Draw a digit or upload an image to inspect the normalized 28×28 MNIST
                tensor and classify it (0–9) with your TensorFlow/Keras CNN served via
                Python Flask.
              </p>
            </div>

            {/* Quiet text-first backend connection summary */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400 shrink-0">
              <div className="inline-flex items-center gap-1.5">
                {health?.connected && health?.model_loaded ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Flask API connected</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    <span className="text-amber-300">
                      {health?.connected ? 'Model file missing' : 'Flask API offline'}
                    </span>
                  </>
                )}
              </div>
              <span className="text-slate-700" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => void refreshHealth()}
                disabled={checkingHealth}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${checkingHealth ? 'animate-spin' : ''}`} />
                <span>Retry</span>
              </button>
              {(!health?.connected || !health?.model_loaded) && (
                <>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('setup')}
                    className="inline-flex items-center gap-1 font-medium text-violet-300 hover:text-violet-200 cursor-pointer"
                  >
                    <span>Setup Guide</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Active View Content */}
        {activeTab === 'playground' && (
          <div className="animate-enter space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-5 flex flex-col">
                <DrawingCanvas
                  onPreprocessChange={setPreprocessResult}
                  onPredict={(dataUrl) => void handlePredict(dataUrl)}
                  onClearAll={handleClearAll}
                  predicting={predicting}
                  hasInput={Boolean(preprocessResult && !preprocessResult.isBlank)}
                />
              </div>

              <div className="lg:col-span-7 flex flex-col">
                <PredictionPanel
                  prediction={prediction}
                  error={predictionError}
                  predicting={predicting}
                  health={health}
                  onOpenSetup={() => setActiveTab('setup')}
                />
              </div>
            </div>

            {/* Live Preprocessed 28x28 Tensor Preview */}
            <TensorPreview data={preprocessResult} />

            {/* Concise Honest Notice when Python Backend is Not Connected */}
            {health && (!health.connected || !health.model_loaded) && (
              <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0B1120] p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    No hardcoded predictions or accuracy scores
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    The 28×28 preprocessing inspector runs live right now. To generate real CNN predictions and MNIST evaluation metrics, run <code className="font-mono text-violet-300">python backend/train_model.py</code> and <code className="font-mono text-violet-300">python backend/app.py</code> locally.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('setup')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0F172A] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-violet-500/60 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>View Python Files</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'performance' && (
          <PerformanceView
            metrics={metrics}
            loading={loadingMetrics}
            error={metricsError}
            onRefresh={() => void refreshMetrics()}
            onOpenSetup={() => setActiveTab('setup')}
          />
        )}

        {activeTab === 'about' && <AboutModelView />}

        {activeTab === 'setup' && (
          <BackendSetupView
            customApiUrl={customApiUrl}
            onApiUrlChange={handleApiUrlChange}
            health={health}
            checkingHealth={checkingHealth}
            onTestConnection={() => {
              void refreshHealth();
              void refreshMetrics();
            }}
            onDownloadBackend={() => void handleDownloadBackend()}
            downloading={downloading}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-slate-800/80 py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-5 text-xs text-slate-500 sm:flex-row sm:px-8">
          <span>DigitVision AI · Handwritten Digit Recognition System</span>
          <span>React · Tailwind CSS · Chart.js · Python Flask · TensorFlow/Keras</span>
        </div>
      </footer>
    </div>
  );
}
