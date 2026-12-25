"""
DigitVision AI — CNN Training & Evaluation Script
-------------------------------------------------
Trains a Convolutional Neural Network on the official MNIST dataset
(60,000 training images, 10,000 test images), saves the best model to
`digit_model.keras`, and writes verified evaluation metrics to
`model_metrics.json` (never hardcoded).

Usage:
    python backend/train_model.py
    python backend/train_model.py --epochs 15 --batch-size 128
"""

from __future__ import annotations

import argparse
import json
import os
import time
from pathlib import Path
from typing import Dict, List

import numpy as np
import tensorflow as tf
from PIL import Image
from sklearn.metrics import classification_report, confusion_matrix
from tensorflow import keras
from tensorflow.keras import layers

# Resolve paths relative to this script so it works from any cwd.
BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "digit_model.keras"
METRICS_PATH = BASE_DIR / "model_metrics.json"
SAMPLES_DIR = BASE_DIR / "samples"


def set_reproducible_seed(seed: int = 42) -> None:
    np.random.seed(seed)
    tf.random.set_seed(seed)


def load_mnist_data():
    """Download/load MNIST and normalize pixel values to float32 [0, 1]."""
    (x_train, y_train), (x_test, y_test) = keras.datasets.mnist.load_data()

    x_train = (x_train.astype("float32") / 255.0)[..., np.newaxis]
    x_test = (x_test.astype("float32") / 255.0)[..., np.newaxis]
    return (x_train, y_train), (x_test, y_test)


def save_sample_images(x_test: np.ndarray, y_test: np.ndarray) -> None:
    """Save one authentic MNIST test image per digit (0-9) for testing."""
    SAMPLES_DIR.mkdir(parents=True, exist_ok=True)
    seen = set()
    for img, label in zip(x_test, y_test):
        digit = int(label)
        if digit in seen:
            continue
        seen.add(digit)
        arr = np.uint8(np.clip(img.squeeze() * 255.0, 0, 255))
        Image.fromarray(arr, mode="L").save(SAMPLES_DIR / f"sample_{digit}.png")
        if len(seen) == 10:
            break


def build_cnn_model() -> keras.Model:
    """
    Build the DigitVision AI CNN architecture:
      - Input (28, 28, 1)
      - Gentle training-only spatial augmentation (improves mouse/canvas robustness)
      - Block 1: Conv2D(32) -> BatchNorm -> Conv2D(32) -> MaxPooling2D -> Dropout(0.25)
      - Block 2: Conv2D(64) -> BatchNorm -> Conv2D(64) -> MaxPooling2D -> Dropout(0.25)
      - Classifier: Flatten -> Dense(128) -> BatchNorm -> Dropout(0.5) -> Softmax(10)
    """
    data_augmentation = keras.Sequential(
        [
            layers.RandomRotation(0.06, fill_mode="constant", fill_value=0.0),
            layers.RandomTranslation(0.08, 0.08, fill_mode="constant", fill_value=0.0),
            layers.RandomZoom(0.08, fill_mode="constant", fill_value=0.0),
        ],
        name="data_augmentation",
    )

    model = keras.Sequential(
        [
            layers.Input(shape=(28, 28, 1), name="input_image"),
            data_augmentation,
            # Feature extraction block 1
            layers.Conv2D(32, (3, 3), activation="relu", padding="same", name="conv2d_1"),
            layers.BatchNormalization(name="batch_norm_1"),
            layers.Conv2D(32, (3, 3), activation="relu", padding="same", name="conv2d_2"),
            layers.MaxPooling2D((2, 2), name="max_pool_1"),
            layers.Dropout(0.25, name="dropout_1"),
            # Feature extraction block 2
            layers.Conv2D(64, (3, 3), activation="relu", padding="same", name="conv2d_3"),
            layers.BatchNormalization(name="batch_norm_2"),
            layers.Conv2D(64, (3, 3), activation="relu", padding="same", name="conv2d_4"),
            layers.MaxPooling2D((2, 2), name="max_pool_2"),
            layers.Dropout(0.25, name="dropout_2"),
            # Classification head
            layers.Flatten(name="flatten"),
            layers.Dense(128, activation="relu", name="dense_1"),
            layers.BatchNormalization(name="batch_norm_3"),
            layers.Dropout(0.5, name="dropout_3"),
            layers.Dense(10, activation="softmax", name="softmax_output"),
        ],
        name="DigitVision_CNN",
    )

    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model


def serialize_layer_summary(model: keras.Model) -> List[Dict]:
    """Extract real layer metadata directly from the built Keras model."""
    summary = []
    for layer in model.layers:
        if layer.name == "data_augmentation":
            continue
        output_shape = getattr(layer, "output", None)
        shape_list = [int(d) if d is not None else -1 for d in output_shape.shape] if output_shape is not None else []
        summary.append(
            {
                "name": layer.name,
                "type": layer.__class__.__name__,
                "output_shape": shape_list,
                "params": int(layer.count_params()),
            }
        )
    return summary


