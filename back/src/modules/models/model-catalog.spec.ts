import { describe, expect, it } from 'vitest';
import { MODEL_CATALOG } from './model-catalog.js';

describe('MODEL_CATALOG', () => {
  it('contains only explicitly configured ONNX models', () => {
    expect(MODEL_CATALOG.length).toBeGreaterThan(0);
    for (const model of MODEL_CATALOG) {
      expect(model.format).toBe('ONNX');
      expect(model.runtime).toBe('onnxruntime-node');
      expect(model.repository).not.toContain(' ');
      expect(model.files.some((file) => file.required)).toBe(true);
    }
  });

  it('lists exact required model files', () => {
    const model = MODEL_CATALOG.find((item) => item.id === 'ast-audioset');
    expect(model?.files.map((file) => file.relativePath)).toEqual([
      'onnx/model_quantized.onnx',
      'config.json',
      'preprocessor_config.json',
    ]);
  });
});
