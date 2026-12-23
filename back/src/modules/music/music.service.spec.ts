import { BadGatewayException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
