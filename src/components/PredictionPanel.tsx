import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import type { HealthResponse, PredictionResponse } from '../types/digit';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

interface PredictionPanelProps {
  prediction: PredictionResponse | null;
  error: string | null;
  predicting: boolean;
  health: HealthResponse | null;
  onOpenSetup: () => void;
}

const DIGIT_LABELS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function PredictionPanel({
  prediction,
  error,
  predicting,
  health,
  onOpenSetup,
}: PredictionPanelProps) {
  const probabilitiesPct = prediction
    ? prediction.probabilities.map((p) => Number((p * 100).toFixed(2)))
    : Array(10).fill(0);

  const chartData: ChartData<'bar'> = {
    labels: DIGIT_LABELS,
    datasets: [
      {
        label: 'Probability (%)',
        data: probabilitiesPct,
        backgroundColor: DIGIT_LABELS.map((_, idx) =>
          prediction && idx === prediction.predicted_digit
            ? '#8B5CF6'
            : prediction
              ? '#334155'
              : '#1E293B'
        ),
        hoverBackgroundColor: DIGIT_LABELS.map((_, idx) =>
          prediction && idx === prediction.predicted_digit ? '#A78BFA' : '#475569'
        ),
        borderRadius: 5,
        borderSkipped: false,
        maxBarThickness: 38,
      },
    ],
  };

  const chartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 280,
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        backgroundColor: '#0B1120',
        borderColor: '#334155',
        borderWidth: 1,
        titleColor: '#F1F5F9',
        bodyColor: '#C4B5FD',
        padding: 10,
        displayColors: false,
        callbacks: {
          title: (items) => `Digit ${items[0]?.label ?? ''}`,
          label: (item) => `${Number(item.raw).toFixed(2)}% confidence`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { color: '#1E293B' },
        ticks: {
          color: '#CBD5E1',
          font: {
            family: 'JetBrains Mono, monospace',
            size: 12,
            weight: 600,
          },
        },
      },
      y: {
        min: 0,
        max: 100,
        border: { display: false },
        grid: {
          color: 'rgba(148, 163, 184, 0.08)',
        },
        ticks: {
          stepSize: 25,
          color: '#64748B',
          font: {
            family: 'JetBrains Mono, monospace',
            size: 11,
          },
          callback: (val) => `${val}%`,
        },
      },
    },
  };

  const backendReady = Boolean(health?.connected && health?.model_loaded);

  return (
    <section className="flex h-full flex-col justify-between rounded-xl border border-slate-800 bg-[#0F172A] p-5 sm:p-6">
      <div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Prediction Result
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Live softmax output from the trained CNN model (digit_model.keras)
            </p>
          </div>
          {prediction && (
            <span className="font-mono text-xs tabular-nums text-slate-400 whitespace-nowrap">
              {prediction.inference_time_ms.toFixed(1)} ms
            </span>
          )}
        </div>

        {/* Top Prediction Readout */}
        <div className="mt-5 flex flex-col gap-5 border-b border-slate-800 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-baseline gap-5">
            <div className="flex h-24 w-24 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0B1120]">
              {predicting ? (
                <Loader2 className="h-8 w-8 animate-spin text-violet-400" />
              ) : prediction ? (
                <span className="font-mono text-6xl font-semibold tabular-nums text-violet-300">
                  {prediction.predicted_digit}
                </span>
              ) : (
                <span className="font-mono text-5xl font-medium text-slate-700">
                  —
                </span>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-slate-400">
                Predicted class
              </p>
              <p className="mt-1 text-lg font-semibold text-slate-100">
                {predicting
                  ? 'Running CNN inference...'
                  : prediction
                    ? `Digit ${prediction.predicted_digit}`
                    : 'Awaiting prediction'}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {prediction
                  ? 'Computed via Keras model.predict()'
                  : backendReady
                    ? 'Draw or upload a digit, then click Predict'
                    : 'Connect local Python Flask backend for live inference'}
              </p>
            </div>
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-medium text-slate-400">Confidence</p>
            <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-slate-50">
              {prediction ? `${prediction.confidence_percent.toFixed(2)}%` : '—'}
            </p>
          </div>
        </div>

        {/* Honest Error / Offline Callout (No Fake Fallback Predictions) */}
        {error && (
          <div className="mt-4 flex flex-col gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={onOpenSetup}
              className="inline-flex items-center gap-1 font-semibold text-rose-100 underline-offset-4 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Python Setup</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Probability Bar Chart (Chart.js) */}
        <div className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-300">
              Softmax Probability Distribution (0–9)
            </h3>
            <span className="text-[11px] text-slate-500">
              {prediction ? 'Sum ≈ 100%' : 'No inference data yet'}
            </span>
          </div>

          <div className="relative h-[220px] w-full">
            <Bar data={chartData} options={chartOptions} />
            {!prediction && !predicting && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="rounded-md bg-[#0B1120]/90 px-3 py-1.5 text-xs text-slate-400 border border-slate-800">
                  Real class probabilities appear after Flask API inference
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Compact probability strip */}
      <div className="mt-5 grid grid-cols-5 gap-2 border-t border-slate-800 pt-4 sm:grid-cols-10">
        {DIGIT_LABELS.map((label, idx) => {
          const isWinner = prediction?.predicted_digit === idx;
          const pct = prediction ? prediction.probabilities[idx] * 100 : null;
          return (
            <div key={label} className="text-center">
              <div
                className={`font-mono text-xs font-semibold tabular-nums ${
                  isWinner ? 'text-violet-300' : 'text-slate-400'
                }`}
              >
                {label}
              </div>
              <div
                className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                  isWinner ? 'text-slate-100' : 'text-slate-500'
                }`}
              >
                {pct !== null ? `${pct.toFixed(1)}%` : '—'}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
