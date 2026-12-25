"""
DigitVision AI — MNIST Image Preprocessing Module
-------------------------------------------------
Converts arbitrary user-drawn canvas images or uploaded photographs of
handwritten digits into normalized tensors matching the exact format used
by the MNIST dataset: float32 array of shape (1, 28, 28, 1) with white
foreground strokes centered by center-of-mass on a pure black background.
"""

from __future__ import annotations

import io
from typing import Any, Dict, Tuple

import numpy as np
from PIL import Image, ImageOps

# Guard against decompression bombs on untrusted image uploads.
Image.MAX_IMAGE_PIXELS = 4_096 * 4_096

MNIST_SIZE = 28
INNER_BOX_SIZE = 20
BLANK_THRESHOLD_SUM = 1e-3
MIN_ACTIVE_PIXEL_VALUE = 0.05


class EmptyImageError(ValueError):
    """Raised when the input image contains no detectable digit strokes."""


def _flatten_transparency(img: Image.Image) -> Image.Image:
    """Composite RGBA/LA/P transparent images onto an opaque background."""
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        # Composite onto white if RGB pixels are mostly dark, else black.
        arr = np.asarray(rgba, dtype=np.float32)
        alpha_mask = arr[:, :, 3] > 16
        if np.any(alpha_mask):
            mean_rgb = float(arr[:, :, :3][alpha_mask].mean())
            bg_color = (255, 255, 255, 255) if mean_rgb < 128.0 else (0, 0, 0, 255)
        else:
            bg_color = (0, 0, 0, 255)
        background = Image.new("RGBA", rgba.size, bg_color)
        return Image.alpha_composite(background, rgba).convert("L")
    return img.convert("L")


def _detect_and_fix_polarity(gray_arr: np.ndarray) -> Tuple[np.ndarray, bool]:
    """
    Ensure the digit is bright (foreground) on a dark (background) canvas.
    Samples the outer border ring to determine whether the background is light.
    """
    h, w = gray_arr.shape
    if h >= 4 and w >= 4:
        border = np.concatenate([
            gray_arr[0, :],
            gray_arr[-1, :],
            gray_arr[:, 0],
            gray_arr[:, -1],
        ])
        bg_estimate = float(np.median(border))
    else:
        bg_estimate = float(np.median(gray_arr))

    inverted = False
    if bg_estimate > 127.0:
        gray_arr = 255.0 - gray_arr
        inverted = True

    return gray_arr, inverted


def _center_by_mass(canvas: np.ndarray) -> Tuple[np.ndarray, Tuple[float, float]]:
    """Shift a 28x28 grayscale image so its center of mass sits at (13.5, 13.5)."""
    total = float(canvas.sum())
    if total <= BLANK_THRESHOLD_SUM:
        return canvas, (13.5, 13.5)

    ys, xs = np.indices(canvas.shape, dtype=np.float32)
    cy = float((ys * canvas).sum() / total)
    cx = float((xs * canvas).sum() / total)

    shift_y = int(round((MNIST_SIZE - 1) / 2.0 - cy))
    shift_x = int(round((MNIST_SIZE - 1) / 2.0 - cx))

    shifted = np.zeros_like(canvas)
    src_y_start = max(0, -shift_y)
    src_y_end = min(MNIST_SIZE, MNIST_SIZE - shift_y)
    src_x_start = max(0, -shift_x)
    src_x_end = min(MNIST_SIZE, MNIST_SIZE - shift_x)

    dst_y_start = max(0, shift_y)
    dst_y_end = dst_y_start + (src_y_end - src_y_start)
    dst_x_start = max(0, shift_x)
    dst_x_end = dst_x_start + (src_x_end - src_x_start)

    if src_y_end > src_y_start and src_x_end > src_x_start:
        shifted[dst_y_start:dst_y_end, dst_x_start:dst_x_end] = canvas[
            src_y_start:src_y_end, src_x_start:src_x_end
        ]

    # Recompute final center of mass after shift for diagnostics.
    new_total = float(shifted.sum())
    final_cy = float((ys * shifted).sum() / new_total) if new_total > 0 else 13.5
    final_cx = float((xs * shifted).sum() / new_total) if new_total > 0 else 13.5
    return shifted, (final_cx, final_cy)


