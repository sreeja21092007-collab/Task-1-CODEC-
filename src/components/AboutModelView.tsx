import { ArrowRight } from 'lucide-react';

interface LayerStage {
  name: string;
  spec: string;
  outputShape: string;
  role: string;
}

const CNN_PIPELINE: LayerStage[] = [
  {
    name: 'Input Layer',
    spec: 'Grayscale tensor normalized to [0.0, 1.0]',
    outputShape: '(28, 28, 1)',
    role: 'Receives centered white-on-black digit frames matching MNIST distribution.',
  },
  {
    name: 'Data Augmentation',
    spec: 'Rotation ±6%, Shift ±8%, Zoom ±8% (training only)',
    outputShape: '(28, 28, 1)',
    role: 'Improves generalization to freehand mouse, touch, and scanned handwriting.',
  },
  {
    name: 'Conv2D + BatchNorm (Block 1)',
    spec: '32 filters · 3×3 kernel · ReLU · padding="same"',
    outputShape: '(28, 28, 32)',
    role: 'Extracts low-level oriented edges, stroke endpoints, and contrast gradients.',
  },
  {
    name: 'Conv2D + MaxPooling2D + Dropout',
    spec: '32 filters · 2×2 pool · Dropout(0.25)',
    outputShape: '(14, 14, 32)',
    role: 'Captures local contours, halves spatial resolution, and regularizes activations.',
  },
  {
    name: 'Conv2D + BatchNorm (Block 2)',
    spec: '64 filters · 3×3 kernel · ReLU · padding="same"',
    outputShape: '(14, 14, 64)',
    role: 'Composes edges into loops, corners, cross-bars, and curved segments.',
  },
  {
    name: 'Conv2D + MaxPooling2D + Dropout',
    spec: '64 filters · 2×2 pool · Dropout(0.25)',
    outputShape: '(7, 7, 64)',
    role: 'Distills compact spatial features representing digit topology.',
  },
  {
    name: 'Flatten',
    spec: 'Reshapes 3D feature maps to 1D vector',
    outputShape: '(3136)',
    role: 'Bridges convolutional feature extractor and dense classification head.',
  },
  {
    name: 'Dense + BatchNorm + Dropout',
    spec: '128 units · ReLU · Dropout(0.50)',
    outputShape: '(128)',
    role: 'Combines global digit evidence while suppressing co-adaptation overfitting.',
  },
  {
    name: 'Dense (Softmax Output)',
    spec: '10 units · Softmax activation',
    outputShape: '(10)',
    role: 'Outputs calibrated probability distribution across digits 0 through 9.',
  },
];

const TEST_CASES = [
  {
    id: 'TC-01',
    scenario: 'Clean white-on-black canvas stroke',
    input: '280×280 PNG (Canvas)',
    expected: 'Valid class 0–9, inverted: false, sum(probabilities) ≈ 1.0',
  },
  {
    id: 'TC-02',
    scenario: 'Dark ink digit on white paper photo',
    input: 'RGB JPEG/PNG',
    expected: 'Auto-inverts polarity (inverted: true) before cropping and prediction',
  },
  {
    id: 'TC-03',
    scenario: 'Transparent RGBA PNG export',
    input: 'RGBA PNG',
    expected: 'Flattens alpha channel cleanly without clipping digit strokes',
  },
  {
    id: 'TC-04',
    scenario: 'Completely blank canvas submission',
    input: 'All-zero 28×28 image',
    expected: 'Rejected safely with HTTP 400 and clear user feedback',
  },
  {
    id: 'TC-05',
    scenario: 'Corrupted base64 or unsupported MIME type',
    input: 'Malformed payload',
    expected: 'Rejected with HTTP 400 without server crash or stack leak',
  },
  {
    id: 'TC-06',
    scenario: 'Oversized file upload (> 5 MB)',
    input: 'Large binary image',
    expected: 'Rejected with HTTP 413 enforcing memory protection',
  },
];

