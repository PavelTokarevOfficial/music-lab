import { afterEach, describe, expect, it, vi } from 'vitest';
import { KAFKA_TOPICS } from '../../infrastructure/kafka/kafka.topics.js';
import { TrackProcessingService } from './track-processing.service.js';

function createHarness() {
  const handlers = new Map<string, (value: unknown) => Promise<void>>();
  const prisma = {
    track: {
      findUnique: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const s3 = { upload: vi.fn(), delete: vi.fn(), publicUrl: vi.fn() };
  const kafka = {
    publish: vi.fn().mockResolvedValue(undefined),
    subscribe: vi.fn(
      (
        topic: string,
        _groupId: string,
        handler: (value: unknown) => Promise<void>,
      ) => {
        handlers.set(topic, handler);
      },
    ),
  };
  const downloads = { resolveFile: vi.fn() };
  const library = {
    broadcast: vi.fn().mockResolvedValue(undefined),
    broadcastTrack: vi.fn(),
  };
  const flags = {
    isEnabled: vi.fn().mockResolvedValue(true),
  };
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
  vi.stubGlobal('fetch', fetchMock);
  const service = new TrackProcessingService(
    prisma as never,
    s3 as never,
    kafka as never,
    downloads as never,
    library as never,
    flags as never,
  );
  service.onModuleInit();
  return { service, prisma, s3, kafka, library, handlers, flags, fetchMock };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TrackProcessingService', () => {
  it('enqueues a download job and broadcasts the queued track', async () => {
    const { service, prisma, kafka, library } = createHarness();
    const track = {
      id: 'track-1',
      deezerId: 'deezer-1',
      title: 'Song',
      artistName: 'Artist',
      s3Key: null,
    };
    prisma.track.update.mockResolvedValue({
      ...track,
      status: 'QUEUED',
      downloadProgress: 0,
      analysisProgress: 0,
    });

    await service.enqueueDownload(track as never);

    expect(prisma.track.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'track-1' },
        data: expect.objectContaining({ status: 'QUEUED', downloadProgress: 0 }),
      }),
    );
    expect(kafka.publish).toHaveBeenCalledWith(
      KAFKA_TOPICS.downloadJobs,
      'track-1',
      {
        trackId: 'track-1',
        deezerId: 'deezer-1',
        title: 'Song',
        artist: 'Artist',
      },
    );
    expect(library.broadcast).toHaveBeenCalled();
  });

  it('retries analysis when audio is already stored in S3', async () => {
    const { service, prisma, kafka } = createHarness();
    const track = {
      id: 'track-1',
      deezerId: 'deezer-1',
      title: 'Song',
      artistName: 'Artist',
      s3Key: 'tracks/deezer-1/song.mp3',
      status: 'FAILED',
      duration: 120,
    };
    prisma.track.update.mockResolvedValue({
      ...track,
      status: 'ANALYZING',
      analysisProgress: 0,
    });

    await service.retry(track as never);

    expect(kafka.publish).toHaveBeenCalledWith(
      KAFKA_TOPICS.analysisJobs,
      'track-1',
      expect.objectContaining({
        trackId: 'track-1',
        deezerId: 'deezer-1',
        s3Key: 'tracks/deezer-1/song.mp3',
        duration: 120,
        runId: expect.any(String),
      }),
    );
    expect(prisma.track.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'ANALYZING',
          analysisRunId: expect.any(String),
        }),
      }),
    );
  });

  it('skips auto genre analysis but still auto starts text analysis', async () => {
    const { service, prisma, kafka, flags } = createHarness();
    flags.isEnabled.mockImplementation(
      async (key: string) => key !== 'auto_start_genre_analysis',
    );
    const track = {
      id: 'track-1',
      deezerId: 'deezer-1',
      title: 'Song',
      artistName: 'Artist',
      status: 'DOWNLOADED',
      s3Key: 'tracks/deezer-1/song.mp3',
      textAnalysisStatus: 'NOT_STARTED',
    };
    prisma.track.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...track, ...data }),
    );

    await service.startAutoAnalyses(track as never, false);

    expect(prisma.track.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'STOPPED',
          analysisRunId: null,
        }),
      }),
    );
    expect(kafka.publish).not.toHaveBeenCalledWith(
      KAFKA_TOPICS.analysisJobs,
      expect.anything(),
      expect.anything(),
    );
    expect(kafka.publish).toHaveBeenCalledWith(
      KAFKA_TOPICS.textAnalysisJobs,
      'track-1',
      expect.objectContaining({ runId: expect.any(String) }),
    );
  });

  it('marks both analyses stopped when auto-start flags are disabled', async () => {
    const { service, prisma, kafka, flags } = createHarness();
    flags.isEnabled.mockResolvedValue(false);
    const track = {
      id: 'track-1',
      deezerId: 'deezer-1',
      title: 'Song',
      artistName: 'Artist',
      status: 'DOWNLOADED',
      s3Key: 'tracks/deezer-1/song.mp3',
      textAnalysisStatus: 'NOT_STARTED',
    };
    prisma.track.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...track, ...data }),
    );

    await service.startAutoAnalyses(track as never, false);

    expect(prisma.track.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'STOPPED',
          analysisStage: 'Не запущен',
        }),
      }),
    );
    expect(prisma.track.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          textAnalysisStatus: 'STOPPED',
          textAnalysisStage: 'Не запущен',
        }),
      }),
    );
    expect(kafka.publish).not.toHaveBeenCalled();
  });

  it('allows manual per-track start when auto-start flags are disabled', async () => {
    const { service, prisma, kafka, flags } = createHarness();
    flags.isEnabled.mockResolvedValue(false);
    const track = {
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'STOPPED',
      s3Key: 'tracks/deezer-1/song.mp3',
      duration: 120,
    };
    prisma.track.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...track, ...data }),
    );

    const started = await service.startTrackGenre(track as never);

    expect(started.status).toBe('ANALYZING');
    expect(kafka.publish).toHaveBeenCalledWith(
      KAFKA_TOPICS.analysisJobs,
      'track-1',
      expect.objectContaining({ runId: expect.any(String) }),
    );
  });

  it('ignores late download progress for an already completed track', async () => {
    const { prisma, library, handlers } = createHarness();
    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      status: 'COMPLETED',
      downloadProgress: 100,
    });

    await handlers.get(KAFKA_TOPICS.downloadProgress)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      percent: 50,
    });

    expect(prisma.track.update).not.toHaveBeenCalled();
    expect(library.broadcastTrack).not.toHaveBeenCalled();
  });

  it('updates analysis progress and broadcasts the track', async () => {
    const { prisma, library, handlers } = createHarness();
    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'ANALYZING',
      analysisProgress: 10,
      analysisStage: 'Decoding audio',
      analysisRunId: 'run-1',
      genres: null,
      analysisPayload: null,
    });
    prisma.track.update.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({
        id: 'track-1',
        deezerId: 'deezer-1',
        ...data,
      }),
    );

    await handlers.get(KAFKA_TOPICS.analysisProgress)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      runId: 'run-1',
      percent: 50,
      stage: 'Running inference',
    });

    expect(prisma.track.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'track-1',
          analysisRunId: 'run-1',
        }),
        data: expect.objectContaining({
          status: 'ANALYZING',
          analysisProgress: 50,
          analysisStage: 'Running inference',
        }),
      }),
    );
    expect(library.broadcastTrack).toHaveBeenCalled();
  });

  it('ignores analysis events with a stale run id', async () => {
    const { prisma, library, handlers } = createHarness();
    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      status: 'ANALYZING',
      analysisProgress: 10,
      analysisRunId: 'run-2',
      genres: null,
      analysisPayload: null,
    });

    await handlers.get(KAFKA_TOPICS.analysisProgress)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      runId: 'run-1',
      percent: 50,
      stage: 'Running inference',
    });

    expect(prisma.track.updateMany).not.toHaveBeenCalled();
    expect(library.broadcastTrack).not.toHaveBeenCalled();
  });

  it('stores analysis results on the favorite track row', async () => {
    const { prisma, kafka, library, handlers } = createHarness();
    prisma.track.findUnique
      .mockResolvedValueOnce({
        id: 'track-1',
        deezerId: 'deezer-1',
        status: 'ANALYZING',
        analysisRunId: 'run-1',
        s3Key: 'tracks/deezer-1/song.mp3',
      })
      .mockResolvedValueOnce({
        id: 'track-1',
        deezerId: 'deezer-1',
        status: 'COMPLETED',
        s3Key: 'tracks/deezer-1/song.mp3',
      });
    prisma.track.update.mockResolvedValue({
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      s3Key: 'tracks/deezer-1/song.mp3',
      textAnalysisStatus: 'QUEUED',
    });

    await handlers.get(KAFKA_TOPICS.analysisCompleted)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      runId: 'run-1',
      genres: [{ genre: 'Rock', probability: 0.9 }],
      payload: { genres: [{ genre: 'Rock', probability: 0.9 }] },
      processingTimeMs: 1234,
    });

    expect(prisma.track.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'track-1',
          analysisRunId: 'run-1',
        }),
        data: expect.objectContaining({
          status: 'COMPLETED',
          analysisProgress: 100,
          analysisRunId: null,
          processingTimeMs: 1234,
        }),
      }),
    );
    expect(library.broadcast).toHaveBeenCalled();
    expect(kafka.publish).toHaveBeenCalledWith(
      KAFKA_TOPICS.textAnalysisJobs,
      'track-1',
      expect.objectContaining({
        trackId: 'track-1',
        s3Key: 'tracks/deezer-1/song.mp3',
        runId: expect.any(String),
      }),
    );
  });

  it('stops a running genre analysis and cancels the worker job', async () => {
    const { service, prisma, library, fetchMock } = createHarness();
    const track = {
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'ANALYZING',
      analysisRunId: 'run-1',
      s3Key: 'tracks/deezer-1/song.mp3',
    };
    prisma.track.update.mockResolvedValue({
      ...track,
      status: 'STOPPED',
      analysisRunId: null,
    });

    const result = await service.stopTrackGenre(track as never);

    expect(result.status).toBe('STOPPED');
    expect(prisma.track.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'STOPPED',
          analysisRunId: null,
        }),
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/internal/control/cancel'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ trackId: 'track-1', runId: 'run-1' }),
      }),
    );
    expect(library.broadcastTrack).toHaveBeenCalled();
    expect(library.broadcast).toHaveBeenCalled();
  });

  it('stops and restarts text analysis for a track', async () => {
    const { service, prisma, kafka, fetchMock } = createHarness();
    const running = {
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      s3Key: 'tracks/deezer-1/song.mp3',
      textAnalysisStatus: 'RUNNING',
      textAnalysisRunId: 'text-run-1',
    };
    prisma.track.update.mockResolvedValue({
      ...running,
      textAnalysisStatus: 'STOPPED',
      textAnalysisRunId: null,
    });

    const stopped = await service.stopTrackText(running as never);
    expect(stopped.textAnalysisStatus).toBe('STOPPED');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/internal/control/cancel'),
      expect.objectContaining({
        body: JSON.stringify({ trackId: 'track-1', runId: 'text-run-1' }),
      }),
    );

    prisma.track.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...running, ...data }),
    );
    const started = await service.startTrackText(stopped as never);
    expect(started.textAnalysisStatus).toBe('QUEUED');
    expect(kafka.publish).toHaveBeenCalledWith(
      KAFKA_TOPICS.textAnalysisJobs,
      'track-1',
      expect.objectContaining({ runId: expect.any(String) }),
    );
  });

  it('resets genre analysis as if it was never started', async () => {
    const { service, prisma, library, fetchMock } = createHarness();
    const track = {
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      analysisRunId: 'run-1',
      s3Key: 'tracks/deezer-1/song.mp3',
      genres: [{ genre: 'Rock', probability: 0.9 }],
      analysisPayload: { genres: [] },
      analyzedAt: new Date(),
      processingTimeMs: 1200,
    };
    prisma.track.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...track, ...data }),
    );

    const result = await service.resetTrackGenre(track as never);

    expect(result.status).toBe('DOWNLOADED');
    expect(prisma.track.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'DOWNLOADED',
          analysisProgress: 0,
          analysisError: null,
          analysisRunId: null,
          genres: expect.anything(),
          analysisPayload: expect.anything(),
          analyzedAt: null,
          processingTimeMs: null,
        }),
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/internal/control/cancel'),
      expect.objectContaining({
        body: JSON.stringify({ trackId: 'track-1', runId: 'run-1' }),
      }),
    );
    expect(library.broadcastTrack).toHaveBeenCalled();
    expect(library.broadcast).toHaveBeenCalled();
  });

  it('resets text analysis, removes its result, and cancels the worker', async () => {
    const { service, prisma, s3, library, fetchMock } = createHarness();
    const track = {
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      s3Key: 'tracks/deezer-1/song.mp3',
      textAnalysisStatus: 'COMPLETED',
      textAnalysisRunId: 'text-run-1',
      textAnalysisS3Key: 'text/track-1/result.json',
    };
    prisma.track.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...track, ...data }),
    );

    const result = await service.resetTrackText(track as never);

    expect(result.textAnalysisStatus).toBe('NOT_STARTED');
    expect(prisma.track.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          textAnalysisStatus: 'NOT_STARTED',
          textAnalysisProgress: 0,
          textAnalysisS3Key: null,
          textAnalysisError: null,
          textAnalysisRunId: null,
          textAnalysisProcessingTimeMs: null,
          textAnalyzedAt: null,
        }),
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/internal/control/cancel'),
      expect.objectContaining({
        body: JSON.stringify({ trackId: 'track-1', runId: 'text-run-1' }),
      }),
    );
    expect(s3.delete).toHaveBeenCalledWith('text/track-1/result.json');
    expect(library.broadcastTrack).toHaveBeenCalled();
    expect(library.broadcast).toHaveBeenCalled();
  });

  it('does not mark a completed text analysis as cancelled on reset', async () => {
    const { service, prisma, fetchMock } = createHarness();
    const track = {
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      s3Key: 'tracks/deezer-1/song.mp3',
      textAnalysisStatus: 'COMPLETED',
      textAnalysisRunId: null,
      textAnalysisS3Key: 'text/track-1/result.json',
    };
    prisma.track.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...track, ...data }),
    );

    await service.resetTrackText(track as never);

    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/internal/control/cancel'),
      expect.anything(),
    );
  });

  it('stores the text analysis completion timestamp and duration', async () => {
    const { service, prisma, library } = createHarness();
    prisma.track.findUnique
      .mockResolvedValueOnce({
        id: 'track-1',
        textAnalysisStatus: 'RUNNING',
        textAnalysisRunId: 'text-run-1',
        textAnalysisProgress: 70,
      })
      .mockResolvedValueOnce({
        id: 'track-1',
        textAnalysisStatus: 'COMPLETED',
        textAnalysisRunId: null,
        textAnalysisProgress: 100,
      });

    await service.updateTextAnalysisStatus({
      trackId: 'track-1',
      status: 'COMPLETED',
      runId: 'text-run-1',
      s3Key: 'text/track-1/result.json',
      processingTimeMs: 4321,
    });

    expect(prisma.track.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          textAnalysisStatus: 'COMPLETED',
          textAnalysisS3Key: 'text/track-1/result.json',
          textAnalysisProcessingTimeMs: 4321,
          textAnalyzedAt: expect.any(Date),
        }),
      }),
    );
    expect(library.broadcastTrack).toHaveBeenCalled();
  });

  it('does not stamp text analysis completion for running updates', async () => {
    const { service, prisma } = createHarness();
    prisma.track.findUnique
      .mockResolvedValueOnce({
        id: 'track-1',
        textAnalysisStatus: 'RUNNING',
        textAnalysisRunId: 'text-run-1',
        textAnalysisProgress: 10,
      })
      .mockResolvedValueOnce({
        id: 'track-1',
        textAnalysisStatus: 'RUNNING',
        textAnalysisRunId: 'text-run-1',
        textAnalysisProgress: 40,
      });

    await service.updateTextAnalysisStatus({
      trackId: 'track-1',
      status: 'RUNNING',
      runId: 'text-run-1',
      progress: 40,
      stage: 'Recognizing text',
    });

    const data = prisma.track.updateMany.mock.calls[0][0].data;
    expect(data).not.toHaveProperty('textAnalyzedAt');
  });

  it('ignores stale text analysis callbacks', async () => {
    const { service, prisma, library } = createHarness();
    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      textAnalysisStatus: 'STOPPED',
      textAnalysisRunId: null,
      textAnalysisProgress: 0,
    });

    await service.updateTextAnalysisStatus({
      trackId: 'track-1',
      status: 'RUNNING',
      runId: 'old-run',
      progress: 50,
    });

    expect(prisma.track.update).not.toHaveBeenCalled();
    expect(library.broadcastTrack).not.toHaveBeenCalled();
  });

  it('reports whether a worker job should still run', async () => {
    const { service, prisma } = createHarness();
    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      status: 'ANALYZING',
      analysisRunId: 'run-1',
    });

    await expect(
      service.getAnalysisState('genre', 'track-1', 'run-1'),
    ).resolves.toEqual({ shouldRun: true });
    await expect(
      service.getAnalysisState('genre', 'track-1', 'run-2'),
    ).resolves.toEqual({ shouldRun: false });

    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      vectorAnalysisStatus: 'QUEUED',
      vectorAnalysisRunId: 'vector-run-1',
    });
    await expect(
      service.getAnalysisState('vector', 'track-1', 'vector-run-1'),
    ).resolves.toEqual({ shouldRun: true });
    await expect(
      service.getAnalysisState('vector', 'track-1', 'vector-run-2'),
    ).resolves.toEqual({ shouldRun: false });
  });

  it('queues vector analysis after genre analysis completes', async () => {
    const { prisma, kafka, handlers, flags } = createHarness();
    flags.isEnabled.mockImplementation(async (key: string) => key !== 'auto_start_text_analysis');
    const completedTrack = {
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      s3Key: 'tracks/deezer-1/song.mp3',
      textAnalysisStatus: 'COMPLETED',
      vectorAnalysisStatus: 'NOT_STARTED',
    };
    prisma.track.findUnique
      .mockResolvedValueOnce({
        id: 'track-1',
        deezerId: 'deezer-1',
        status: 'ANALYZING',
        analysisRunId: 'run-1',
        s3Key: 'tracks/deezer-1/song.mp3',
        vectorAnalysisStatus: 'NOT_STARTED',
      })
      .mockResolvedValueOnce(completedTrack);
    prisma.track.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...completedTrack, ...data }),
    );

    await handlers.get(KAFKA_TOPICS.analysisCompleted)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      runId: 'run-1',
      genres: [{ genre: 'Rock', probability: 0.9 }],
      payload: { genres: [] },
      processingTimeMs: 1000,
    });

    expect(kafka.publish).toHaveBeenCalledWith(
      KAFKA_TOPICS.vectorAnalysisJobs,
      'track-1',
      expect.objectContaining({
        trackId: 'track-1',
        deezerId: 'deezer-1',
        s3Key: 'tracks/deezer-1/song.mp3',
        runId: expect.any(String),
      }),
    );
  });

  it('leaves automatic vector analysis stopped when its flag is disabled', async () => {
    const { prisma, kafka, handlers, flags } = createHarness();
    flags.isEnabled.mockImplementation(
      async (key: string) => key !== 'auto_start_vector_analysis',
    );
    const completedTrack = {
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      s3Key: 'tracks/deezer-1/song.mp3',
      textAnalysisStatus: 'COMPLETED',
      vectorAnalysisStatus: 'NOT_STARTED',
    };
    prisma.track.findUnique
      .mockResolvedValueOnce({
        id: 'track-1',
        deezerId: 'deezer-1',
        status: 'ANALYZING',
        analysisRunId: 'run-1',
      })
      .mockResolvedValueOnce(completedTrack);
    prisma.track.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...completedTrack, ...data }),
    );

    await handlers.get(KAFKA_TOPICS.analysisCompleted)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      runId: 'run-1',
      genres: [],
      payload: {},
      processingTimeMs: 1000,
    });

    expect(kafka.publish).not.toHaveBeenCalledWith(
      KAFKA_TOPICS.vectorAnalysisJobs,
      expect.anything(),
      expect.anything(),
    );
    expect(prisma.track.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          vectorAnalysisStatus: 'STOPPED',
          vectorAnalysisStage: 'Не запущен',
        }),
      }),
    );
  });

  it('stores vector progress and completion results for the current run', async () => {
    const { prisma, library, handlers } = createHarness();
    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      vectorAnalysisStatus: 'RUNNING',
      vectorAnalysisRunId: 'vector-run-1',
      vectorAnalysisProgress: 10,
    });

    await handlers.get(KAFKA_TOPICS.vectorAnalysisProgress)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      runId: 'vector-run-1',
      percent: 55,
      stage: 'Extracting embeddings',
    });

    expect(prisma.track.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'track-1',
          vectorAnalysisRunId: 'vector-run-1',
        }),
        data: expect.objectContaining({
          vectorAnalysisStatus: 'RUNNING',
          vectorAnalysisProgress: 55,
        }),
      }),
    );

    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      vectorAnalysisStatus: 'RUNNING',
      vectorAnalysisRunId: 'vector-run-1',
    });

    await handlers.get(KAFKA_TOPICS.vectorAnalysisCompleted)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      runId: 'vector-run-1',
      embedding: [0.1, 0.2, 0.3],
      processingTimeMs: 900,
    });

    expect(prisma.track.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          vectorAnalysisStatus: 'COMPLETED',
          vectorAnalysisProgress: 100,
          vectorAnalysisProcessingTimeMs: 900,
          vectorAnalyzedAt: expect.any(Date),
          vectorEmbedding: [0.1, 0.2, 0.3],
        }),
      }),
    );
    expect(library.broadcastTrack).toHaveBeenCalled();
  });

  it('ignores stale vector analysis events', async () => {
    const { prisma, library, handlers } = createHarness();
    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      vectorAnalysisStatus: 'RUNNING',
      vectorAnalysisRunId: 'vector-run-2',
    });

    await handlers.get(KAFKA_TOPICS.vectorAnalysisCompleted)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      runId: 'vector-run-1',
      embedding: [0.1],
      processingTimeMs: 100,
    });

    expect(prisma.track.updateMany).not.toHaveBeenCalled();
    expect(library.broadcastTrack).not.toHaveBeenCalled();
  });

  it('stops, starts, and resets vector analysis for a track', async () => {
    const { service, prisma, kafka, fetchMock } = createHarness();
    const running = {
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      s3Key: 'tracks/deezer-1/song.mp3',
      vectorAnalysisStatus: 'RUNNING',
      vectorAnalysisRunId: 'vector-run-1',
    };
    prisma.track.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...running, ...data }),
    );

    const stopped = await service.stopTrackVector(running as never);
    expect(stopped.vectorAnalysisStatus).toBe('STOPPED');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/internal/control/cancel'),
      expect.objectContaining({
        body: JSON.stringify({ trackId: 'track-1', runId: 'vector-run-1' }),
      }),
    );

    const started = await service.startTrackVector(stopped as never);
    expect(started.vectorAnalysisStatus).toBe('QUEUED');
    expect(kafka.publish).toHaveBeenCalledWith(
      KAFKA_TOPICS.vectorAnalysisJobs,
      'track-1',
      expect.objectContaining({ runId: expect.any(String) }),
    );

    const reset = await service.resetTrackVector(
      { ...running, vectorAnalysisStatus: 'COMPLETED' } as never,
    );
    expect(reset.vectorAnalysisStatus).toBe('NOT_STARTED');
    expect(prisma.track.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          vectorAnalysisStatus: 'NOT_STARTED',
          vectorEmbedding: expect.anything(),
          vectorAnalyzedAt: null,
        }),
      }),
    );
  });
});
