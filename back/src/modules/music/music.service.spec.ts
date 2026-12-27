import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MusicService } from './music.service.js';

function createService(): MusicService {
  return new MusicService({} as never, {} as never, {} as never, {} as never);
}

describe('MusicService.getHome', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns Deezer chart sections and genres from Deezer', async () => {
    const chart = {
      tracks: { data: [{ id: 1, title: 'Track' }] },
      albums: { data: [{ id: 2, title: 'Album' }] },
      artists: { data: [{ id: 3, name: 'Artist' }] },
      playlists: { data: [{ id: 4, title: 'Chart' }] },
    };
    const genres = {
      data: [
        { id: 0, name: 'All' },
        { id: 132, name: 'Pop' },
      ],
    };
    const fetchMock = vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => (url.includes('/genre') ? genres : chart),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await createService().getHome();

    expect(result).toEqual({
      tracks: chart.tracks.data,
      albums: chart.albums.data,
      artists: chart.artists.data,
      charts: chart.playlists.data,
      genres: [{ id: 132, name: 'Pop' }],
    });
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/chart?limit=12');
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/genre');
  });

  it('returns empty arrays when chart sections are missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({}),
      }),
    );

    await expect(createService().getHome()).resolves.toEqual({
      tracks: [],
      albums: [],
      artists: [],
      charts: [],
      genres: [],
    });
  });

  it('maps upstream failure and Deezer errors to bad gateway', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
      }),
    );
    await expect(createService().getHome()).rejects.toBeInstanceOf(BadGatewayException);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ error: { code: 4, message: 'Quota limit exceeded' } }),
      }),
    );
    await expect(createService().getHome()).rejects.toBeInstanceOf(BadGatewayException);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(createService().getHome()).rejects.toBeInstanceOf(BadGatewayException);
  });
});

describe('MusicService.getHomeSection', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('paginates home chart sections with a lookahead item', async () => {
    const albums = Array.from({ length: 11 }, (_, index) => ({ id: index + 1, title: `Album ${index + 1}` }));
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ albums: { data: albums } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await createService().getHomeSection('albums', '10', '10');

    expect(result).toEqual({
      items: albums.slice(0, 10),
      index: 10,
      limit: 10,
      hasMore: true,
    });
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/chart?index=10&limit=11');
  });

  it('paginates home genres in memory because Deezer returns the full list', async () => {
    const genres = Array.from({ length: 21 }, (_, index) => ({
      id: index + 1,
      name: `Genre ${index + 1}`,
    }));
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ id: 0, name: 'All' }, ...genres] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await createService().getHomeSection('genres', '10', '10');

    expect(result).toEqual({
      items: genres.slice(10, 20),
      index: 10,
      limit: 10,
      hasMore: true,
    });
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/genre');
  });

  it('rejects unknown sections', async () => {
    await expect(createService().getHomeSection('unknown')).rejects.toThrow('Unknown home section');
  });
});

