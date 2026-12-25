export type AppTab = 'playground' | 'performance' | 'about' | 'setup';

export interface PreprocessingDiagnostics {
  original_width: number;
  original_height: number;
  bounding_box: { x: number; y: number; w: number; h: number };
  resized_to: { w: number; h: number };
  inverted: boolean;
  active_pixels: number;
  mean_intensity: number;
  center_of_mass: { x: number; y: number };
  tensor_shape: number[];
  preview_28x28: number[][];
}

export interface PredictionResponse {
  predicted_digit: number;
  confidence: number;
  confidence_percent: number;
  probabilities: number[];
  inference_time_ms: number;
  preprocessing: PreprocessingDiagnostics;
}

export interface HealthResponse {
  status?: string;
  connected: boolean;
  model_loaded?: boolean;
  model_file?: string;
  model_error?: string | null;
  metrics_available?: boolean;
  tensorflow_version?: string | null;
  input_shape?: number[];
  error?: string;
  hint?: string;
  target?: string;
}

export interface PerClassMetric {
  digit: number;
  precision: number;
  recall: number;
  f1_score: number;
  support: number;
}

export interface ModelLayerSummary {
  name: string;
  type: string;
  output_shape: number[];
  params: number;
}

export interface ModelMetrics {
  model_name: string;
  model_file: string;
  framework: string;
  dataset: string;
  train_samples: number;
  val_samples: number;
  test_samples: number;
  epochs_completed: number;
  batch_size: number;
  training_time_seconds: number;
  test_accuracy: number;
  test_loss: number;
  total_params: number;
  trainable_params: number;
  history: {
    accuracy: number[];
    val_accuracy: number[];
    loss: number[];
    val_loss: number[];
  };
  confusion_matrix: number[][];
  per_class_metrics: PerClassMetric[];
  layers: ModelLayerSummary[];
  evaluated_at: string;
}

export interface BackendFileMeta {
  id: string;
  label: string;
  archivePath: string;
  language: string;
  description: string;
  exists: boolean;
  sizeBytes: number;
}

export interface BackendFileDetail extends BackendFileMeta {
  content: string;
}

export interface LocalPreprocessResult {
  tensor28x28: number[][];
  previewDataUrl: string;
  uploadDataUrl: string;
  diagnostics: PreprocessingDiagnostics;
  isBlank: boolean;
}