export function AboutModelView() {
  return (
    <div className="animate-enter space-y-8">
      <div>
        <h2 className="text-2xl font-semibold text-slate-50">
          About the Model &amp; Dataset
        </h2>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-400">
          DigitVision AI pairs a compact, regularized Convolutional Neural Network
          implemented in TensorFlow/Keras with a deterministic preprocessing pipeline
          engineered to match the exact spatial framing of the MNIST dataset.
        </p>
      </div>

      {/* MNIST Dataset Specs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5">
          <p className="text-xs font-medium text-slate-400">Dataset</p>
          <p className="mt-1.5 text-xl font-semibold text-slate-100">MNIST</p>
          <p className="mt-1 text-xs text-slate-500">
            Modified National Institute of Standards and Technology
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5">
          <p className="text-xs font-medium text-slate-400">Training Split</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-100">
            54,000 / 6,000
          </p>
          <p className="mt-1 text-xs text-slate-500">Train / validation (10% split)</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5">
          <p className="text-xs font-medium text-slate-400">Holdout Test Set</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-100">
            10,000 images
          </p>
          <p className="mt-1 text-xs text-slate-500">Used strictly for evaluation</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5">
          <p className="text-xs font-medium text-slate-400">Saved Artifact</p>
          <p className="mt-1.5 font-mono text-lg font-semibold text-violet-300">
            digit_model.keras
          </p>
          <p className="mt-1 text-xs text-slate-500">Best val_accuracy checkpoint</p>
        </div>
      </div>

      {/* Layer-by-Layer Architecture Table */}
      <section className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4 sm:px-6">
          <h3 className="text-base font-semibold text-slate-100">
            CNN Architecture (backend/train_model.py)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Optimizer: Adam (lr = 1e-3 with ReduceLROnPlateau) · Loss: Sparse Categorical Cross-Entropy · EarlyStopping (patience = 4)
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0B1120] text-[11px] font-medium text-slate-400">
                <th className="px-5 py-3">Layer</th>
                <th className="px-5 py-3">Configuration</th>
                <th className="px-5 py-3 font-mono">Output Shape</th>
                <th className="px-5 py-3">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {CNN_PIPELINE.map((stage) => (
                <tr key={stage.name} className="hover:bg-slate-800/30">
                  <td className="px-5 py-3.5 font-semibold text-slate-100 whitespace-nowrap">
                    {stage.name}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-[11px] text-violet-300">
                    {stage.spec}
                  </td>
                  <td className="px-5 py-3.5 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                    {stage.outputShape}
                  </td>
                  <td className="px-5 py-3.5 text-slate-400">{stage.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Preprocessing Flow */}
      <section className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 sm:p-6">
        <h3 className="text-base font-semibold text-slate-100">
          Preprocessing Pipeline
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          Identical steps run in both the browser preview and backend/preprocessing.py before CNN inference.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-5">
          {[
            { step: '01', title: 'Grayscale & Alpha', detail: 'Convert RGBA/RGB to 8-bit luminance channel.' },
            { step: '02', title: 'Polarity Check', detail: 'Sample border median; invert light backgrounds.' },
            { step: '03', title: 'Bounding Box', detail: 'Suppress noise floor and crop tightly to ink.' },
            { step: '04', title: '20×20 Resize', detail: 'Preserve aspect ratio with Lanczos resampling.' },
            { step: '05', title: 'Center & Scale', detail: 'Shift center of mass to (13.5, 13.5), normalize [0,1].' },
          ].map((item, idx, arr) => (
            <div key={item.step} className="relative flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0B1120] p-4">
              <div>
                <span className="font-mono text-xs text-violet-400">{item.step}</span>
                <h4 className="mt-1 text-sm font-semibold text-slate-100">
                  {item.title}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {item.detail}
                </p>
              </div>
              {idx < arr.length - 1 && (
                <ArrowRight className="hidden md:block absolute -right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600 z-10" />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Sample Test Cases */}
      <section className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4 sm:px-6">
          <h3 className="text-base font-semibold text-slate-100">
            Sample Test Cases (backend/test_api.py)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Run automated verification locally via pytest backend/test_api.py -v
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0B1120] text-[11px] font-medium text-slate-400">
                <th className="px-5 py-3 font-mono">ID</th>
                <th className="px-5 py-3">Test Scenario</th>
                <th className="px-5 py-3">Input</th>
                <th className="px-5 py-3">Expected Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {TEST_CASES.map((tc) => (
                <tr key={tc.id} className="hover:bg-slate-800/30">
                  <td className="px-5 py-3 font-mono font-semibold text-violet-300 whitespace-nowrap">
                    {tc.id}
                  </td>
                  <td className="px-5 py-3 text-slate-100">{tc.scenario}</td>
                  <td className="px-5 py-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                    {tc.input}
                  </td>
                  <td className="px-5 py-3 text-slate-400">{tc.expected}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