describe('MusicService Deezer details', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns Deezer album details with album metadata on tracks', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 10,
          title: 'Album',
          cover_medium: 'cover',
          artist: { id: 5, name: 'Artist' },
          tracks: { data: [{ id: 1, title: 'Track' }] },
        }),
      })
    );

    const result = await createService().getDeezerAlbum('10');

    expect(result.album).toMatchObject({ id: 10, title: 'Album', artist: { id: 5, name: 'Artist' } });
    expect(result.tracks[0].album).toMatchObject({ id: 10, title: 'Album', cover_medium: 'cover' });
  });

  it('recovers the requested album details when Deezer returns another album payload', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url === 'https://api.deezer.com/album/331818647/tracks?limit=500') {
        return {
          ok: true,
          json: async () => ({
            total: 32,
            data: [{ id: 1809158117, title: 'Ferris Wheel', artist: { id: 416239, name: 'Imagine Dragons' } }],
          }),
        };
      }
      if (url === 'https://api.deezer.com/track/1809158117') {
        return {
          ok: true,
          json: async () => ({
            id: 1809158117,
            title: 'Ferris Wheel',
            artist: { id: 416239, name: 'Imagine Dragons' },
            album: {
              id: 331818647,
              title: 'Mercury - Acts 1 & 2',
              cover_medium: 'mercury-cover',
            },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          id: 591799552,
          title: 'Arcane League of Legends',
          artist: { id: 563816, name: 'Arcane' },
          tracks: { data: [{ id: 2817563312, title: 'Playground' }] },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await createService().getDeezerAlbum('331818647');

    expect(result.album).toMatchObject({
      id: 331818647,
      title: 'Mercury - Acts 1 & 2',
      nb_tracks: 32,
      artist: { id: 416239, name: 'Imagine Dragons' },
    });
    expect(result.tracks).toEqual([
      expect.objectContaining({
        id: 1809158117,
        title: 'Ferris Wheel',
        album: expect.objectContaining({
          id: 331818647,
          title: 'Mercury - Acts 1 & 2',
          cover_medium: 'mercury-cover',
        }),
      }),
    ]);
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/album/331818647');
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/album/331818647/tracks?limit=500');
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/track/1809158117');
  });

  it('returns Deezer genre details with top tracks and artists', async () => {
    const artists = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      name: `Artist ${index + 1}`,
    }));
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/genre/132/artists')) {
        return { ok: true, json: async () => ({ data: artists }) };
      }
      if (url.includes('/chart/132/tracks')) {
        return { ok: true, json: async () => ({ data: [{ id: 1, title: 'Track' }] }) };
      }
      return {
        ok: true,
        json: async () => ({
          id: 132,
          name: 'Pop',
          picture_big: 'picture',
          type: 'genre',
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await createService().getDeezerGenre('132');

    expect(result.genre).toMatchObject({ id: 132, name: 'Pop', picture_big: 'picture' });
    expect(result.tracks).toEqual([{ id: 1, title: 'Track' }]);
    expect(result.artists).toEqual(artists.slice(0, 10));
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/genre/132');
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/chart/132/tracks?limit=50');
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/genre/132/artists');
  });

  it('returns Deezer playlist details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 20,
          title: 'Chart',
          nb_tracks: 1,
          creator: { id: 3, name: 'Deezer' },
          tracks: { data: [{ id: 2, title: 'Track' }] },
        }),
      })
    );

    const result = await createService().getDeezerPlaylist('20');

    expect(result.playlist).toMatchObject({
      id: 20,
      title: 'Chart',
      user: { id: 3, name: 'Deezer' },
    });
    expect(result.tracks).toEqual([{ id: 2, title: 'Track' }]);
  });
});

