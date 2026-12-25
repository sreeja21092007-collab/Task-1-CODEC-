import type { LocalPreprocessResult, PreprocessingDiagnostics } from '../types/digit';

const MNIST_SIZE = 28;
const INNER_BOX_SIZE = 20;
const MIN_ACTIVE_PIXEL = 0.05;

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)));
  return sorted[idx];
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function createEmptyResult(originalWidth: number, originalHeight: number, uploadDataUrl: string): LocalPreprocessResult {
  const emptyGrid = Array.from({ length: MNIST_SIZE }, () => Array(MNIST_SIZE).fill(0));
  return {
    tensor28x28: emptyGrid,
    previewDataUrl: '',
    uploadDataUrl,
    isBlank: true,
    diagnostics: {
      original_width: originalWidth,
      original_height: originalHeight,
      bounding_box: { x: 0, y: 0, w: 0, h: 0 },
      resized_to: { w: 0, h: 0 },
      inverted: false,
      active_pixels: 0,
      mean_intensity: 0,
      center_of_mass: { x: 13.5, y: 13.5 },
      tensor_shape: [1, 28, 28, 1],
      preview_28x28: emptyGrid,
    },
  };
}

/**
 * Mirrors `backend/preprocessing.py` in the browser so users can inspect
 * the exact MNIST input representation live as they draw or upload an image.
 */
