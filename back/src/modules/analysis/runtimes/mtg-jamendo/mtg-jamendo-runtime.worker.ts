import { parentPort, workerData } from 'node:worker_threads';
import * as ort from 'onnxruntime-node';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fftRadix2 } from '../../spectral-fft.js';

interface WorkerData {
  pcmPath: string;
  modelDirectory: string;
}

function slaneyMel(hz: number): number {
  return hz < 1000 ? hz / (200 / 3) : 15 + Math.log(hz / 1000) / (Math.log(6.4) / 27);
}

function slaneyMelToHz(mel: number): number {
  return mel < 15 ? mel * (200 / 3) : 1000 * Math.exp((Math.log(6.4) / 27) * (mel - 15));
}

function createMelFilters(): Array<{ values: Float64Array; start: number }> {
  const filters = Array.from({ length: 96 }, () => ({ values: new Float64Array(257), start: 0 }));
  const maxMel = slaneyMel(8000);
  const points = Array.from({ length: 98 }, (_, i) => slaneyMelToHz((maxMel * i) / 97));
  for (let band = 0; band < 96; band += 1) {
    const [left, center, right] = [points[band], points[band + 1], points[band + 2]];
    let first = 257;
    let last = 0;
    for (let bin = 0; bin < 257; bin += 1) {
      const hz = (bin * 16000) / 512;
      const triangle = hz < center ? (hz - left) / (center - left) : (right - hz) / (right - center);
      const weight = Math.max(0, triangle) * (2 / (right - left));
      filters[band].values[bin] = weight;
      if (weight > 0) { first = Math.min(first, bin); last = bin; }
    }
    filters[band].start = first === 257 ? 0 : first;
    filters[band].values = filters[band].values.slice(filters[band].start, last + 1);
  }
  return filters;
}