describe('MusicService shared tracks and per-user links', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const deezerPayload = {
    id: 42,
    title: 'Shared Track',
    duration: 180,
    artist: { id: 7, name: 'Artist' },
    album: { id: 9, title: 'Album' },
  };

  function createSharedService() {
    const sharedTrack = {
      id: 'track-1',
      deezerId: '42',
      title: 'Shared Track',
      status: 'COMPLETED',
      s3Key: 'tracks/42/audio.mp3',
    };
    const prisma = {
      track: {
        findUnique: vi.fn(async () => sharedTrack),
        upsert: vi.fn(async () => sharedTrack),
        deleteMany: vi.fn(async () => ({ count: 1 })),
      },
      favoriteArtist: {
        findUnique: vi.fn(async () => null),
      },
      userTrack: {
        upsert: vi.fn(async ({ create }: { create: { userId: string; trackId: string } }) => ({
          id: `link-${create.userId}`,
          ...create,
          createdAt: new Date('2026-01-01T00:00:00Z'),
        })),
        findUnique: vi.fn(async ({ where }: { where: { userId_trackId: { userId: string } } }) => ({
          id: `link-${where.userId_trackId.userId}`,
        })),
        count: vi.fn(async () => 1),
        delete: vi.fn(async () => ({})),
      },
    };
    const library = {
      toPublicTrack: vi.fn((track: unknown) => track),
      broadcast: vi.fn(async () => undefined),
    };
    const processing = {
      enqueueDownload: vi.fn(async (track: unknown) => track),
      retry: vi.fn(async (track: unknown) => track),
      startAutoAnalyses: vi.fn(async () => undefined),
    };
    const s3 = { delete: vi.fn(async () => undefined) };
    const service = new MusicService(
      prisma as never,
      library as never,
      processing as never,
      s3 as never,
    );
    return { service, prisma, library, processing, s3 };
  }

  it('stores all Deezer contributors when adding a track', async () => {
    const { service, prisma } = createSharedService();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 42,
        contributors: [
          { id: 7, name: 'Macan', role: 'Main', picture_medium: 'macan.jpg' },
          { id: 8, name: 'Баста', role: 'Main', picture_medium: 'basta.jpg' },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await service.addTrack('user-1', deezerPayload);

    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/track/42');
    expect(prisma.track.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          metadata: expect.objectContaining({
            contributors: [
              { deezerId: '7', name: 'Macan', picture: 'macan.jpg' },
              { deezerId: '8', name: 'Баста', picture: 'basta.jpg' },
            ],
          }),
        }),
        update: expect.objectContaining({
          metadata: expect.objectContaining({
            contributors: [
              { deezerId: '7', name: 'Macan', picture: 'macan.jpg' },
              { deezerId: '8', name: 'Баста', picture: 'basta.jpg' },
            ],
          }),
        }),
      }),
    );
  });

  it('keeps stored contributors when re-adding a track without refetching them', async () => {
    const { service, prisma } = createSharedService();
    const storedTrack = {
      id: 'track-1',
      deezerId: '42',
      title: 'Shared Track',
      status: 'COMPLETED',
      s3Key: 'tracks/42/audio.mp3',
      metadata: {
        contributors: [
          { deezerId: '7', name: 'Macan', picture: 'macan.jpg' },
          { deezerId: '8', name: 'Баста', picture: 'basta.jpg' },
        ],
      },
    };
    prisma.track.findUnique.mockResolvedValue(storedTrack);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await service.addTrack('user-1', deezerPayload);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.track.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          metadata: expect.objectContaining({
            contributors: storedTrack.metadata.contributors,
          }),
        }),
      }),
    );
  });

  it('adds an existing shared track to another user without downloading it again', async () => {
    const { service, prisma, processing } = createSharedService();

    await service.addTrack('user-2', deezerPayload);

    expect(prisma.userTrack.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_trackId: { userId: 'user-2', trackId: 'track-1' } },
        create: { userId: 'user-2', trackId: 'track-1' },
      }),
    );
    expect(processing.enqueueDownload).not.toHaveBeenCalled();
    expect(processing.retry).not.toHaveBeenCalled();
  });

  it('keeps the shared track and its S3 object when another user still owns it', async () => {
    const { service, prisma, s3, library } = createSharedService();

    await service.removeTrack('user-1', '42');

    expect(prisma.userTrack.delete).toHaveBeenCalled();
    expect(s3.delete).not.toHaveBeenCalled();
    expect(prisma.track.deleteMany).not.toHaveBeenCalled();
    expect(library.broadcast).toHaveBeenCalled();
  });

  it('keeps the shared track and S3 object after the last user removes it', async () => {
    const { service, prisma, s3, library } = createSharedService();
    prisma.userTrack.count.mockResolvedValue(0);

    await service.removeTrack('user-1', '42');

    expect(prisma.userTrack.delete).toHaveBeenCalled();
    expect(s3.delete).not.toHaveBeenCalled();
    expect(prisma.track.deleteMany).not.toHaveBeenCalled();
    expect(library.broadcast).toHaveBeenCalled();
  });

  it('leaves a shared track untouched for other users while preserving its audio', async () => {
    const { service, prisma, s3 } = createSharedService();

    await service.removeTrack('user-1', '42');

    expect(prisma.userTrack.delete).toHaveBeenCalled();
    expect(s3.delete).not.toHaveBeenCalled();
    expect(prisma.track.deleteMany).not.toHaveBeenCalled();
  });
});

