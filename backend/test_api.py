"""
DigitVision AI — Sample Test Suite
----------------------------------
Verifies image preprocessing invariants and Flask API request/response
contracts. Uses a lightweight stub model for deterministic API unit tests
and optionally validates the real trained `digit_model.keras` if present.

Run with:
    pytest backend/test_api.py -v
"""

from __future__ import annotations

import base64
import io
from pathlib import Path

import numpy as np
import pytest
from PIL import Image, ImageDraw

from app import create_app
from preprocessing import EmptyImageError, preprocess_image_bytes


def _make_digit_png(
    digit_text: str = "7",
    bg: int = 0,
    fg: int = 255,
    mode: str = "L",
    size: tuple[int, int] = (140, 140),
) -> bytes:
    """Create a synthetic image containing a clean stroke-based digit."""
    img = Image.new(mode, size, bg if mode == "L" else (bg, bg, bg, 255))
    draw = ImageDraw.Draw(img)
    fill = fg if mode == "L" else (fg, fg, fg, 255)

    # Simple vector strokes for test digits 0, 1, 7.
    w, h = size
    if digit_text == "7":
        draw.line([(w * 0.25, h * 0.22), (w * 0.75, h * 0.22)], fill=fill, width=12)
        draw.line([(w * 0.75, h * 0.22), (w * 0.42, h * 0.80)], fill=fill, width=12)
    elif digit_text == "1":
        draw.line([(w * 0.50, h * 0.18), (w * 0.50, h * 0.82)], fill=fill, width=12)
    else:
        draw.ellipse([w * 0.25, h * 0.18, w * 0.75, h * 0.82], outline=fill, width=12)

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _to_data_url(raw_bytes: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(raw_bytes).decode("ascii")


def test_preprocess_white_on_black_shape_and_range():
    raw = _make_digit_png("7", bg=0, fg=255)
    tensor, meta = preprocess_image_bytes(raw)
    assert tensor.shape == (1, 28, 28, 1)
    assert tensor.dtype == np.float32
    assert 0.0 <= float(tensor.min()) <= float(tensor.max()) <= 1.0
    assert meta["inverted"] is False
    assert meta["active_pixels"] > 20


def test_preprocess_black_on_white_auto_inverts():
    raw = _make_digit_png("1", bg=255, fg=0)
    tensor, meta = preprocess_image_bytes(raw)
    assert tensor.shape == (1, 28, 28, 1)
    assert meta["inverted"] is True
    assert tensor.mean() < 0.5  # Background must stay dark after inversion.


def test_preprocess_rgba_flattening():
    raw = _make_digit_png("0", bg=0, fg=255, mode="RGBA")
    tensor, meta = preprocess_image_bytes(raw)
    assert tensor.shape == (1, 28, 28, 1)
    assert meta["active_pixels"] > 30


def test_preprocess_blank_image_raises():
    blank = Image.new("L", (28, 28), 0)
    buf = io.BytesIO()
    blank.save(buf, format="PNG")
    with pytest.raises(EmptyImageError):
        preprocess_image_bytes(buf.getvalue())


def test_api_health_endpoint():
    app = create_app()
    client = app.test_client()
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.get_json()
    assert body["connected"] is True
    assert body["input_shape"] == [1, 28, 28, 1]


def test_api_rejects_invalid_payload():
    class _DummyModel:
        name = "Dummy"

        def predict(self, x, verbose=0):
            return np.full((1, 10), 0.1, dtype=np.float32)

    app = create_app()
    app.config["MODEL"] = _DummyModel()
    client = app.test_client()

    resp = client.post("/api/predict", json={"image": "not-valid-base64!!!"})
    assert resp.status_code == 400


def test_api_predict_json_contract():
    class _ContractTestModel:
        name = "ContractTestModel"

        def predict(self, x, verbose=0):
            assert x.shape == (1, 28, 28, 1)
            probs = np.array([[0.01, 0.01, 0.02, 0.01, 0.01, 0.01, 0.01, 0.90, 0.01, 0.01]], dtype=np.float32)
            return probs

    app = create_app()
    app.config["MODEL"] = _ContractTestModel()
    client = app.test_client()

    raw = _make_digit_png("7")
    resp = client.post("/api/predict", json={"image": _to_data_url(raw)})
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["predicted_digit"] == 7
    assert len(data["probabilities"]) == 10
    assert abs(sum(data["probabilities"]) - 1.0) < 1e-3
    assert data["preprocessing"]["tensor_shape"] == [1, 28, 28, 1]


def test_api_predict_multipart_upload():
    class _ContractTestModel:
        name = "ContractTestModel"

        def predict(self, x, verbose=0):
            probs = np.array([[0.01, 0.91, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01]], dtype=np.float32)
            return probs

    app = create_app()
    app.config["MODEL"] = _ContractTestModel()
    client = app.test_client()

    raw = _make_digit_png("1")
    resp = client.post(
        "/api/predict",
        data={"file": (io.BytesIO(raw), "digit_one.png")},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 200
    assert resp.get_json()["predicted_digit"] == 1


@pytest.mark.skipif(
    not (Path(__file__).resolve().parent / "digit_model.keras").exists(),
    reason="digit_model.keras not trained yet — run python backend/train_model.py",
)
def test_trained_model_end_to_end():
    sample_path = Path(__file__).resolve().parent / "samples" / "sample_7.png"
    if not sample_path.exists():
        pytest.skip("Sample MNIST images not generated yet.")
    app = create_app()
    client = app.test_client()
    with open(sample_path, "rb") as fh:
        resp = client.post(
            "/api/predict",
            data={"file": (fh, "sample_7.png")},
            content_type="multipart/form-data",
        )
    assert resp.status_code == 200
    data = resp.get_json()
    assert 0 <= data["predicted_digit"] <= 9
    assert 0.0 <= data["confidence"] <= 1.0