def train_and_evaluate(epochs: int = 12, batch_size: int = 128, validation_split: float = 0.1) -> None:
    set_reproducible_seed(42)

    print("Loading MNIST dataset...")
    (x_train, y_train), (x_test, y_test) = load_mnist_data()
    print(f"Training samples: {len(x_train):,} | Test samples: {len(x_test):,}")

    save_sample_images(x_test, y_test)

    model = build_cnn_model()
    model.summary()

    callbacks = [
        keras.callbacks.ModelCheckpoint(
            filepath=str(MODEL_PATH),
            monitor="val_accuracy",
            mode="max",
            save_best_only=True,
            verbose=1,
        ),
        keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss",
            factor=0.5,
            patience=2,
            min_lr=1e-5,
            verbose=1,
        ),
        keras.callbacks.EarlyStopping(
            monitor="val_accuracy",
            patience=4,
            restore_best_weights=True,
            verbose=1,
        ),
    ]

    print(f"\nStarting training for up to {epochs} epochs (batch_size={batch_size})...")
    start_time = time.perf_counter()
    history = model.fit(
        x_train,
        y_train,
        batch_size=batch_size,
        epochs=epochs,
        validation_split=validation_split,
        callbacks=callbacks,
        verbose=1,
    )
    training_duration_s = round(time.perf_counter() - start_time, 2)

    # Reload the best checkpoint to ensure metrics reflect saved artifact.
    best_model = keras.models.load_model(str(MODEL_PATH)) if MODEL_PATH.exists() else model

    print("\nEvaluating best model on untouched MNIST test set (10,000 images)...")
    test_loss, test_accuracy = best_model.evaluate(x_test, y_test, verbose=0)
    print(f"Test Loss: {test_loss:.4f} | Test Accuracy: {test_accuracy * 100:.2f}%")

    y_probs = best_model.predict(x_test, batch_size=256, verbose=0)
    y_pred = np.argmax(y_probs, axis=1)

    cm = confusion_matrix(y_test, y_pred).tolist()
    report = classification_report(
        y_test,
        y_pred,
        target_names=[str(d) for d in range(10)],
        output_dict=True,
        zero_division=0,
    )

    per_class = [
        {
            "digit": d,
            "precision": round(float(report[str(d)]["precision"]), 4),
            "recall": round(float(report[str(d)]["recall"]), 4),
            "f1_score": round(float(report[str(d)]["f1-score"]), 4),
            "support": int(report[str(d)]["support"]),
        }
        for d in range(10)
    ]

    trainable_params = int(
        np.sum([np.prod(v.shape) for v in best_model.trainable_weights])
    )
    total_params = int(best_model.count_params())

    metrics_payload = {
        "model_name": best_model.name,
        "model_file": MODEL_PATH.name,
        "framework": f"TensorFlow {tf.__version__}",
        "dataset": "MNIST",
        "train_samples": int(len(x_train) * (1.0 - validation_split)),
        "val_samples": int(len(x_train) * validation_split),
        "test_samples": int(len(x_test)),
        "epochs_completed": len(history.history.get("accuracy", [])),
        "batch_size": batch_size,
        "training_time_seconds": training_duration_s,
        "test_accuracy": round(float(test_accuracy), 6),
        "test_loss": round(float(test_loss), 6),
        "total_params": total_params,
        "trainable_params": trainable_params,
        "history": {
            "accuracy": [round(float(x), 6) for x in history.history.get("accuracy", [])],
            "val_accuracy": [round(float(x), 6) for x in history.history.get("val_accuracy", [])],
            "loss": [round(float(x), 6) for x in history.history.get("loss", [])],
            "val_loss": [round(float(x), 6) for x in history.history.get("val_loss", [])],
        },
        "confusion_matrix": cm,
        "per_class_metrics": per_class,
        "layers": serialize_layer_summary(best_model),
        "evaluated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }

    with open(METRICS_PATH, "w", encoding="utf-8") as fh:
        json.dump(metrics_payload, fh, indent=2)

    print(f"\nSaved trained model to: {MODEL_PATH}")
    print(f"Saved evaluation metrics to: {METRICS_PATH}")
    print(f"Saved 10 MNIST test samples to: {SAMPLES_DIR}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train DigitVision AI CNN on MNIST.")
    parser.add_argument("--epochs", type=int, default=12, help="Maximum training epochs.")
    parser.add_argument("--batch-size", type=int, default=128, help="Mini-batch size.")
    parser.add_argument("--val-split", type=float, default=0.1, help="Validation split fraction.")
    args = parser.parse_args()

    # Keep TensorFlow logs tidy in terminal output.
    os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
    train_and_evaluate(epochs=args.epochs, batch_size=args.batch_size, validation_split=args.val_split)
