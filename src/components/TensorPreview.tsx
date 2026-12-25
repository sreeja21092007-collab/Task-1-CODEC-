import { useState } from 'react';
import { Download } from 'lucide-react';
import type { LocalPreprocessResult } from '../types/digit';

interface TensorPreviewProps {
  data: LocalPreprocessResult | null;
}

export function TensorPreview({ data }: TensorPreviewProps) {
  const [hoveredCell, setHoveredCell] = useState<{
    x: number;
    y: number;
    val: number;
  } | null>(null);

  const grid = data?.tensor28x28;
  const diag = data?.diagnostics;
  const isBlank = !data || data.isBlank;

  const handleDownloadPreprocessed = () => {
    if (!data?.previewDataUrl) return;
    const link = document.createElement('a');
    link.href = data.previewDataUrl;
    link.download = 'mnist_preprocessed_28x28.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Preprocessed 28×28 Tensor
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Grayscale · bounding-box crop · center-of-mass framing · normalized [0, 1]
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadPreprocessed}
          disabled={isBlank}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200 disabled:text-slate-600 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export 28×28 PNG</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-[auto_1fr] items-start">
        {/* Interactive 28x28 heatmap inspector */}
        <div className="relative mx-auto sm:mx-0">
          <div
            className="grid h-[196px] w-[196px] border border-slate-700 bg-black p-px"
            style={{
              gridTemplateColumns: 'repeat(28, 1fr)',
              gridTemplateRows: 'repeat(28, 1fr)',
            }}
            onMouseLeave={() => setHoveredCell(null)}
            aria-label="Magnified 28 by 28 normalized pixel grid"
          >
            {Array.from({ length: 28 }).map((_, y) =>
              Array.from({ length: 28 }).map((__, x) => {
                const val = !isBlank && grid ? grid[y][x] : 0;
                const intensity = Math.round(val * 255);
                // Crisp neutral-to-violet tint on bright active pixels
                const r = val > 0.01 ? Math.round(139 + (255 - 139) * val) : 0;
                const g = val > 0.01 ? Math.round(92 + (255 - 92) * Math.pow(val, 1.35)) : 0;
                const b = val > 0.01 ? Math.min(255, intensity + 55) : 0;
                return (
                  <div
                    key={`${x}-${y}`}
                    onMouseEnter={() => setHoveredCell({ x, y, val })}
                    style={{
                      backgroundColor:
                        val > 0.005 ? `rgb(${r}, ${g}, ${b})` : '#05080F',
                    }}
                    className="h-full w-full"
                  />
                );
              })
            )}
          </div>

          <div className="mt-2 flex h-4 items-center justify-between font-mono text-[11px] tabular-nums text-slate-400">
            {hoveredCell ? (
              <>
                <span>
                  px ({hoveredCell.x}, {hoveredCell.y})
                </span>
                <span className="text-violet-300">
                  {hoveredCell.val.toFixed(3)}
                </span>
              </>
            ) : (
              <>
                <span>Hover grid to inspect</span>
                <span>float32</span>
              </>
            )}
          </div>
        </div>

        {/* Clean hairline-separated diagnostics table */}
        <dl className="divide-y divide-slate-800/90 text-xs">
          <div className="flex items-center justify-between py-2.5 first:pt-0">
            <dt className="text-slate-400">Input tensor shape</dt>
            <dd className="font-mono tabular-nums text-slate-100">(1, 28, 28, 1)</dd>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-slate-400">Polarity inverted</dt>
            <dd className="font-mono text-slate-200">
              {isBlank ? '—' : diag?.inverted ? 'Yes (light bg)' : 'No (dark bg)'}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-slate-400">Active pixels (&gt; 0.05)</dt>
            <dd className="font-mono tabular-nums text-slate-100">
              {isBlank ? '—' : `${diag?.active_pixels ?? 0} / 784`}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-slate-400">Mean intensity</dt>
            <dd className="font-mono tabular-nums text-slate-100">
              {isBlank ? '—' : (diag?.mean_intensity ?? 0).toFixed(4)}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-slate-400">Center of mass</dt>
            <dd className="font-mono tabular-nums text-slate-100">
              {isBlank
                ? '—'
                : `(${diag?.center_of_mass.x.toFixed(1)}, ${diag?.center_of_mass.y.toFixed(1)})`}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2.5 last:pb-0">
            <dt className="text-slate-400">Crop → 20×20 fit</dt>
            <dd className="font-mono tabular-nums text-slate-200">
              {isBlank
                ? '—'
                : `${diag?.bounding_box.w}×${diag?.bounding_box.h} → ${diag?.resized_to.w}×${diag?.resized_to.h}`}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
