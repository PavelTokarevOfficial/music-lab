export interface ModelFileRequirement {
  relativePath: string;
  required: boolean;
  purpose: string;
}

export interface ModelCatalogEntry {
  id: string;
  name: string;
  description: string;
  task: string;
  repository: string;
  version: string;
  format: 'ONNX';
  runtime: 'onnxruntime-node';
  estimatedSizeBytes: number;
  files: ModelFileRequirement[];
  parameters: Record<string, string | number | boolean>;
}

export const MODEL_CATALOG: readonly ModelCatalogEntry[] = [
  {
    id: 'ast-audioset',
    name: 'AST AudioSet',
    description:
      'Audio Spectrogram Transformer fine-tuned for 527 AudioSet classes, including music and musical instruments.',
    task: 'audio-classification',
    repository: 'Xenova/ast-finetuned-audioset-10-10-0.4593',
    version: 'main',
    format: 'ONNX',
    runtime: 'onnxruntime-node',
    estimatedSizeBytes: 91_000_000,
    files: [
      {
        relativePath: 'onnx/model_quantized.onnx',
        required: true,
        purpose: 'Quantized ONNX inference model',
      },
      {
        relativePath: 'config.json',
        required: true,
        purpose: 'Model metadata and class labels',
      },
      {
        relativePath: 'preprocessor_config.json',
        required: true,
        purpose: 'Audio preprocessing parameters',
      },
    ],
    parameters: {
      samplingRate: 16000,
      numMelBins: 128,
      maxLength: 1024,
      mean: -4.2677393,
      std: 4.5689974,
    },
  },
] as const;
