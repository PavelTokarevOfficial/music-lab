import { describe, expect, it, vi } from 'vitest';
import { KAFKA_TOPICS } from '../../infrastructure/kafka/kafka.topics.js';
import { TrackProcessingService } from './track-processing.service.js';

function createHarness() {
  const handlers = new Map<string, (value: unknown) => Promise<void>>();
  const prisma = {
    favoriteTrack: {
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
  const service = new TrackProcessingService(
    prisma as never,
    s3 as never,
    kafka as never,
    downloads as never,
    library as never,
  );
  service.onModuleInit();
  return { service, prisma, kafka, library, handlers };
}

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
    prisma.favoriteTrack.update.mockResolvedValue({
      ...track,
      status: 'QUEUED',
      downloadProgress: 0,
      analysisProgress: 0,
    });

    await service.enqueueDownload(track as never);

    expect(prisma.favoriteTrack.update).toHaveBeenCalledWith(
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
    prisma.favoriteTrack.update.mockResolvedValue({
      ...track,
      status: 'ANALYZING',
      analysisProgress: 0,
    });

    await service.retry(track as never);

    expect(kafka.publish).toHaveBeenCalledWith(
      KAFKA_TOPICS.analysisJobs,
      'track-1',
      {
        trackId: 'track-1',
        deezerId: 'deezer-1',
        s3Key: 'tracks/deezer-1/song.mp3',
        duration: 120,
      },
    );
  });

  it('ignores late download progress for an already completed track', async () => {
    const { prisma, library, handlers } = createHarness();
    prisma.favoriteTrack.findUnique.mockResolvedValue({
      id: 'track-1',
      status: 'COMPLETED',
      downloadProgress: 100,
    });

    await handlers.get(KAFKA_TOPICS.downloadProgress)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      percent: 50,
    });

    expect(prisma.favoriteTrack.update).not.toHaveBeenCalled();
    expect(library.broadcastTrack).not.toHaveBeenCalled();
  });

  it('updates analysis progress and broadcasts the track', async () => {
    const { prisma, library, handlers } = createHarness();
    prisma.favoriteTrack.findUnique.mockResolvedValue({
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'ANALYZING',
      analysisProgress: 10,
      analysisStage: 'Decoding audio',
      genres: null,
      analysisPayload: null,
    });
    prisma.favoriteTrack.update.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({
        id: 'track-1',
        deezerId: 'deezer-1',
        ...data,
      }),
    );

    await handlers.get(KAFKA_TOPICS.analysisProgress)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      percent: 50,
      stage: 'Running inference',
    });

    expect(prisma.favoriteTrack.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'track-1' }),
        data: expect.objectContaining({
          status: 'ANALYZING',
          analysisProgress: 50,
          analysisStage: 'Running inference',
        }),
      }),
    );
    expect(library.broadcastTrack).toHaveBeenCalled();
  });

  it('stores analysis results on the favorite track row', async () => {
    const { prisma, kafka, library, handlers } = createHarness();
    prisma.favoriteTrack.findUnique.mockResolvedValue({
      id: 'track-1',
      status: 'ANALYZING',
      s3Key: 'tracks/deezer-1/song.mp3',
    });
    prisma.favoriteTrack.update.mockResolvedValue({
      id: 'track-1',
      deezerId: 'deezer-1',
      status: 'COMPLETED',
      s3Key: 'tracks/deezer-1/song.mp3',
    });

    await handlers.get(KAFKA_TOPICS.analysisCompleted)!({
      trackId: 'track-1',
      deezerId: 'deezer-1',
      genres: [{ genre: 'Rock', probability: 0.9 }],
      payload: { genres: [{ genre: 'Rock', probability: 0.9 }] },
      processingTimeMs: 1234,
    });

    expect(prisma.favoriteTrack.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'track-1' },
        data: expect.objectContaining({
          status: 'COMPLETED',
          analysisProgress: 100,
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
      }),
    );
  });
});
