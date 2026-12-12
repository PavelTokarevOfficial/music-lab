export interface FourierTransform {
  real: Float64Array;
  imag: Float64Array;
}

export function fftRadix2(input: Float64Array): FourierTransform {
  const n = input.length;
  if (n < 2 || (n & (n - 1)) !== 0) {
    throw new Error(`FFT length must be a power of two; received ${n}`);
  }
  const real = new Float64Array(input);
  const imag = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i += 1) {
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
    let bit = n >> 1;
    while (bit > 0 && bit <= j) {
      j -= bit;
      bit >>= 1;
    }
    j += bit;
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let start = 0; start < n; start += size) {
      let ur = 1;
      let ui = 0;
      for (let offset = 0; offset < size / 2; offset += 1) {
        const even = start + offset;
        const odd = even + size / 2;
        const tr = ur * real[odd] - ui * imag[odd];
        const ti = ur * imag[odd] + ui * real[odd];
        real[odd] = real[even] - tr;
        imag[odd] = imag[even] - ti;
        real[even] += tr;
        imag[even] += ti;
        const nextUr = ur * wr - ui * wi;
        const nextUi = ur * wi + ui * wr;
        ur = nextUr;
        ui = nextUi;
      }
    }
  }
  return { real, imag };
}