export function preprocessCanvasElement(sourceCanvas: HTMLCanvasElement): LocalPreprocessResult {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const uploadDataUrl = sourceCanvas.toDataURL('image/png');

  if (width === 0 || height === 0) {
    return createEmptyResult(width, height, uploadDataUrl);
  }

  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return createEmptyResult(width, height, uploadDataUrl);
  }

  const imgData = ctx.getImageData(0, 0, width, height);
  const pixels = imgData.data;

  // Detect transparency foreground average to composite identically to backend.
  let fgSum = 0;
  let fgCount = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] > 16) {
      fgSum += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
      fgCount++;
    }
  }
  const bgComposite = fgCount > 0 && fgSum / fgCount < 128 ? 255 : 0;

  // Convert to grayscale [0..255]
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < pixels.length; i += 4, p++) {
    const alpha = pixels[i + 3] / 255;
    const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    gray[p] = lum * alpha + bgComposite * (1 - alpha);
  }

  // Border polarity check (invert light-background photos so digit is white on black).
  const border: number[] = [];
  if (width >= 4 && height >= 4) {
    for (let x = 0; x < width; x++) {
      border.push(gray[x]);
      border.push(gray[(height - 1) * width + x]);
    }
    for (let y = 0; y < height; y++) {
      border.push(gray[y * width]);
      border.push(gray[y * width + (width - 1)]);
    }
  } else {
    for (let i = 0; i < gray.length; i++) border.push(gray[i]);
  }

  const bgEstimate = median(border);
  let inverted = false;
  if (bgEstimate > 127) {
    inverted = true;
    for (let i = 0; i < gray.length; i++) {
      gray[i] = 255 - gray[i];
    }
  }

  // Mild noise floor suppression
  const sampleStep = Math.max(1, Math.floor(gray.length / 4096));
  const sampled: number[] = [];
  for (let i = 0; i < gray.length; i += sampleStep) {
    sampled.push(gray[i]);
  }
  sampled.sort((a, b) => a - b);
  const noiseFloor = Math.max(12, percentile(sampled, 40));
  const denom = Math.max(1, 255 - noiseFloor);

  const cleaned = new Float32Array(gray.length);
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const val = Math.min(1, Math.max(0, (gray[idx] - noiseFloor) / denom)) * 255;
      cleaned[idx] = val;
      if (val > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return createEmptyResult(width, height, uploadDataUrl);
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  // Render cropped grayscale onto temporary canvas for smooth downsampling.
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = cropW;
  cropCanvas.height = cropH;
  const cropCtx = cropCanvas.getContext('2d');
  if (!cropCtx) return createEmptyResult(width, height, uploadDataUrl);

  const cropImgData = cropCtx.createImageData(cropW, cropH);
  for (let y = 0; y < cropH; y++) {
    for (let x = 0; x < cropW; x++) {
      const val = Math.round(cleaned[(minY + y) * width + (minX + x)]);
      const dst = (y * cropW + x) * 4;
      cropImgData.data[dst] = val;
      cropImgData.data[dst + 1] = val;
      cropImgData.data[dst + 2] = val;
      cropImgData.data[dst + 3] = 255;
    }
  }
  cropCtx.putImageData(cropImgData, 0, 0);

  // Aspect-preserving fit inside 20x20 box.
  const scale = INNER_BOX_SIZE / Math.max(cropW, cropH);
  const newW = Math.max(1, Math.round(cropW * scale));
  const newH = Math.max(1, Math.round(cropH * scale));

  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = MNIST_SIZE;
  frameCanvas.height = MNIST_SIZE;
  const frameCtx = frameCanvas.getContext('2d', { willReadFrequently: true });
  if (!frameCtx) return createEmptyResult(width, height, uploadDataUrl);

  frameCtx.fillStyle = '#000000';
  frameCtx.fillRect(0, 0, MNIST_SIZE, MNIST_SIZE);
  frameCtx.imageSmoothingEnabled = true;
  frameCtx.imageSmoothingQuality = 'high';
  const padX = Math.floor((MNIST_SIZE - newW) / 2);
  const padY = Math.floor((MNIST_SIZE - newH) / 2);
  frameCtx.drawImage(cropCanvas, 0, 0, cropW, cropH, padX, padY, newW, newH);

  const framedData = frameCtx.getImageData(0, 0, MNIST_SIZE, MNIST_SIZE).data;
  const raw = new Float32Array(MNIST_SIZE * MNIST_SIZE);
  let peak = 0;
  for (let i = 0, p = 0; i < framedData.length; i += 4, p++) {
    raw[p] = framedData[i];
    if (raw[p] > peak) peak = raw[p];
  }

  if (peak < 1e-3) {
    return createEmptyResult(width, height, uploadDataUrl);
  }

  // Normalize to [0, 1] and compute center of mass.
  let totalMass = 0;
  let sumX = 0;
  let sumY = 0;
  for (let y = 0; y < MNIST_SIZE; y++) {
    for (let x = 0; x < MNIST_SIZE; x++) {
      const val = raw[y * MNIST_SIZE + x] / peak;
      raw[y * MNIST_SIZE + x] = val;
      totalMass += val;
      sumX += x * val;
      sumY += y * val;
    }
  }

  const comX = totalMass > 0 ? sumX / totalMass : 13.5;
  const comY = totalMass > 0 ? sumY / totalMass : 13.5;
  const shiftX = Math.round((MNIST_SIZE - 1) / 2 - comX);
  const shiftY = Math.round((MNIST_SIZE - 1) / 2 - comY);

  const tensor28x28: number[][] = Array.from({ length: MNIST_SIZE }, () => Array(MNIST_SIZE).fill(0));
  let activePixels = 0;
  let totalIntensity = 0;
  let finalMass = 0;
  let finalSumX = 0;
  let finalSumY = 0;

  for (let y = 0; y < MNIST_SIZE; y++) {
    for (let x = 0; x < MNIST_SIZE; x++) {
      const srcX = x - shiftX;
      const srcY = y - shiftY;
      const val =
        srcX >= 0 && srcX < MNIST_SIZE && srcY >= 0 && srcY < MNIST_SIZE
          ? Math.min(1, Math.max(0, raw[srcY * MNIST_SIZE + srcX]))
          : 0;
      const rounded = Number(val.toFixed(4));
      tensor28x28[y][x] = rounded;
      totalIntensity += val;
      finalMass += val;
      finalSumX += x * val;
      finalSumY += y * val;
      if (val > MIN_ACTIVE_PIXEL) activePixels++;
    }
  }

  const finalComX = finalMass > 0 ? finalSumX / finalMass : 13.5;
  const finalComY = finalMass > 0 ? finalSumY / finalMass : 13.5;

  // Produce crisp 28x28 preview data URL.
  const outImgData = frameCtx.createImageData(MNIST_SIZE, MNIST_SIZE);
  for (let y = 0; y < MNIST_SIZE; y++) {
    for (let x = 0; x < MNIST_SIZE; x++) {
      const v = Math.round(tensor28x28[y][x] * 255);
      const dst = (y * MNIST_SIZE + x) * 4;
      outImgData.data[dst] = v;
      outImgData.data[dst + 1] = v;
      outImgData.data[dst + 2] = v;
      outImgData.data[dst + 3] = 255;
    }
  }
  frameCtx.putImageData(outImgData, 0, 0);

  const diagnostics: PreprocessingDiagnostics = {
    original_width: width,
    original_height: height,
    bounding_box: { x: minX, y: minY, w: cropW, h: cropH },
    resized_to: { w: newW, h: newH },
    inverted,
    active_pixels: activePixels,
    mean_intensity: Number((totalIntensity / (MNIST_SIZE * MNIST_SIZE)).toFixed(4)),
    center_of_mass: {
      x: Number(finalComX.toFixed(2)),
      y: Number(finalComY.toFixed(2)),
    },
    tensor_shape: [1, 28, 28, 1],
    preview_28x28: tensor28x28,
  };

  return {
    tensor28x28,
    previewDataUrl: frameCanvas.toDataURL('image/png'),
    uploadDataUrl,
    diagnostics,
    isBlank: false,
  };
}

export async function loadImageToCanvas(file: File): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        // Bound extremely large photos for fast preprocessing while preserving aspect ratio.
        const maxSide = 512;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 28) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 28) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Could not initialize canvas context.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(objectUrl);
        resolve(canvas);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to decode the selected image file.'));
    };
    img.src = objectUrl;
  });
}
