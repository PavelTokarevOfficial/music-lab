import { Injectable, Logger } from '@nestjs/common';
import { readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import ffmpegPath from 'ffmpeg-static';
import { Worker } from 'node:worker_threads';
import type { AnalysisRuntime, AnalysisRuntimeResult } from '../analysis-runtime.js';

export const MTG_JAMENDO_MODEL_NAME = 'MTG-Jamendo Genre';
export const MTG_JAMENDO_MODEL_VERSION = '1';
const MODELS_ROOT = process.env.MODELS_DIR
  ? resolve(process.env.MODELS_DIR)
  : resolve(process.cwd(), 'models');
const MODEL_DIRECTORY = resolve(MODELS_ROOT, 'mtg-jamendo');
const CLASS_METADATA = resolve(
  MODEL_DIRECTORY,
  'classification-head/mtg_jamendo_genre-discogs-effnet-1.json',
);

interface WorkerMessage {
  kind: 'progress' | 'log' | 'result' | 'error';
  percent?: number;
  stage?: string;
  level?: 'log' | 'warn';
  message?: string;
  scores?: number[];
  error?: string;
}

export interface GenreProbability {
  genre: string;
  probability: number;
}

@Injectable()
export class MtgJamendoRuntimeService implements AnalysisRuntime {
  private readonly logger = new Logger(MtgJamendoRuntimeService.name);
  readonly kind = 'mtg-jamendo-genre';
  readonly modelName = MTG_JAMENDO_MODEL_NAME;
  readonly modelVersion = MTG_JAMENDO_MODEL_VERSION;

  async analyze(
    audioPath: string,
    onProgress?: (progress: number, stage: string) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<AnalysisRuntimeResult> {
    const genres = await this.classify(audioPath, onProgress, signal);
    return {
      payload: { genres },
      legacyGenres: genres,
    };
  }

  async classify(
    audioPath: string,
    onProgress?: (progress: number, stage: string) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<GenreProbability[]> {
    const metadata = JSON.parse(await readFile(CLASS_METADATA, 'utf8')) as {
      classes?: string[];
    };
    if (!metadata.classes || metadata.classes.length !== 87) {
      throw new Error('MTG-Jamendo metadata must contain exactly 87 classes');
    }

    const pcmPath = resolve(tmpdir(), `music-lab-${randomUUID()}.pcm`);
    try {
      await onProgress?.(30, 'Decoding audio to 16 kHz mono');
      const decodeStarted = Date.now();
      await this.decodeAudio(audioPath, pcmPath);
      this.logger.log(`Audio decode completed in ${Date.now() - decodeStarted}ms`);
      if (signal?.aborted) throw new Error('Analysis cancelled');

      const scores = await this.runWorker(pcmPath, onProgress, signal);
      if (scores.length !== metadata.classes.length) {
        throw new Error(`Jamendo returned ${scores.length} scores for ${metadata.classes.length} labels`);
      }
      await onProgress?.(95, 'Ranking 87 genre scores');
      const rankedGenres = Array.from(scores, (probability, index) => ({
        genre: metadata.classes![index],
        probability,
      }))
        .sort((a, b) => b.probability - a.probability)
        .slice(0, 15);
      return rankedGenres;
    } finally {
      await rm(pcmPath, { force: true });
    }
  }

  private runWorker(
    pcmPath: string,
    onProgress?: (progress: number, stage: string) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<Float32Array> {
    return new Promise((resolvePromise, reject) => {
      if (signal?.aborted) return reject(new Error('Analysis cancelled'));
      const worker = new Worker(
        new URL('./mtg-jamendo-runtime.worker.js', import.meta.url),
        { workerData: { pcmPath, modelDirectory: MODEL_DIRECTORY } },
      );
      let settled = false;
      let timeout: ReturnType<typeof setTimeout>;
      const cleanup = () => {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
      };
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        void worker.terminate();
        reject(error);
      };
      const abort = () => fail(new Error('Analysis cancelled'));
      timeout = setTimeout(
        () => fail(new Error('MTG-Jamendo worker exceeded the 300-second limit')),
        300_000,
      );
      signal?.addEventListener('abort', abort, { once: true });
      worker.on('online', () => {
        this.logger.log('MTG-Jamendo inference worker started');
        void onProgress?.(35, 'MTG-Jamendo worker started');
      });
      worker.on('message', async (message: WorkerMessage) => {
        if (message.kind === 'log') {
          const log = message.message ?? 'Worker log';
          if (message.level === 'warn') this.logger.warn(log);
          else this.logger.log(log);
          return;
        }
        if (message.kind === 'progress') {
          if (!signal?.aborted) await onProgress?.(message.percent ?? 0, message.stage ?? 'Analyzing audio');
          return;
        }
        if (message.kind === 'error') {
          fail(new Error(message.error ?? 'MTG-Jamendo inference failed'));
          return;
        }
        if (!settled && message.kind === 'result') {
          settled = true;
          cleanup();
          resolvePromise(new Float32Array(message.scores ?? []));
          void worker.terminate();
        }
      });
      worker.once('error', (error) => fail(error));
      worker.once('exit', (code) => {
        if (!settled && code !== 0) fail(new Error(`MTG-Jamendo worker exited with code ${code}`));
      });
    });
  }

  private decodeAudio(inputPath: string, outputPath: string): Promise<void> {
    return new Promise((resolvePromise, reject) => {
      const staticBinaryPath = ffmpegPath as unknown as string | null;
      const binaryPath =
        staticBinaryPath && existsSync(staticBinaryPath)
          ? staticBinaryPath
          : 'ffmpeg';
      const ffmpeg = spawn(binaryPath, [
        '-v', 'error', '-i', inputPath, '-t', '600', '-ac', '1', '-ar', '16000',
        '-f', 's16le', '-y', outputPath,
      ]);
      let stderr = '';
      ffmpeg.stderr?.on('data', (chunk: Buffer) => { stderr += String(chunk); });
      ffmpeg.on('error', reject);
      ffmpeg.on('close', (code: number | null) => {
        if (code === 0) resolvePromise();
        else reject(new Error(`Audio decoding failed: ${stderr || `exit ${code}`}`));
      });
    });
  }
}
