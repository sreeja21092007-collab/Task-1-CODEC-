import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eraser,
  ImagePlus,
  Loader2,
  PenLine,
  ScanSearch,
  Undo2,
  Upload,
} from 'lucide-react';
import { loadImageToCanvas, preprocessCanvasElement } from '../lib/preprocessing';
import { renderSampleDigitToCanvas } from '../lib/sampleDigits';
import type { LocalPreprocessResult } from '../types/digit';

interface DrawingCanvasProps {
  onPreprocessChange: (result: LocalPreprocessResult) => void;
  onPredict: (imageDataUrl: string) => void;
  onClearAll: () => void;
  predicting: boolean;
  hasInput: boolean;
}

type InputMode = 'draw' | 'upload';

const CANVAS_SIZE = 280;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/bmp']);

export function DrawingCanvas({
  onPreprocessChange,
  onPredict,
  onClearAll,
  predicting,
  hasInput,
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<ImageData[]>([]);

  const [mode, setMode] = useState<InputMode>('draw');
  const [strokeWidth, setStrokeWidth] = useState<number>(20);
  const [canUndo, setCanUndo] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [latestUploadDataUrl, setLatestUploadDataUrl] = useState<string>('');
  const [selectedSample, setSelectedSample] = useState<number | null>(null);

  const emitPreprocess = useCallback(
    (sourceCanvas: HTMLCanvasElement) => {
      const result = preprocessCanvasElement(sourceCanvas);
      setLatestUploadDataUrl(result.uploadDataUrl);
      onPreprocessChange(result);
    },
    [onPreprocessChange]
  );

  const fillBlack = useCallback((ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  }, []);

  // Initialize canvas once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    fillBlack(ctx);
    emitPreprocess(canvas);
  }, [fillBlack, emitPreprocess]);

  const getPointerPosition = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (historyRef.current.length >= 20) {
      historyRef.current.shift();
    }
    historyRef.current.push(ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE));
    setCanUndo(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    pushSnapshot();
    setSelectedSample(null);
    setUploadError(null);

    const pos = getPointerPosition(e);
    isDrawingRef.current = true;
    lastPointRef.current = pos;

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, strokeWidth / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || mode !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pos = getPointerPosition(e);
    const prev = lastPointRef.current || pos;

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();

    lastPointRef.current = pos;
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    if (canvasRef.current) {
      emitPreprocess(canvasRef.current);
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        fillBlack(ctx);
        emitPreprocess(canvas);
      }
    }
    historyRef.current = [];
    setCanUndo(false);
    setSelectedSample(null);
    setUploadedPreviewUrl(null);
    setUploadedFileName(null);
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onClearAll();
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const prev = historyRef.current.pop();
    if (prev) {
      ctx.putImageData(prev, 0, 0);
      emitPreprocess(canvas);
    }
    setCanUndo(historyRef.current.length > 0);
  };

  const handleLoadSample = (digit: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setMode('draw');
    setUploadError(null);
    setUploadedPreviewUrl(null);
    setUploadedFileName(null);
    pushSnapshot();
    renderSampleDigitToCanvas(canvas, digit, strokeWidth);
    setSelectedSample(digit);
    emitPreprocess(canvas);
  };

  const processUploadedFile = async (file: File) => {
    setUploadError(null);
    if (!ALLOWED_MIME.has(file.type)) {
      setUploadError('Unsupported file type. Upload a PNG, JPEG, WebP, or BMP image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('Image exceeds the 5 MB upload limit.');
      return;
    }

    try {
      const tempCanvas = await loadImageToCanvas(file);
      const result = preprocessCanvasElement(tempCanvas);
      if (result.isBlank) {
        setUploadError('No visible digit strokes found in that image.');
        return;
      }

      setUploadedFileName(file.name);
      setUploadedPreviewUrl(result.uploadDataUrl);
      setLatestUploadDataUrl(result.uploadDataUrl);
      setSelectedSample(null);
      setMode('upload');
      onPreprocessChange(result);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to process uploaded image.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processUploadedFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processUploadedFile(file);
  };

  const handlePredictClick = () => {
    if (!latestUploadDataUrl || !hasInput || predicting) return;
    onPredict(latestUploadDataUrl);
  };

  return (
    <section className="flex h-full flex-col justify-between rounded-xl border border-slate-800 bg-[#0F172A] p-5 sm:p-6">
      {/* Section Header + Mode Switch */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Input Digit</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Draw with mouse or touch, or upload a handwritten image
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Input method"
          className="inline-flex items-center rounded-lg bg-[#0B1120] p-1 border border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'draw'}
            onClick={() => {
              setMode('draw');
              setUploadError(null);
              if (canvasRef.current) emitPreprocess(canvasRef.current);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              mode === 'draw'
                ? 'bg-violet-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" />
            <span>Draw</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'upload'}
            onClick={() => setMode('upload')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              mode === 'upload'
                ? 'bg-violet-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>Upload Image</span>
          </button>
        </div>
      </div>

      {/* Interactive Canvas Stage */}
      <div className={mode === 'draw' ? 'flex flex-col items-center' : 'hidden'}>
        <div className="relative flex w-full max-w-[304px] items-center justify-center rounded-xl border border-slate-700/80 bg-[#05080F] p-3">
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerUp}
            aria-label="Handwritten digit drawing canvas"
            className="h-[280px] w-[280px] touch-none select-none rounded-lg bg-black cursor-crosshair"
            style={{ maxWidth: '100%', aspectRatio: '1 / 1' }}
          />
          {!hasInput && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-medium text-slate-600">
              Draw a single digit (0–9)
            </span>
          )}
        </div>

        {/* Stroke Width Scrubber */}
        <div className="mt-4 flex w-full max-w-[304px] items-center gap-3">
          <label
            htmlFor="stroke-width"
            className="text-xs font-medium text-slate-400 whitespace-nowrap"
          >
            Brush size
          </label>
          <input
            id="stroke-width"
            type="range"
            min={10}
            max={34}
            step={2}
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            className="violet-slider flex-1"
          />
          <span className="w-10 text-right font-mono text-xs tabular-nums text-slate-300">
            {strokeWidth}px
          </span>
        </div>
      </div>

      {/* Image Upload Dropzone */}
      <div className={mode === 'upload' ? 'flex flex-col items-center' : 'hidden'}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`flex h-[304px] w-full max-w-[304px] flex-col items-center justify-center rounded-xl border border-dashed p-5 text-center transition-colors cursor-pointer ${
            dragActive
              ? 'border-violet-400 bg-violet-500/10'
              : 'border-slate-700 bg-[#0B1120] hover:border-violet-500/60 hover:bg-[#0D1526]'
          }`}
        >
          {uploadedPreviewUrl ? (
            <>
              <img
                src={uploadedPreviewUrl}
                alt="Uploaded handwritten digit"
                className="h-44 w-44 rounded-lg border border-slate-700 bg-black object-contain"
              />
              <p className="mt-3 max-w-full truncate font-mono text-xs text-slate-300">
                {uploadedFileName}
              </p>
              <span className="mt-1 text-xs text-violet-300">Click to replace image</span>
            </>
          ) : (
            <>
              <Upload className="h-7 w-7 text-violet-400" />
              <p className="mt-3 text-sm font-medium text-slate-200">
                Drop digit image here
              </p>
              <p className="mt-1 text-xs text-slate-400">
                PNG, JPG, WebP, or BMP · max 5 MB
              </p>
              <p className="mt-3 text-xs text-slate-500">
                Light or dark backgrounds are auto-inverted to match MNIST
              </p>
            </>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/bmp"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload handwritten digit image"
        />
        {uploadError && (
          <p className="mt-3 text-xs font-medium text-rose-400">{uploadError}</p>
        )}
      </div>

      {/* Primary Action Buttons */}
      <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={handlePredictClick}
          disabled={!hasInput || predicting}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
        >
          {predicting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ScanSearch className="h-4 w-4" />
          )}
          <span>{predicting ? 'Predicting...' : 'Predict'}</span>
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo || mode !== 'draw'}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B1120] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B1120] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 cursor-pointer"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>Clear Canvas</span>
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="mt-2.5 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-slate-800 bg-transparent px-4 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:bg-slate-800/50 cursor-pointer"
      >
        <Upload className="h-3.5 w-3.5 text-slate-400" />
        <span>Upload Image from Device</span>
      </button>

      {/* Sample Test Inputs (Vector Strokes Only — Never Hardcoded Predictions) */}
      <div className="mt-5 border-t border-slate-800 pt-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">
            Sample test inputs
          </span>
          <span className="text-[11px] text-slate-500">
            Draws stroke template onto canvas
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleLoadSample(digit)}
              aria-label={`Draw sample digit ${digit}`}
              className={`h-8 rounded-md border font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                selectedSample === digit
                  ? 'border-violet-500 bg-violet-600/20 text-violet-200'
                  : 'border-slate-800 bg-[#0B1120] text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              {digit}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