def preprocess_pil_image(img: Image.Image) -> Tuple[np.ndarray, Dict[str, Any]]:
    """
    Preprocess a PIL Image into a Keras-ready MNIST tensor (1, 28, 28, 1).

    Steps:
      1. Respect EXIF orientation metadata (helpful for phone photos).
      2. Flatten transparency and convert to 8-bit grayscale ('L').
      3. Detect light-background images and invert to white-on-black.
      4. Subtract mild background noise floor and crop to digit bounding box.
      5. Resize aspect-preserving to fit inside a 20x20 box (Lanczos).
      6. Place on a 28x28 black canvas and center using center of mass.
      7. Normalize pixel values to float32 in [0.0, 1.0].

    Returns:
        tensor: np.ndarray of shape (1, 28, 28, 1), dtype float32
        metadata: dictionary with preprocessing diagnostics and 28x28 preview
    """
    original_w, original_h = img.size
    img = ImageOps.exif_transpose(img)
    gray_img = _flatten_transparency(img)
    gray_arr = np.asarray(gray_img, dtype=np.float32)

    gray_arr, inverted = _detect_and_fix_polarity(gray_arr)

    # Suppress subtle compression/paper noise below a low threshold.
    noise_floor = max(12.0, float(np.percentile(gray_arr, 40)))
    cleaned = np.clip((gray_arr - noise_floor) / max(1.0, 255.0 - noise_floor), 0.0, 1.0) * 255.0

    # Find bounding box of ink pixels.
    mask = cleaned > 20.0
    if not np.any(mask):
        raise EmptyImageError("No handwritten digit detected. Please draw or upload a clearer digit.")

    ys, xs = np.where(mask)
    y_min, y_max = int(ys.min()), int(ys.max())
    x_min, x_max = int(xs.min()), int(xs.max())
    crop = cleaned[y_min : y_max + 1, x_min : x_max + 1]

    # Aspect-preserving resize to fit inside 20x20 (MNIST standard).
    crop_h, crop_w = crop.shape
    scale = INNER_BOX_SIZE / float(max(crop_h, crop_w))
    new_w = max(1, int(round(crop_w * scale)))
    new_h = max(1, int(round(crop_h * scale)))

    crop_pil = Image.fromarray(np.uint8(np.clip(crop, 0, 255)), mode="L")
    resized_pil = crop_pil.resize((new_w, new_h), Image.Resampling.LANCZOS)
    resized = np.asarray(resized_pil, dtype=np.float32)

    # Place resized digit onto center of 28x28 canvas.
    canvas = np.zeros((MNIST_SIZE, MNIST_SIZE), dtype=np.float32)
    pad_y = (MNIST_SIZE - new_h) // 2
    pad_x = (MNIST_SIZE - new_w) // 2
    canvas[pad_y : pad_y + new_h, pad_x : pad_x + new_w] = resized

    # Normalize to [0, 1] and re-center by center of mass.
    peak = float(canvas.max())
    if peak <= BLANK_THRESHOLD_SUM:
        raise EmptyImageError("Input image appears blank after normalization.")
    canvas = np.clip(canvas / peak, 0.0, 1.0)

    centered, (com_x, com_y) = _center_by_mass(canvas)
    tensor = centered.astype(np.float32).reshape(1, MNIST_SIZE, MNIST_SIZE, 1)

    active_pixels = int(np.sum(centered > MIN_ACTIVE_PIXEL_VALUE))
    metadata: Dict[str, Any] = {
        "original_width": original_w,
        "original_height": original_h,
        "bounding_box": {"x": x_min, "y": y_min, "w": x_max - x_min + 1, "h": y_max - y_min + 1},
        "resized_to": {"w": new_w, "h": new_h},
        "inverted": inverted,
        "active_pixels": active_pixels,
        "mean_intensity": round(float(centered.mean()), 4),
        "center_of_mass": {"x": round(com_x, 2), "y": round(com_y, 2)},
        "tensor_shape": list(tensor.shape),
        "preview_28x28": np.round(centered, 4).tolist(),
    }
    return tensor, metadata


def preprocess_image_bytes(image_bytes: bytes) -> Tuple[np.ndarray, Dict[str, Any]]:
    """Decode raw image bytes safely in memory and run MNIST preprocessing."""
    if not image_bytes:
        raise EmptyImageError("Empty image payload received.")

    with Image.open(io.BytesIO(image_bytes)) as img:
        img.load()
        return preprocess_pil_image(img)