async function run(): Promise<void> {
  if (!parentPort) return;
  const data = workerData as WorkerData;
  const startedAt = Date.now();
  const report = (percent: number, stage: string) => parentPort?.postMessage({ kind: 'progress', percent, stage });
  const log = (message: string) => parentPort?.postMessage({ kind: 'log', level: 'log', message });
  const pcm = await readFile(data.pcmPath);
  if (pcm.length < 2) throw new Error('Decoded audio contains no PCM samples');
  const samples = new Float32Array(pcm.length / 2);
  for (let i = 0; i < samples.length; i += 1) samples[i] = pcm.readInt16LE(i * 2) / 32768;

  const filters = createMelFilters();
  const melFrames: Float32Array[] = [];
  const frameCount = Math.ceil(samples.length / 256);
  log(`Preprocessing ${samples.length} samples (${(samples.length / 16000).toFixed(2)} seconds) into ${frameCount} mel frames`);
  report(38, `Preparing mel frames 0/${frameCount}`);
  let checkpointAt = Date.now();
  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const frame = new Float64Array(512);
    const center = frameIndex * 256;
    for (let i = 0; i < 512; i += 1) {
      const sampleIndex = center - 256 + i;
      if (sampleIndex >= 0 && sampleIndex < samples.length) {
        frame[i] = samples[sampleIndex] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 511));
      }
    }
    const spectrum = fftRadix2(frame);
    const mel = new Float32Array(96);
    for (let band = 0; band < 96; band += 1) {
      const filter = filters[band];
      let energy = 0;
      for (let offset = 0; offset < filter.values.length; offset += 1) {
        const bin = filter.start + offset;
        energy += (spectrum.real[bin] ** 2 + spectrum.imag[bin] ** 2) * filter.values[offset];
      }
      mel[band] = Math.log10(10000 * energy + 1);
    }
    melFrames.push(mel);
    if (frameIndex % 128 === 127 || frameIndex === frameCount - 1) {
      const now = Date.now();
      log(`Mel extraction checkpoint ${frameIndex + 1}/${frameCount}: ${now - checkpointAt}ms`);
      checkpointAt = now;
      report(38 + Math.floor(((frameIndex + 1) / frameCount) * 20), `Preparing mel frames ${frameIndex + 1}/${frameCount}`);
      await new Promise<void>((done) => setImmediate(done));
    }
  }
  if (melFrames.length < 128) throw new Error('Audio is too short for the 128-frame Discogs-EffNet input');

  const extractorPath = resolve(data.modelDirectory, 'feature-extractor/discogs-effnet-bsdynamic-1.onnx');
  const headPath = resolve(data.modelDirectory, 'classification-head/mtg_jamendo_genre-discogs-effnet-1.onnx');
  report(60, 'Loading Discogs-EffNet and MTG-Jamendo ONNX sessions');
  const extractor = await ort.InferenceSession.create(extractorPath, {
    executionProviders: ['cpu'], graphOptimizationLevel: 'all', intraOpNumThreads: 1, interOpNumThreads: 1,
  });
  const head = await ort.InferenceSession.create(headPath, {
    executionProviders: ['cpu'], graphOptimizationLevel: 'all', intraOpNumThreads: 1, interOpNumThreads: 1,
  });
  const embeddingOutput = extractor.outputNames.find((name) => name.includes(':1')) ?? extractor.outputNames[1];
  const extractorInput = extractor.inputNames[0];
  const headInput = head.inputNames[0];
  const headOutput = head.outputNames[0];
  if (!extractorInput || !embeddingOutput || !headInput || !headOutput) {
    throw new Error(`ONNX tensor contract incomplete. extractor inputs=${extractor.inputNames}; outputs=${extractor.outputNames}; head inputs=${head.inputNames}; outputs=${head.outputNames}`);
  }
  log(`EffNet tensors inputs=[${extractor.inputNames}] outputs=[${extractor.outputNames}]; head inputs=[${head.inputNames}] outputs=[${head.outputNames}]`);

  const patchStarts = Array.from({ length: Math.floor((melFrames.length - 128) / 62) + 1 }, (_, index) => index * 62);
  const embeddings: Float32Array[] = [];
  for (let index = 0; index < patchStarts.length; index += 1) {
    const features = new Float32Array(128 * 96);
    for (let frame = 0; frame < 128; frame += 1) features.set(melFrames[patchStarts[index] + frame], frame * 96);
    const outputs = await extractor.run({ [extractorInput]: new ort.Tensor('float32', features, [1, 128, 96]) });
    const raw = outputs[embeddingOutput]?.data as Float32Array | undefined;
    if (!raw || raw.length < 1280) throw new Error(`EffNet embedding output has ${raw?.length ?? 0} values; expected 1280 or more`);
    embeddings.push(raw.slice(raw.length - 1280));
    report(60 + Math.floor(((index + 1) / patchStarts.length) * 17), `Extracting embeddings ${index + 1}/${patchStarts.length}`);
  }

  const scores = new Float32Array(87);
  for (let index = 0; index < embeddings.length; index += 1) {
    const outputs = await head.run({ [headInput]: new ort.Tensor('float32', embeddings[index], [1, 1280]) });
    const prediction = outputs[headOutput]?.data as Float32Array | undefined;
    if (!prediction || prediction.length !== 87) throw new Error(`Genre head returned ${prediction?.length ?? 0} scores; expected 87`);
    for (let genre = 0; genre < 87; genre += 1) scores[genre] += prediction[genre];
    report(77 + Math.floor(((index + 1) / embeddings.length) * 17), `Classifying genre window ${index + 1}/${embeddings.length}`);
  }
  for (let genre = 0; genre < scores.length; genre += 1) scores[genre] /= embeddings.length;
  log(`MTG-Jamendo inference finished in ${Date.now() - startedAt}ms; windows=${embeddings.length}`);
  parentPort.postMessage({ kind: 'result', scores: Array.from(scores) });
}

void run().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'MTG-Jamendo worker failed';
  parentPort?.postMessage({ kind: 'log', level: 'warn', message: `${message}${error instanceof Error && error.stack ? `\n${error.stack}` : ''}` });
  parentPort?.postMessage({ kind: 'error', error: message });
});