describe('MusicService.removeTrackCompletely', () => {
  it('deletes the shared track and stored assets for every user', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          id: 'track-1',
          s3Key: 'tracks/42/audio.mp3',
          textAnalysisS3Key: 'tracks/42/lyrics.json',
        })),
        deleteMany: vi.fn(async () => ({ count: 1 })),
      },
    };
    const library = { broadcast: vi.fn(async () => undefined) };
    const s3 = { delete: vi.fn(async () => undefined) };
    const service = new MusicService(
      prisma as never,
      library as never,
      {} as never,
      s3 as never,
    );

    await service.removeTrackCompletely('42');

    expect(s3.delete).toHaveBeenCalledWith('tracks/42/audio.mp3');
    expect(s3.delete).toHaveBeenCalledWith('tracks/42/lyrics.json');
    expect(prisma.track.deleteMany).toHaveBeenCalledWith({ where: { id: 'track-1' } });
    expect(library.broadcast).toHaveBeenCalled();
  });
});

describe('MusicService admin tracks', () => {
  it('returns a paginated shared track list with global queue stats', async () => {
    const queue = {
      total: 132,
      queued: 0,
      downloading: 0,
      downloaded: 0,
      analyzing: 0,
      completed: 132,
      failed: 0,
      stopped: 0,
      remaining: 0,
    };
    const library = {
      listAllTracks: vi.fn(async () => ({
        items: [{ deezerId: '42' }],
        index: 20,
        limit: 20,
        hasMore: true,
      })),
      getQueueStats: vi.fn(async () => queue),
    };
    const service = new MusicService(
      {} as never,
      library as never,
      {} as never,
      {} as never,
    );

    const result = await service.getAdminTracks('20', '20', 'artist');

    expect(library.listAllTracks).toHaveBeenCalledWith(20, 20, 'artist');
    expect(library.getQueueStats).toHaveBeenCalledWith();
    expect(result).toEqual({
      items: [{ deezerId: '42' }],
      index: 20,
      limit: 20,
      hasMore: true,
      queue,
    });
  });

  it('runs analysis for any shared track without library ownership', async () => {
    const track = { id: 'track-1', deezerId: '42' };
    const prisma = {
      track: { findUnique: vi.fn(async () => track) },
    };
    const processing = {
      startTrackVector: vi.fn(async () => ({ ...track, vectorAnalysisStatus: 'QUEUED' })),
    };
    const library = { toPublicTrack: vi.fn((value: unknown) => value) };
    const service = new MusicService(
      prisma as never,
      library as never,
      processing as never,
      {} as never,
    );

    const result = await service.setSharedTrackAnalysis('42', 'vector', 'start');

    expect(prisma.track.findUnique).toHaveBeenCalledWith({ where: { deezerId: '42' } });
    expect(processing.startTrackVector).toHaveBeenCalledWith(track);
    expect(result).toMatchObject({ vectorAnalysisStatus: 'QUEUED' });
  });

  it('rejects invalid admin analysis kinds and actions', async () => {
    const service = new MusicService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(service.setSharedTrackAnalysis('42', 'unknown', 'start')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.setSharedTrackAnalysis('42', 'genre', 'unknown')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('returns a shared track by Deezer id for the admin detail page', async () => {
    const track = { id: 'track-1', deezerId: '42' };
    const prisma = {
      track: { findUnique: vi.fn(async () => track) },
    };
    const library = {
      toPublicTrack: vi.fn((value: unknown) => ({ ...(value as object), publicUrl: null })),
    };
    const service = new MusicService(
      prisma as never,
      library as never,
      {} as never,
      {} as never,
    );

    const result = await service.getSharedTrack('42');

    expect(prisma.track.findUnique).toHaveBeenCalledWith({ where: { deezerId: '42' } });
    expect(library.toPublicTrack).toHaveBeenCalledWith(track);
    expect(result).toEqual({ id: 'track-1', deezerId: '42', publicUrl: null });
  });

  it('rejects an unknown shared track on the admin detail page', async () => {
    const prisma = {
      track: { findUnique: vi.fn(async () => null) },
    };
    const service = new MusicService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(service.getSharedTrack('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('retries all tracks with download errors in one batch and broadcasts once', async () => {
    const tracks = [
      { id: 'track-1', deezerId: '10', status: 'FAILED', downloadError: 'boom' },
      { id: 'track-2', deezerId: '11', status: 'FAILED', downloadError: 'timeout' },
    ];
    const prisma = {
      track: { findMany: vi.fn(async () => tracks) },
    };
    const processing = {
      enqueueDownload: vi.fn(async (track: unknown) => track),
    };
    const library = {
      broadcast: vi.fn(async () => undefined),
    };
    const service = new MusicService(
      prisma as never,
      library as never,
      processing as never,
      {} as never,
    );

    const result = await service.retryFailedDownloadTracks();

    expect(prisma.track.findMany).toHaveBeenCalledWith({
      where: { status: 'FAILED', downloadError: { not: null } },
      orderBy: { createdAt: 'desc' },
    });
    expect(processing.enqueueDownload).toHaveBeenCalledTimes(2);
    expect(processing.enqueueDownload).toHaveBeenNthCalledWith(1, tracks[0], false);
    expect(processing.enqueueDownload).toHaveBeenNthCalledWith(2, tracks[1], false);
    expect(library.broadcast).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ retried: 2 });
  });

  it('returns zero without processing or broadcasting when no download errors exist', async () => {
    const prisma = {
      track: { findMany: vi.fn(async () => []) },
    };
    const processing = { enqueueDownload: vi.fn() };
    const library = { broadcast: vi.fn() };
    const service = new MusicService(
      prisma as never,
      library as never,
      processing as never,
      {} as never,
    );

    const result = await service.retryFailedDownloadTracks();

    expect(processing.enqueueDownload).not.toHaveBeenCalled();
    expect(library.broadcast).not.toHaveBeenCalled();
    expect(result).toEqual({ retried: 0 });
  });
});

describe('MusicService.getArtist', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns saved tracks plus Deezer top tracks and albums', async () => {
    const artist = { deezerId: '42', name: 'Artist' };
    const savedTracks = [{ deezerId: '1', title: 'Saved' }];
    const queue = { total: 1 };
    const prisma = {
      favoriteArtist: { findUnique: vi.fn(async () => artist) },
    };
    const library = {
      getTracksForArtist: vi.fn(async () => savedTracks),
      getQueueStats: vi.fn(async () => queue),
    };
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/top?')) {
        return { ok: true, json: async () => ({ data: [{ id: 10, title: 'Top' }] }) };
      }
      if (url.includes('/albums?')) {
        return { ok: true, json: async () => ({ data: [{ id: 20, title: 'Album' }] }) };
      }
      return { ok: false, json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);
    const service = new MusicService(
      prisma as never,
      library as never,
      {} as never,
      {} as never,
    );

    const result = await service.getArtist('user-1', '42');

    expect(library.getTracksForArtist).toHaveBeenCalledWith('user-1', '42');
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/artist/42/top?limit=50');
    expect(fetchMock).toHaveBeenCalledWith('https://api.deezer.com/artist/42/albums?limit=50');
    expect(result).toEqual({
      artist,
      tracks: savedTracks,
      topTracks: [{ id: 10, title: 'Top' }],
      albums: [{ id: 20, title: 'Album' }],
      queue,
    });
  });

  it('keeps artist detail working when Deezer top tracks and albums fail', async () => {
    const artist = { deezerId: '42', name: 'Artist' };
    const prisma = {
      favoriteArtist: { findUnique: vi.fn(async () => artist) },
    };
    const library = {
      getTracksForArtist: vi.fn(async () => []),
      getQueueStats: vi.fn(async () => ({ total: 0 })),
    };
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const service = new MusicService(
      prisma as never,
      library as never,
      {} as never,
      {} as never,
    );

    const result = await service.getArtist('user-1', '42');

    expect(result.topTracks).toEqual([]);
    expect(result.albums).toEqual([]);
  });
});
