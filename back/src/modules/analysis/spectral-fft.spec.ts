import { describe, expect, it } from 'vitest';
import { fftRadix2 } from './spectral-fft.js';

describe('fftRadix2', () => {
  it('finishes a 512-point transform and preserves an impulse spectrum', () => {
    const input = new Float64Array(512);
    input[0] = 1;

    const output = fftRadix2(input);

    expect(output.real).toHaveLength(512);
    expect(output.imag).toHaveLength(512);
    for (let i = 0; i < 512; i += 1) {
      expect(output.real[i]).toBeCloseTo(1, 10);
      expect(output.imag[i]).toBeCloseTo(0, 10);
    }
  });
});
