/**
 * Handwritten-style vector stroke templates for digits 0-9.
 * These are strictly TEST INPUTS drawn onto the canvas so users can quickly
 * test preprocessing and send authentic digit images to the Flask CNN API.
 * No prediction outputs are ever hardcoded.
 */

type Point = [number, number]; // normalized [0..1]
export type DigitStrokes = Point[][];

export const SAMPLE_DIGIT_STROKES: Record<number, DigitStrokes> = {
  0: [
    [
      [0.54, 0.16],
      [0.37, 0.21],
      [0.27, 0.37],
      [0.26, 0.57],
      [0.33, 0.75],
      [0.48, 0.83],
      [0.64, 0.77],
      [0.73, 0.61],
      [0.74, 0.41],
      [0.67, 0.23],
      [0.54, 0.16],
    ],
  ],
  1: [
    [
      [0.38, 0.27],
      [0.52, 0.16],
      [0.52, 0.82],
    ],
    [
      [0.35, 0.82],
      [0.69, 0.82],
    ],
  ],
  2: [
    [
      [0.29, 0.29],
      [0.39, 0.18],
      [0.56, 0.16],
      [0.69, 0.24],
      [0.71, 0.38],
      [0.61, 0.51],
      [0.41, 0.66],
      [0.27, 0.81],
      [0.73, 0.81],
    ],
  ],
  3: [
    [
      [0.31, 0.24],
      [0.45, 0.16],
      [0.63, 0.19],
      [0.69, 0.31],
      [0.62, 0.43],
      [0.45, 0.48],
      [0.64, 0.53],
      [0.72, 0.67],
      [0.65, 0.80],
      [0.46, 0.84],
      [0.30, 0.76],
    ],
  ],
  4: [
    [
      [0.62, 0.82],
      [0.62, 0.17],
      [0.27, 0.59],
      [0.76, 0.59],
    ],
  ],
  5: [
    [
      [0.71, 0.18],
      [0.35, 0.18],
      [0.31, 0.46],
      [0.48, 0.42],
      [0.65, 0.47],
      [0.73, 0.61],
      [0.66, 0.78],
      [0.48, 0.84],
      [0.30, 0.77],
    ],
  ],
  6: [
    [
      [0.64, 0.18],
      [0.47, 0.22],
      [0.33, 0.37],
      [0.27, 0.57],
      [0.32, 0.76],
      [0.49, 0.84],
      [0.66, 0.78],
      [0.72, 0.63],
      [0.65, 0.49],
      [0.47, 0.46],
      [0.31, 0.56],
    ],
  ],
  7: [
    [
      [0.26, 0.20],
      [0.74, 0.20],
      [0.57, 0.48],
      [0.46, 0.69],
      [0.41, 0.83],
    ],
    [
      [0.39, 0.51],
      [0.65, 0.51],
    ],
  ],
  8: [
    [
      [0.51, 0.47],
      [0.36, 0.41],
      [0.32, 0.28],
      [0.41, 0.18],
      [0.56, 0.17],
      [0.67, 0.26],
      [0.65, 0.39],
      [0.51, 0.47],
      [0.33, 0.56],
      [0.28, 0.70],
      [0.37, 0.81],
      [0.54, 0.83],
      [0.69, 0.74],
      [0.70, 0.59],
      [0.59, 0.50],
      [0.51, 0.47],
    ],
  ],
  9: [
    [
      [0.68, 0.36],
      [0.59, 0.20],
      [0.42, 0.18],
      [0.29, 0.28],
      [0.29, 0.43],
      [0.41, 0.52],
      [0.58, 0.49],
      [0.68, 0.36],
      [0.64, 0.57],
      [0.54, 0.74],
      [0.43, 0.84],
    ],
  ],
};

export function renderSampleDigitToCanvas(
  canvas: HTMLCanvasElement,
  digit: number,
  strokeWidth = 20
): void {
  const ctx = canvas.getContext('2d');
  const strokes = SAMPLE_DIGIT_STROKES[digit];
  if (!ctx || !strokes) return;

  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const stroke of strokes) {
    if (stroke.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(stroke[0][0] * w, stroke[0][1] * h);
    for (let i = 1; i < stroke.length - 1; i++) {
      const midX = ((stroke[i][0] + stroke[i + 1][0]) / 2) * w;
      const midY = ((stroke[i][1] + stroke[i + 1][1]) / 2) * h;
      ctx.quadraticCurveTo(stroke[i][0] * w, stroke[i][1] * h, midX, midY);
    }
    const last = stroke[stroke.length - 1];
    ctx.lineTo(last[0] * w, last[1] * h);
    ctx.stroke();
  }
}
