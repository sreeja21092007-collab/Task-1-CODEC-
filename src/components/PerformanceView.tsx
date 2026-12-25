import {
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { ArrowRight, RefreshCw, TerminalSquare } from 'lucide-react';
import type { ModelMetrics } from '../types/digit';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend
);

interface PerformanceViewProps {
  metrics: ModelMetrics | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onOpenSetup: () => void;
}

export function PerformanceView({
  metrics,
  loading,
  error,
  onRefresh,
  onOpenSetup,
}: PerformanceViewProps) {
  if (!metrics) {
    return (
      <div className="animate-enter space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-slate-50">
              Model Performance
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Verified evaluation metrics loaded directly from backend/model_metrics.json
            </p>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Checking...' : 'Check Again'}</span>
          </button>
        </div>

        {/* Empty KPI skeleton row — strictly dashes, never fake accuracy */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: 'Test Accuracy', note: 'MNIST 10,000 test images' },
            { label: 'Test Loss', note: 'Sparse categorical cross-entropy' },
            { label: 'Trainable Parameters', note: 'Extracted from Keras model' },
            { label: 'Training Duration', note: 'Wall-clock seconds' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-slate-800 bg-[#0F172A] p-5"
            >
              <p className="text-xs font-medium text-slate-400">{stat.label}</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-600">
                —
              </p>
              <p className="mt-1 text-xs text-slate-500">{stat.note}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-8 text-center">
          <TerminalSquare className="mx-auto h-8 w-8 text-violet-400" />
          <h3 className="mt-4 text-base font-semibold text-slate-100">
            No real evaluation metrics loaded yet
          </h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
            {error ||
              'Accuracy, loss curves, and confusion matrix values are never hardcoded. Train the CNN locally and start the Flask server to inspect verified MNIST evaluation results.'}
          </p>

          <div className="mx-auto mt-6 max-w-lg rounded-lg border border-slate-800 bg-[#070B14] p-4 text-left font-mono text-xs text-slate-300">
            <div className="text-slate-500"># 1. Train &amp; evaluate on real MNIST dataset</div>
            <div className="mt-1 text-violet-300">python backend/train_model.py</div>
            <div className="mt-3 text-slate-500"># 2. Start Flask API serving digit_model.keras &amp; model_metrics.json</div>
            <div className="mt-1 text-violet-300">python backend/app.py</div>
          </div>

          <button
            type="button"
            onClick={onOpenSetup}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-violet-500 cursor-pointer"
          >
            <span>Open Python Setup Guide</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const epochs = metrics.history.accuracy.map((_, i) => `E${i + 1}`);

  const accuracyChartData: ChartData<'line'> = {
    labels: epochs,
    datasets: [
      {
        label: 'Training Accuracy',
        data: metrics.history.accuracy.map((v) => Number((v * 100).toFixed(2))),
        borderColor: '#8B5CF6',
        backgroundColor: '#8B5CF6',
        tension: 0.25,
        pointRadius: 3,
      },
      {
        label: 'Validation Accuracy',
        data: metrics.history.val_accuracy.map((v) => Number((v * 100).toFixed(2))),
        borderColor: '#38BDF8',
        backgroundColor: '#38BDF8',
        borderDash: [5, 4],
        tension: 0.25,
        pointRadius: 3,
      },
    ],
  };

  const lossChartData: ChartData<'line'> = {
    labels: epochs,
    datasets: [
      {
        label: 'Training Loss',
        data: metrics.history.loss.map((v) => Number(v.toFixed(4))),
        borderColor: '#A78BFA',
        backgroundColor: '#A78BFA',
        tension: 0.25,
        pointRadius: 3,
      },
      {
        label: 'Validation Loss',
        data: metrics.history.val_loss.map((v) => Number(v.toFixed(4))),
        borderColor: '#F59E0B',
        backgroundColor: '#F59E0B',
        borderDash: [5, 4],
        tension: 0.25,
        pointRadius: 3,
      },
    ],
  };

  const lineOptions = (unit: string): ChartOptions<'line'> => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: {
          color: '#CBD5E1',
          boxWidth: 12,
          font: { family: 'Plus Jakarta Sans, sans-serif', size: 11 },
        },
      },
      tooltip: {
        backgroundColor: '#0B1120',
        borderColor: '#334155',
        borderWidth: 1,
        titleColor: '#F1F5F9',
        bodyColor: '#E2E8F0',
        padding: 10,
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { color: '#1E293B' },
        ticks: { color: '#94A3B8', font: { family: 'JetBrains Mono, monospace', size: 11 } },
      },
      y: {
        border: { display: false },
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
        ticks: {
          color: '#94A3B8',
          font: { family: 'JetBrains Mono, monospace', size: 11 },
          callback: (val) => `${val}${unit}`,
        },
      },
    },
  });

  const maxMatrixVal = Math.max(
    1,
    ...metrics.confusion_matrix.flat()
  );

  return (
    <div className="animate-enter space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-50">
            Model Performance
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {metrics.framework} · {metrics.test_samples.toLocaleString()} MNIST test images · Evaluated {metrics.evaluated_at}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5">
          <p className="text-xs font-medium text-slate-400">Test Accuracy</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-violet-300">
            {(metrics.test_accuracy * 100).toFixed(2)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.test_samples.toLocaleString()} unseen test samples
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5">
          <p className="text-xs font-medium text-slate-400">Test Loss</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-100">
            {metrics.test_loss.toFixed(4)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Sparse cross-entropy</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5">
          <p className="text-xs font-medium text-slate-400">Trainable Parameters</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-100">
            {metrics.trainable_params.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.total_params.toLocaleString()} total params
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5">
          <p className="text-xs font-medium text-slate-400">Training Time</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-100">
            {metrics.training_time_seconds.toFixed(1)}s
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.epochs_completed} epochs · batch {metrics.batch_size}
          </p>
        </div>
      </div>

      {/* Training Curves */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5">
          <h3 className="mb-3 text-sm font-semibold text-slate-100">
            Accuracy per Epoch
          </h3>
          <div className="h-[250px]">
            <Line data={accuracyChartData} options={lineOptions('%')} />
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5">
          <h3 className="mb-3 text-sm font-semibold text-slate-100">
            Loss per Epoch
          </h3>
          <div className="h-[250px]">
            <Line data={lossChartData} options={lineOptions('')} />
          </div>
        </div>
      </div>

      {/* Confusion Matrix & Per-Class Metrics */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7 rounded-xl border border-slate-800 bg-[#0F172A] p-5 overflow-x-auto">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              Confusion Matrix (True vs. Predicted)
            </h3>
            <span className="text-[11px] text-slate-500">Rows: true · Cols: predicted</span>
          </div>
          <table className="w-full min-w-[420px] border-separate border-spacing-1 text-center font-mono text-[11px] tabular-nums">
            <thead>
              <tr>
                <th className="w-8 text-slate-500">T\P</th>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => (
                  <th key={c} className="pb-1 text-slate-400">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metrics.confusion_matrix.map((row, rIdx) => (
                <tr key={rIdx}>
                  <th className="pr-1 text-slate-400">{rIdx}</th>
                  {row.map((val, cIdx) => {
                    const ratio = val / maxMatrixVal;
                    const isDiag = rIdx === cIdx;
                    const bg = isDiag
                      ? `rgba(124, 58, 237, ${0.18 + ratio * 0.72})`
                      : val > 0
                        ? `rgba(244, 63, 94, ${Math.min(0.65, 0.14 + (val / 35) * 0.5)})`
                        : 'rgba(15, 23, 42, 0.6)';
                    return (
                      <td
                        key={cIdx}
                        title={`True ${rIdx}, Predicted ${cIdx}: ${val}`}
                        style={{ backgroundColor: bg }}
                        className={`h-8 rounded-sm ${
                          isDiag
                            ? 'text-white font-semibold'
                            : val > 0
                              ? 'text-rose-100'
                              : 'text-slate-600'
                        }`}
                      >
                        {val}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="xl:col-span-5 rounded-xl border border-slate-800 bg-[#0F172A] p-5 overflow-x-auto">
          <h3 className="mb-3 text-sm font-semibold text-slate-100">
            Per-Class Report
          </h3>
          <table className="w-full text-left font-mono text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                <th className="py-2 font-medium">Digit</th>
                <th className="py-2 text-right font-medium">Precision</th>
                <th className="py-2 text-right font-medium">Recall</th>
                <th className="py-2 text-right font-medium">F1</th>
                <th className="py-2 text-right font-medium">Support</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {metrics.per_class_metrics.map((row) => (
                <tr key={row.digit} className="hover:bg-slate-800/40">
                  <td className="py-2 font-semibold text-violet-300">
                    {row.digit}
                  </td>
                  <td className="py-2 text-right text-slate-200">
                    {(row.precision * 100).toFixed(2)}%
                  </td>
                  <td className="py-2 text-right text-slate-200">
                    {(row.recall * 100).toFixed(2)}%
                  </td>
                  <td className="py-2 text-right text-slate-100 font-semibold">
                    {(row.f1_score * 100).toFixed(2)}%
                  </td>
                  <td className="py-2 text-right text-slate-400">
                    {row.support}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
