import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { KafkaService } from '../../infrastructure/kafka/kafka.service.js';
import {
  KAFKA_TOPICS,
  type AnalysisCompleted,
  type AnalysisFailed,
  type AnalysisJob,
  type AnalysisProgress,
  type GenreProbability,
} from '../../infrastructure/kafka/kafka.topics.js';
import { S3Service } from '../../infrastructure/s3/s3.service.js';
import { AnalysisRuntimeRegistry } from './runtimes/analysis-runtime.registry.js';

const ANALYZER_GROUP_ID = process.env.ANALYZER_GROUP_ID ?? 'music-lab-analyzer';

@Injectable()
export class AnalysisWorkerService implements OnModuleInit {
  private readonly logger = new Logger(AnalysisWorkerService.name);

  constructor(
    private readonly kafka: KafkaService,
    private readonly s3: S3Service,
    private readonly runtimes: AnalysisRuntimeRegistry,
  ) {}

  onModuleInit(): void {
    this.kafka.subscribe<AnalysisJob>(
      KAFKA_TOPICS.analysisJobs,
      ANALYZER_GROUP_ID,
      (job) => this.process(job),
      {
        partitionsConsumedConcurrently: Math.max(
          1,
          Number(process.env.ANALYSIS_CONCURRENCY ?? 1),
        ),
      },
    );
  }

  private async process(job: AnalysisJob): Promise<void> {
    const tempPath = resolve(
      tmpdir(),
      `music-lab-analysis-${randomUUID()}.audio`,
    );
    const startedAt = Date.now();
    let lastPercent = -1;
    let lastStage = '';
    let lastSentAt = 0;

    const publishProgress = async (percent: number, stage: string) => {
      const now = Date.now();
      if (percent === lastPercent && stage === lastStage) return;
      if (
        stage === lastStage &&
        percent < lastPercent + 2 &&
        now - lastSentAt < 500
      ) {
        return;
      }
      lastPercent = percent;
      lastStage = stage;
      lastSentAt = now;
      await this.publishProgressEvent<AnalysisProgress>(
        KAFKA_TOPICS.analysisProgress,
        job.trackId,
        {
          trackId: job.trackId,
          deezerId: job.deezerId,
          percent: Math.max(0, Math.min(100, Math.round(percent))),
          stage,
        },
      );
    };

    try {
      let completed: AnalysisCompleted;
      try {
        await publishProgress(1, 'Downloading audio from storage');
        await pipeline(
          await this.s3.download(job.s3Key),
          createWriteStream(tempPath),
        );
        const runtime = this.runtimes.getDefault();
        const result = await runtime.analyze(tempPath, publishProgress);
        completed = {
          trackId: job.trackId,
          deezerId: job.deezerId,
          genres: (result.legacyGenres ?? []) as GenreProbability[],
          payload: result.payload,
          processingTimeMs: Date.now() - startedAt,
          modelName: runtime.modelName,
          modelVersion: runtime.modelVersion,
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Analysis failed';
        this.logger.error(
          `Analysis ${job.trackId} failed: ${message}`,
          error instanceof Error ? error.stack : undefined,
        );
        await this.publish<AnalysisFailed>(
          KAFKA_TOPICS.analysisFailed,
          job.trackId,
          {
            trackId: job.trackId,
            deezerId: job.deezerId,
            error: message,
          },
        );
        return;
      }

      // Completion events must not be swallowed: if Kafka is temporarily
      // unavailable the consumer should retry instead of committing the job.
      await this.publish<AnalysisCompleted>(
        KAFKA_TOPICS.analysisCompleted,
        job.trackId,
        completed,
      );
      this.logger.log(
        `Analysis ${job.trackId} completed in ${completed.processingTimeMs}ms`,
      );
    } finally {
      await rm(tempPath, { force: true });
    }
  }

  private async publish<T>(topic: string, key: string, value: T): Promise<void> {
    await this.kafka.publish(topic, key, value);
  }

  private async publishProgressEvent<T>(
    topic: string,
    key: string,
    value: T,
  ): Promise<void> {
    try {
      await this.publish(topic, key, value);
    } catch (error) {
      this.logger.warn(
        `Could not publish progress to ${topic}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
