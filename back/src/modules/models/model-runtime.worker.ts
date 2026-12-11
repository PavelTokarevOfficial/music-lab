import { parentPort, workerData } from 'node:worker_threads';
import * as ort from 'onnxruntime-node';
import { readFile } from 'node:fs/promises';

interface WorkerData {
  modelPath: string;
  pcmPath: string;
}

function createMelFilters(
  fftSize: number,
  melBins: number,
  sampleRate: number,
): Float64Array[] {
  const hzToMel = (hz: number) => 2595 * Math.log10(1 + hz / 700);
  const melToHz = (mel: number) => 700 * (10 ** (mel / 2595) - 1);
  const lowMel = hzToMel(0);
  const highMel = hzToMel(sampleRate / 2);
  const points = new Float64Array(melBins + 2);
  for (let i = 0; i < points.length; i += 1) {
    points[i] = melToHz(lowMel + ((highMel - lowMel) * i) / (melBins + 1));
  }
  const bins = Array.from(points, (hz) =>
    Math.floor(((fftSize + 1) * hz) / sampleRate),
  );
  const filters = Array.from({ length: melBins }, () =>
    new Float64Array(fftSize / 2),
  );
  for (let melIndex = 0; melIndex < melBins; melIndex += 1) {
    const left = bins[melIndex];
    const center = bins[melIndex + 1];
    const right = bins[melIndex + 2];
    for (let i = left; i < right; i += 1) {
      if (i >= 0 && i < fftSize / 2) {
        filters[melIndex][i] =
          i < center
            ? (i - left) / Math.max(center - left, 1)
            : (right - i) / Math.max(right - center, 1);
      }
    }
  }
  return filters;
}

function fft(realInput: Float64Array): { real: Float64Array; imag: Float64Array } {
  const n = realInput.length;
  const real = new Float64Array(realInput);
  const imag = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i += 1) {
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
    let k = n >> 1;
    while (k <= j) {
      j -= k;
      k >>= 1;
    }
    j += k;
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    const wReal = Math.cos(angle);
    const wImag = Math.sin(angle);
    for (let start = 0; start < n; start += size) {
      let ur = 1;
      let ui = 0;
      const half = size >> 1;
      for (let offset = 0; offset < half; offset += 1) {
        const even = start + offset;
        const odd = even + half;
        const tr = ur * real[odd] - ui * imag[odd];
        const ti = ur * imag[odd] + ui * real[odd];
        real[odd] = real[even] - tr;
        imag[odd] = imag[even] - ti;
        real[even] += tr;
        imag[even] += ti;
        const nextUr = ur * wReal - ui * wImag;
        ui = ur * wImag + ui * wReal;
        ur = nextUr;
      }
    }
  }
  return { real, imag };
}

async function extractFeatureChunks(pcmPath: string): Promise<Float32Array[]> {
  const pcm = await readFile(pcmPath);
  const samples = new Float32Array(pcm.length / 2);
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = pcm.readInt16LE(i * 2) / 32768;
  }
  const frames = 1024;
  const frameSize = 400;
  const hopSize = 160;
  const melBins = 128;
  const fftSize = 512;
  const chunkSize = frames * hopSize;
  const chunkCount = Math.max(1, Math.ceil(samples.length / chunkSize));
  const melFilters = createMelFilters(fftSize, melBins, 16000);
  const chunks: Float32Array[] = [];

  for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex += 1) {
    const chunkStart = chunkIndex * chunkSize;
    const features = new Float32Array(frames * melBins);
    for (let frameIndex = 0; frameIndex < frames; frameIndex += 1) {
      const start = chunkStart + frameIndex * hopSize;
      const real = new Float64Array(fftSize);
      for (let i = 0; i < frameSize && start + i < samples.length; i += 1) {
        const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frameSize - 1));
        real[i] = samples[start + i] * hann;
      }
      const transformed = fft(real);
      const spectrum = new Float64Array(fftSize / 2);
      for (let i = 0; i < spectrum.length; i += 1) {
        spectrum[i] = transformed.real[i] ** 2 + transformed.imag[i] ** 2;
      }
      for (let melIndex = 0; melIndex < melBins; melIndex += 1) {
        let value = 1e-10;
        for (let i = 0; i < spectrum.length; i += 1) {
          value += spectrum[i] * melFilters[melIndex][i];
        }
        features[frameIndex * melBins + melIndex] =
          (Math.log(Math.max(value, 1e-10)) - -4.2677393) / 4.5689974;
      }
      if (frameIndex % 32 === 31 || frameIndex === frames - 1) {
        parentPort?.postMessage({
          kind: 'progress',
          current: frameIndex + 1,
          total: frames,
          stage: 'prepared-frame',
        });
      }
    }
    chunks.push(features);
    parentPort?.postMessage({
      kind: 'progress',
      current: chunkIndex + 1,
      total: chunkCount,
      stage: 'prepared',
    });
  }
  return chunks;
}

async function run(): Promise<void> {
  if (!parentPort) return;
  const data = workerData as WorkerData;
  const featureChunks = await extractFeatureChunks(data.pcmPath);
  const session = await ort.InferenceSession.create(data.modelPath, {
    executionProviders: ['cpu'],
    graphOptimizationLevel: 'all',
    intraOpNumThreads: 1,
    interOpNumThreads: 1,
  });
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  let summedLogits: Float32Array | null = null;
  const total = featureChunks.length;

  for (let index = 0; index < total; index += 1) {
    const output = await session.run({
      [inputName]: new ort.Tensor(
        'float32',
        featureChunks[index],
        [1, 1024, 128],
      ),
    });
    const logits = output[outputName].data as Float32Array;
    if (!summedLogits) summedLogits = new Float32Array(logits);
    else {
      for (let i = 0; i < summedLogits.length; i += 1) {
        summedLogits[i] += logits[i];
      }
    }
    parentPort.postMessage({
      kind: 'progress',
      current: index + 1,
      total,
      stage: 'inference',
    });
  }

  if (!summedLogits) throw new Error('No audio chunks to analyze');
  for (let i = 0; i < summedLogits.length; i += 1) {
    summedLogits[i] /= total;
  }
  parentPort.postMessage({ kind: 'result', logits: Array.from(summedLogits) });
}

void run().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'ONNX worker failed';
  parentPort?.postMessage({ kind: 'error', error: message });
});
