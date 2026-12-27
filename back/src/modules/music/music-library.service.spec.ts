import { describe, expect, it, vi } from 'vitest';
import { MusicLibraryService } from './music-library.service.js';

function createService(): MusicLibraryService {
  const s3 = { publicUrl: vi.fn((key: string) => `https://s3.example/${key}`) };
  return new MusicLibraryService({} as never, s3 as never, {} as never);
}

describe('MusicLibraryService.toPublicTrack', () => {
  it('exposes the Deezer album id from stored track metadata', () => {
    const result = createService().toPublicTrack({
      metadata: { album: { id: 983236081 } },
      s3Key: null,
      textAnalysisS3Key: null,
    } as never);

    expect(result.albumDeezerId).toBe('983236081');
    expect(result.publicUrl).toBeNull();
    expect(result.publicTextAnalysisUrl).toBeNull();
  });

  it('returns a null album id when metadata has no numeric Deezer album id', () => {
    const result = createService().toPublicTrack({
      metadata: { album: { id: 'local' } },
      s3Key: null,
      textAnalysisS3Key: null,
    } as never);

    expect(result.albumDeezerId).toBeNull();
  });
});

describe('MusicLibraryService.listAllTracks', () => {
  it('filters shared tracks by title, artist, album, or Deezer id and paginates', async () => {
    const tracks = [
      {
        id: 'track-1',
        deezerId: '42',
        title: 'Track 1',
        metadata: null,
        s3Key: null,
        textAnalysisS3Key: null,
      },
      {
        id: 'track-2',
        deezerId: '43',
        title: 'Track 2',
        metadata: null,
        s3Key: null,
        textAnalysisS3Key: null,
      },
    ];
    const prisma = {
      track: {
        findMany: vi.fn(async () => tracks),
      },
    };
    const s3 = { publicUrl: vi.fn((key: string) => `https://s3.example/${key}`) };
    const service = new MusicLibraryService(
      prisma as never,
      s3 as never,
      {} as never,
    );

    const result = await service.listAllTracks(10, 1, '  Artist  ');

    expect(prisma.track.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { title: { contains: 'Artist', mode: 'insensitive' } },
          { artistName: { contains: 'Artist', mode: 'insensitive' } },
          { albumTitle: { contains: 'Artist', mode: 'insensitive' } },
          { deezerId: { contains: 'Artist', mode: 'insensitive' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      skip: 10,
      take: 2,
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.deezerId).toBe('42');
    expect(result).toMatchObject({ index: 10, limit: 1, hasMore: true });
  });

  it('lists all tracks without a filter when the query is blank', async () => {
    const prisma = {
      track: {
        findMany: vi.fn(async () => []),
      },
    };
    const service = new MusicLibraryService(
      prisma as never,
      {} as never,
      {} as never,
    );

    await service.listAllTracks(0, 20, '   ');

    expect(prisma.track.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: undefined, skip: 0, take: 21 }),
    );
  });
});

describe('MusicLibraryService.getQueueStats', () => {
  it('computes global remaining count from grouped track statuses', async () => {
    const prisma = {
      track: {
        groupBy: vi.fn(async () => [
          {
            status: 'COMPLETED',
            textAnalysisStatus: 'STOPPED',
            vectorAnalysisStatus: 'COMPLETED',
            _count: { _all: 130 },
          },
          {
            status: 'ANALYZING',
            textAnalysisStatus: 'STOPPED',
            vectorAnalysisStatus: 'NOT_STARTED',
            _count: { _all: 2 },
          },
        ]),
      },
    };
    const service = new MusicLibraryService(
      prisma as never,
      {} as never,
      {} as never,
    );

    const stats = await service.getQueueStats();

    expect(prisma.track.groupBy).toHaveBeenCalledWith({
      by: ['status', 'textAnalysisStatus', 'vectorAnalysisStatus'],
      where: undefined,
      _count: { _all: true },
    });
    expect(stats).toMatchObject({
      total: 132,
      completed: 130,
      analyzing: 2,
      remaining: 2,
    });
  });

  it('counts active text and vector analyses of completed tracks as remaining', async () => {
    const prisma = {
      track: {
        groupBy: vi.fn(async () => [
          {
            status: 'COMPLETED',
            textAnalysisStatus: 'STOPPED',
            vectorAnalysisStatus: 'COMPLETED',
            _count: { _all: 10 },
          },
          {
            status: 'COMPLETED',
            textAnalysisStatus: 'COMPLETED',
            vectorAnalysisStatus: 'RUNNING',
            _count: { _all: 2 },
          },
          {
            status: 'COMPLETED',
            textAnalysisStatus: 'QUEUED',
            vectorAnalysisStatus: 'COMPLETED',
            _count: { _all: 1 },
          },
        ]),
      },
    };
    const service = new MusicLibraryService(
      prisma as never,
      {} as never,
      {} as never,
    );

    const stats = await service.getQueueStats('user-1');

    expect(prisma.track.groupBy).toHaveBeenCalledWith({
      by: ['status', 'textAnalysisStatus', 'vectorAnalysisStatus'],
      where: { users: { some: { userId: 'user-1' } } },
      _count: { _all: true },
    });
    expect(stats).toMatchObject({
      total: 13,
      completed: 10,
      remaining: 3,
    });
  });
});
