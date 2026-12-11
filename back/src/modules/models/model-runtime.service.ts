import { Injectable, Logger } from '@nestjs/common';
import { readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import ffmpegPath from 'ffmpeg-static';
import { Worker } from 'node:worker_threads';
import { ModelManagerService } from './model-manager.service.js';

export interface GenreProbability {
  genre: string;
  probability: number;
}

@Injectable()
export class ModelRuntimeService {
  private readonly logger = new Logger(ModelRuntimeService.name);

  constructor(private readonly manager: ModelManagerService) {}

  async classify(
    catalogId: string,
    audioPath: string,
    onProgress?: (progress: number, stage: string) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<GenreProbability[]> {
    const installed = await this.manager.getInstalled(catalogId);
    const modelPath = resolve(installed.diskPath, 'onnx/model_quantized.onnx');
    const config = JSON.parse(
      await readFile(resolve(installed.diskPath, 'config.json'), 'utf8'),
    ) as { id2label: Record<string, string> };

    const pcmPath = resolve(tmpdir(), `music-lab-${randomUUID()}.wav`);
    try {
      await onProgress?.(35, 'Decoding audio');
      await this.decodeAudio(audioPath, pcmPath);
      await onProgress?.(50, 'Preparing track windows');
      if (signal?.aborted) throw new Error('Analysis cancelled');
      const logits = await this.runWorker(modelPath, pcmPath, onProgress, signal);
      await onProgress?.(90, 'Calculating probabilities');
      const probabilities = this.softmax(logits);
      const ranked = Array.from(probabilities)
        .map((probability, index) => ({
          genre: config.id2label[String(index)] ?? `Class ${index}`,
          probability,
        }))
        .sort((a, b) => b.probability - a.probability)
        .slice(0, 10);

      this.logger.log(`Classified audio with ${installed.entry.name}`);
      return ranked;
    } finally {
      await rm(pcmPath, { force: true });
    }
  }

  private runWorker(
    modelPath: string,
    pcmPath: string,
    onProgress?: (progress: number, stage: string) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<Float32Array> {
    return new Promise((resolvePromise, reject) => {
      if (signal?.aborted) {
        reject(new Error('Analysis cancelled'));
        return;
      }
      const workerUrl = new URL('./model-runtime.worker.js', import.meta.url);
      const worker = new Worker(workerUrl, {
        workerData: {
          modelPath,
          pcmPath,
        },
      });
      const timeout = setTimeout(() => {
        void worker.terminate();
        reject(new Error('Model inference exceeded the 300-second limit'));
      }, 300_000);
      const abort = () => {
        clearTimeout(timeout);
        void worker.terminate();
        reject(new Error('Analysis cancelled'));
      };
      signal?.addEventListener('abort', abort, { once: true });
      const cleanup = () => signal?.removeEventListener('abort', abort);

      worker.on(
        'message',
        async (
          message:
            | { kind: 'progress'; current: number; total: number; stage: 'prepared' | 'prepared-frame' | 'inference' }
            | { kind: 'result'; logits: number[] }
            | { kind: 'error'; error: string },
        ) => {
          if (message.kind === 'progress') {
            if (signal?.aborted) return;
            if (message.stage === 'prepared') {
              const progress = 50 + Math.floor((message.current / message.total) * 15);
              await onProgress?.(
                progress,
                `Prepared window ${message.current} of ${message.total}`,
              );
            } else if (message.stage === 'prepared-frame') {
              const progress = 50 + Math.floor((message.current / message.total) * 15);
              await onProgress?.(
                progress,
                `Prepared feature frame ${message.current} of ${message.total}`,
              );
            } else {
              const progress = 70 + Math.floor((message.current / message.total) * 20);
              await onProgress?.(
                progress,
                `Analyzing window ${message.current} of ${message.total}`,
              );
            }
            return;
          }
          clearTimeout(timeout);
          cleanup();
          void worker.terminate();
          if (message.kind === 'error') {
            reject(new Error(message.error));
            return;
          }
          resolvePromise(new Float32Array(message.logits));
        },
      );
      worker.once('error', (error) => {
        clearTimeout(timeout);
        cleanup();
        reject(error);
      });
      worker.once('exit', (code) => {
        if (code !== 0) {
          clearTimeout(timeout);
          cleanup();
          reject(new Error(`ONNX worker exited with code ${code}`));
        }
      });
    });
  }

  private decodeAudio(inputPath: string, outputPath: string): Promise<void> {
    return new Promise((resolvePromise, reject) => {
      const binaryPath = ffmpegPath as unknown as string;
      if (!binaryPath) return reject(new Error('FFmpeg binary is unavailable'));
      const ffmpeg = spawn(binaryPath, [
        '-v',
        'error',
        '-i',
        inputPath,
        '-t',
        '600',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-f',
        's16le',
        '-y',
        outputPath,
      ]);
      let stderr = '';
      ffmpeg.stderr?.on('data', (chunk: Buffer) => {
        stderr += String(chunk);
      });
      ffmpeg.on('error', reject);
      ffmpeg.on('close', (code: number | null) => {
        if (code === 0) resolvePromise();
        else reject(new Error(`Audio decoding failed: ${stderr || `exit ${code}`}`));
      });
    });
  }

  private async extractFeatures(
    pcmPath: string,
    onProgress?: (progress: number, stage: string) => void | Promise<void>,
  ): Promise<Float32Array[]> {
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
    const melFilters = this.createMelFilters(fftSize, melBins, 16000);
    const featureChunks: Float32Array[] = [];

    for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex += 1) {
      const chunkStart = chunkIndex * chunkSize;
      const features = new Float32Array(frames * melBins);
      for (let frameIndex = 0; frameIndex < frames; frameIndex += 1) {
        if (frameIndex % 16 === 0) {
          await new Promise<void>((resolvePromise) => setImmediate(resolvePromise));
        }
        const start = chunkStart + frameIndex * hopSize;
        const real = new Float64Array(fftSize);
        for (let i = 0; i < frameSize && start + i < samples.length; i += 1) {
          const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frameSize - 1));
          real[i] = samples[start + i] * hann;
        }
        const fft = this.fft(real);
        const spectrum = new Float64Array(fftSize / 2);
        for (let i = 0; i < spectrum.length; i += 1) {
          spectrum[i] = fft.real[i] ** 2 + fft.imag[i] ** 2;
        }
        for (let melIndex = 0; melIndex < melBins; melIndex += 1) {
          let value = 1e-10;
          for (let i = 0; i < spectrum.length; i += 1) {
            value += spectrum[i] * melFilters[melIndex][i];
          }
          features[frameIndex * melBins + melIndex] =
            (Math.log(Math.max(value, 1e-10)) - -4.2677393) / 4.5689974;
        }
      }
      featureChunks.push(features);
      const progress = 50 + Math.floor(((chunkIndex + 1) / chunkCount) * 15);
      await onProgress?.(
        progress,
        `Prepared window ${chunkIndex + 1} of ${chunkCount}`,
      );
    }
    return featureChunks;
  }

  private createMelFilters(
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

  private fft(realInput: Float64Array): { real: Float64Array; imag: Float64Array } {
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

  private softmax(logits: Float32Array): Float32Array {
    let max = -Infinity;
    for (const value of logits) max = Math.max(max, value);
    const probabilities = new Float32Array(logits.length);
    let sum = 0;
    for (let i = 0; i < logits.length; i += 1) {
      probabilities[i] = Math.exp(logits[i] - max);
      sum += probabilities[i];
    }
    for (let i = 0; i < probabilities.length; i += 1) {
      probabilities[i] /= sum;
    }
    return probabilities;
  }
}
