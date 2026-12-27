import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { S3Service } from '../../infrastructure/s3/s3.service.js';
import { MusicLibraryService } from './music-library.service.js';
import { TrackProcessingService } from './track-processing.service.js';
import { buildVectorMap } from './vector-map.js';
import {
  fetchTrackContributors,
  normalizeContributors,
  storedContributors,
} from './track-contributors.js';

interface DeezerCollection {
  data?: Array<Record<string, any>>;
}

interface DeezerChartResponse {
  tracks?: DeezerCollection;
  albums?: DeezerCollection;
  artists?: DeezerCollection;
  playlists?: DeezerCollection;
  error?: unknown;
}

export interface DeezerGenre {
  id: number;
  name: string;
  picture?: string;
  picture_small?: string;
  picture_medium?: string;
  picture_big?: string;
  picture_xl?: string;
  type?: string;
}

const HOME_TRACK_LIMIT = 12;
const HOME_SECTION_LIMIT = 10;
const ADMIN_TRACK_LIMIT = 20;
const HOME_SECTION_KEYS: Record<string, 'tracks' | 'albums' | 'artists' | 'playlists'> = {
  tracks: 'tracks',
  albums: 'albums',
  artists: 'artists',
  charts: 'playlists',
};
const HOME_GENRE_DETAIL_TRACK_LIMIT = 50;
const HOME_GENRE_ARTIST_LIMIT = 10;
const ARTIST_ALBUMS_LIMIT = 50;

@Injectable()
export class MusicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly library: MusicLibraryService,
    private readonly processing: TrackProcessingService,
    private readonly s3: S3Service,
  ) {}

  async search(query: string) {
    try {
      const [artistsResponse, tracksResponse] = await Promise.all([
        fetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(query)}&limit=12`),
        fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=20`),
      ]);
      if (!artistsResponse.ok || !tracksResponse.ok) {
        throw new BadGatewayException('Deezer search request failed');
      }
      const artists = (await artistsResponse.json()) as DeezerCollection;
      const tracks = (await tracksResponse.json()) as DeezerCollection;
      return {
        artists: artists.data ?? [],
        tracks: tracks.data ?? [],
      };
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;
      throw new BadGatewayException('Could not reach Deezer');
    }
  }

  async getHome() {
    const [payload, genres] = await Promise.all([
      this.fetchDeezerJson(
        `https://api.deezer.com/chart?limit=${HOME_TRACK_LIMIT}`,
      ) as Promise<DeezerChartResponse>,
      this.fetchDeezerGenres().catch(() => [] as DeezerGenre[]),
    ]);
    return {
      tracks: (payload.tracks?.data ?? []).slice(0, HOME_TRACK_LIMIT),
      albums: (payload.albums?.data ?? []).slice(0, HOME_SECTION_LIMIT),
      artists: (payload.artists?.data ?? []).slice(0, HOME_SECTION_LIMIT),
      charts: (payload.playlists?.data ?? []).slice(0, HOME_SECTION_LIMIT),
      genres: genres.slice(0, HOME_SECTION_LIMIT),
    };
  }

  async getHomeSection(section: string, index?: string, limit?: string) {
    if (section === 'genres') {
      const pagination = this.parsePagination(index, limit, HOME_SECTION_LIMIT);
      const genres = await this.fetchDeezerGenres();
      const items = genres.slice(pagination.index, pagination.index + pagination.limit);
      return {
        items,
        index: pagination.index,
        limit: pagination.limit,
        hasMore: pagination.index + pagination.limit < genres.length,
      };
    }
    const sectionKey = HOME_SECTION_KEYS[section];
    if (!sectionKey) throw new BadRequestException('Unknown home section');
    const pagination = this.parsePagination(index, limit, HOME_TRACK_LIMIT);
    const payload = (await this.fetchDeezerJson(
      `https://api.deezer.com/chart?index=${pagination.index}&limit=${pagination.limit + 1}`,
    )) as DeezerChartResponse;
    const raw = payload[sectionKey]?.data ?? [];
    return {
      items: raw.slice(0, pagination.limit),
      index: pagination.index,
      limit: pagination.limit,
      hasMore: raw.length > pagination.limit,
    };
  }

  async getDeezerGenre(deezerId: string) {
    const id = encodeURIComponent(deezerId);
    const [genrePayload, tracksPayload, artistsPayload] = await Promise.all([
      this.fetchDeezerJson(`https://api.deezer.com/genre/${id}`, 'Genre not found'),
      this.fetchDeezerJson(
        `https://api.deezer.com/chart/${id}/tracks?limit=${HOME_GENRE_DETAIL_TRACK_LIMIT}`,
      ).catch(() => ({ data: [] as Array<Record<string, any>> })),
      this.fetchDeezerJson(`https://api.deezer.com/genre/${id}/artists`).catch(() => ({
        data: [] as Array<Record<string, any>>,
      })),
    ]);
    const genre: DeezerGenre = {
      id: genrePayload.id,
      name: genrePayload.name,
      picture: genrePayload.picture,
      picture_medium: genrePayload.picture_medium,
      picture_big: genrePayload.picture_big,
      picture_xl: genrePayload.picture_xl,
      type: genrePayload.type,
    };
    return {
      genre,
      tracks: (tracksPayload.data ?? []) as Array<Record<string, any>>,
      artists: ((artistsPayload.data ?? []) as Array<Record<string, any>>).slice(
        0,
        HOME_GENRE_ARTIST_LIMIT,
      ),
    };
  }

  private async fetchDeezerGenres(): Promise<DeezerGenre[]> {
    const payload = await this.fetchDeezerJson('https://api.deezer.com/genre');
    const genres = (payload.data ?? []) as DeezerGenre[];
    return genres.filter((genre) => genre.id !== 0);
  }

  async getDeezerAlbum(deezerId: string) {
    const requestedId = String(deezerId);
    let payload = await this.fetchDeezerJson(
      `https://api.deezer.com/album/${encodeURIComponent(deezerId)}`,
      'Album not found',
    );
    let rawTracks = (payload.tracks?.data ?? []) as Array<Record<string, any>>;
    if (String(payload.id) !== requestedId) {
      const tracksPayload = await this.fetchDeezerJson(
        `https://api.deezer.com/album/${encodeURIComponent(deezerId)}/tracks?limit=500`,
        'Album not found',
      );
      rawTracks = (tracksPayload.data ?? []) as Array<Record<string, any>>;
      const firstTrackId = rawTracks[0]?.id;
      if (firstTrackId !== undefined && firstTrackId !== null) {
        const trackPayload = await this.fetchDeezerJson(
          `https://api.deezer.com/track/${encodeURIComponent(String(firstTrackId))}`,
          'Album not found',
        );
        if (trackPayload.album && String(trackPayload.album.id) === requestedId) {
          payload = {
            ...trackPayload.album,
            artist: trackPayload.artist,
            nb_tracks: tracksPayload.total ?? rawTracks.length,
          };
        }
      }
    }
    const album = {
      id: payload.id,
      title: payload.title,
      cover: payload.cover,
      cover_medium: payload.cover_medium,
      cover_big: payload.cover_big,
      link: payload.link,
      nb_tracks: payload.nb_tracks,
      release_date: payload.release_date,
      artist: payload.artist
        ? { id: payload.artist.id, name: payload.artist.name }
        : undefined,
    };
    const tracks = rawTracks.map((track) => ({
      ...track,
      album: track.album ?? {
        id: album.id,
        title: album.title,
        cover: album.cover,
        cover_medium: album.cover_medium,
        cover_big: album.cover_big,
      },
    }));
    return { album, tracks };
  }

  async getDeezerPlaylist(deezerId: string) {
    const payload = await this.fetchDeezerJson(
      `https://api.deezer.com/playlist/${encodeURIComponent(deezerId)}`,
      'Playlist not found',
    );
    const playlist = {
      id: payload.id,
      title: payload.title,
      nb_tracks: payload.nb_tracks,
      picture: payload.picture,
      picture_medium: payload.picture_medium,
      picture_big: payload.picture_big,
      link: payload.link,
      user: payload.user
        ? { id: payload.user.id, name: payload.user.name }
        : payload.creator
          ? { id: payload.creator.id, name: payload.creator.name }
          : undefined,
    };
    return {
      playlist,
      tracks: (payload.tracks?.data ?? []) as Array<Record<string, any>>,
    };
  }

  async getLibraryTracks(userId: string, index?: string, limit?: string) {
    const pagination = this.parsePagination(index, limit, HOME_TRACK_LIMIT);
    return this.library.listTracks(userId, pagination.index, pagination.limit);
  }

  async getAdminTracks(index?: string, limit?: string, query?: string) {
    const pagination = this.parsePagination(index, limit, ADMIN_TRACK_LIMIT);
    const [result, queue] = await Promise.all([
      this.library.listAllTracks(
        pagination.index,
        pagination.limit,
        query,
      ),
      this.library.getQueueStats(),
    ]);
    return { ...result, queue };
  }

  async getSharedTrack(deezerId: string) {
    return this.library.toPublicTrack(await this.requireSharedTrack(deezerId));
  }

  async retryFailedDownloadTracks(): Promise<{ retried: number }> {
    const tracks = await this.prisma.track.findMany({
      where: { status: 'FAILED', downloadError: { not: null } },
      orderBy: { createdAt: 'desc' },
    });
    let retried = 0;
    try {
      for (const track of tracks) {
        await this.processing.enqueueDownload(track, false);
        retried += 1;
      }
    } finally {
      if (retried > 0) await this.library.broadcast();
    }
    return { retried };
  }

  async getLibraryArtists(index?: string, limit?: string) {
    const pagination = this.parsePagination(index, limit, HOME_SECTION_LIMIT);
    return this.library.listArtists(pagination.index, pagination.limit);
  }

  async getLibraryAlbums(userId: string, index?: string, limit?: string) {
    const pagination = this.parsePagination(index, limit, HOME_SECTION_LIMIT);
    return this.library.listAlbums(userId, pagination.index, pagination.limit);
  }

  async getLibraryAlbum(userId: string, albumId: string) {
    const result = await this.library.getAlbum(userId, albumId);
    if (!result) throw new NotFoundException('Album not found');
    return result;
  }

  async getLibraryPlaylists(index?: string, limit?: string) {
    const pagination = this.parsePagination(index, limit, HOME_SECTION_LIMIT);
    return this.library.listPlaylists(pagination.index, pagination.limit);
  }

  async getLibraryPlaylist(deezerId: string) {
    const playlist = await this.library.getPlaylist(deezerId);
    if (!playlist) throw new NotFoundException('Playlist not found');
    let tracks: Array<Record<string, any>> = [];
    try {
      const deezer = await this.getDeezerPlaylist(deezerId);
      tracks = deezer.tracks;
    } catch {
      tracks = [];
    }
    return { playlist, tracks };
  }

  async getFavorites(userId: string) {
    return this.library.getFavorites(userId);
  }

  async getArtist(userId: string, deezerId: string) {
    const favoriteArtist = await this.prisma.favoriteArtist.findUnique({
      where: { deezerId },
    });
    let artist: Record<string, unknown> | null = favoriteArtist;
    if (!artist) {
      const response = await fetch(`https://api.deezer.com/artist/${encodeURIComponent(deezerId)}`);
      if (!response.ok) throw new NotFoundException('Artist not found');
      const deezerArtist = (await response.json()) as Record<string, unknown>;
      if (typeof deezerArtist.error === 'object') throw new NotFoundException('Artist not found');
      artist = {
        deezerId: String(deezerArtist.id),
        name: deezerArtist.name,
        picture: deezerArtist.picture,
        pictureSmall: deezerArtist.picture_small,
        pictureMedium: deezerArtist.picture_medium,
        pictureBig: deezerArtist.picture_big,
        pictureXl: deezerArtist.picture_xl,
        link: deezerArtist.link,
      };
    }

    const tracks = await this.library.getTracksForArtist(userId, deezerId);
    const encodedId = encodeURIComponent(deezerId);
    const [topTracks, albums] = await Promise.all([
      this.fetchArtistCollection(`https://api.deezer.com/artist/${encodedId}/top?limit=50`),
      this.fetchArtistCollection(
        `https://api.deezer.com/artist/${encodedId}/albums?limit=${ARTIST_ALBUMS_LIMIT}`,
      ),
    ]);
    return {
      artist,
      tracks,
      topTracks,
      albums,
      queue: await this.library.getQueueStats(userId),
    };
  }

  async addArtist(artist: Record<string, unknown>) {
    const source = this.findDeezerPayload(artist) ?? artist;
    const deezerId = this.requireDeezerId(artist);
    const favoriteArtist = await this.prisma.favoriteArtist.upsert({
      where: { deezerId },
      create: {
        deezerId,
        name: this.requireString(source, 'name'),
        picture: this.optionalString(source, 'picture'),
        pictureSmall: this.optionalString(source, 'picture_small'),
        pictureMedium: this.optionalString(source, 'picture_medium'),
        pictureBig: this.optionalString(source, 'picture_big'),
        pictureXl: this.optionalString(source, 'picture_xl'),
        link: this.optionalString(source, 'link'),
        metadata: source as Prisma.InputJsonObject,
      },
      update: {
        name: this.requireString(source, 'name'),
        picture: this.optionalString(source, 'picture'),
        pictureSmall: this.optionalString(source, 'picture_small'),
        pictureMedium: this.optionalString(source, 'picture_medium'),
        pictureBig: this.optionalString(source, 'picture_big'),
        pictureXl: this.optionalString(source, 'picture_xl'),
        link: this.optionalString(source, 'link'),
        metadata: source as Prisma.InputJsonObject,
      },
    });
    await this.library.reconcileTrackArtistLinks();
    await this.library.broadcast();
    return favoriteArtist;
  }

  async removeArtist(deezerId: string) {
    await this.prisma.favoriteArtist.deleteMany({ where: { deezerId } });
    await this.library.broadcast();
    return { success: true };
  }

  async addPlaylist(playlist: Record<string, unknown>) {
    const source = this.findDeezerPayload(playlist) ?? playlist;
    const deezerId = this.requireDeezerId(playlist);
    const savedPlaylist = await this.prisma.favoritePlaylist.upsert({
      where: { deezerId },
      create: {
        deezerId,
        title: this.requireString(source, 'title'),
        nbTracks: this.optionalNumber(source, 'nb_tracks'),
        picture: this.optionalString(source, 'picture'),
        pictureSmall: this.optionalString(source, 'picture_small'),
        pictureMedium: this.optionalString(source, 'picture_medium'),
        pictureBig: this.optionalString(source, 'picture_big'),
        pictureXl: this.optionalString(source, 'picture_xl'),
        link: this.optionalString(source, 'link'),
        metadata: source as Prisma.InputJsonObject,
      },
      update: {
        title: this.requireString(source, 'title'),
        nbTracks: this.optionalNumber(source, 'nb_tracks'),
        picture: this.optionalString(source, 'picture'),
        pictureSmall: this.optionalString(source, 'picture_small'),
        pictureMedium: this.optionalString(source, 'picture_medium'),
        pictureBig: this.optionalString(source, 'picture_big'),
        pictureXl: this.optionalString(source, 'picture_xl'),
        link: this.optionalString(source, 'link'),
        metadata: source as Prisma.InputJsonObject,
      },
    });
    await this.library.broadcast();
    return savedPlaylist;
  }

  async removePlaylist(deezerId: string) {
    await this.prisma.favoritePlaylist.deleteMany({ where: { deezerId } });
    await this.library.broadcast();
    return { success: true };
  }

  async addTrack(userId: string, track: Record<string, unknown>) {
    const deezerId = this.requireDeezerId(track);
    const artist = this.objectValue(track, 'artist');
    const album = this.objectValue(track, 'album');
    const title = this.requireString(track, 'title');
    const artistName = artist ? this.optionalString(artist, 'name') : null;
    if (!artistName) throw new BadRequestException('Track artist name is required');

    const existing = await this.prisma.track.findUnique({ where: { deezerId } });
    let contributors = normalizeContributors(track.contributors);
    if (contributors === null) {
      contributors = storedContributors(existing?.metadata);
    }
    if (contributors === null) {
      contributors = await fetchTrackContributors(deezerId);
    }
    const metadata: Record<string, unknown> =
      contributors !== null ? { ...track, contributors } : track;
    const artistDeezerIdCandidate = artist ? this.optionalDeezerId(artist) : null;
    const savedArtist = artistDeezerIdCandidate
      ? await this.prisma.favoriteArtist.findUnique({ where: { deezerId: artistDeezerIdCandidate }, select: { deezerId: true } })
      : null;
    const artistDeezerId = savedArtist?.deezerId ?? null;
    const resetProcessing = !existing || existing.status === 'FAILED';
    const processingData = resetProcessing
      ? {
          status: 'QUEUED' as const,
          downloadProgress: 0,
          downloadError: null,
          analysisProgress: 0,
          analysisStage: 'Queued',
          analysisError: null,
          processingStartedAt: new Date(),
        }
      : {};
    const sharedTrack = await this.prisma.track.upsert({
      where: { deezerId },
      create: {
        deezerId,
        title,
        titleShort: this.optionalString(track, 'title_short'),
        link: this.optionalString(track, 'link'),
        preview: this.optionalString(track, 'preview'),
        duration: this.optionalNumber(track, 'duration'),
        rank: this.optionalNumber(track, 'rank'),
        explicitLyrics: this.optionalBoolean(track, 'explicit_lyrics'),
        artistName: artist ? this.optionalString(artist, 'name') : null,
        artistDeezerId,
        artistPicture: artist ? this.optionalString(artist, 'picture_medium') : null,
        albumTitle: album ? this.optionalString(album, 'title') : null,
        albumCover: album ? this.optionalString(album, 'cover') : null,
        albumCoverSmall: album ? this.optionalString(album, 'cover_small') : null,
        albumCoverMedium: album ? this.optionalString(album, 'cover_medium') : null,
        albumCoverBig: album ? this.optionalString(album, 'cover_big') : null,
        albumCoverXl: album ? this.optionalString(album, 'cover_xl') : null,
        metadata: metadata as Prisma.InputJsonObject,
        status: 'QUEUED',
        downloadProgress: 0,
        analysisProgress: 0,
        analysisStage: 'Queued',
        processingStartedAt: new Date(),
      },
      update: {
        title,
        titleShort: this.optionalString(track, 'title_short'),
        link: this.optionalString(track, 'link'),
        preview: this.optionalString(track, 'preview'),
        duration: this.optionalNumber(track, 'duration'),
        rank: this.optionalNumber(track, 'rank'),
        explicitLyrics: this.optionalBoolean(track, 'explicit_lyrics'),
        artistName: artist ? this.optionalString(artist, 'name') : null,
        artistDeezerId,
        artistPicture: artist ? this.optionalString(artist, 'picture_medium') : null,
        albumTitle: album ? this.optionalString(album, 'title') : null,
        albumCover: album ? this.optionalString(album, 'cover') : null,
        albumCoverSmall: album ? this.optionalString(album, 'cover_small') : null,
        albumCoverMedium: album ? this.optionalString(album, 'cover_medium') : null,
        albumCoverBig: album ? this.optionalString(album, 'cover_big') : null,
        albumCoverXl: album ? this.optionalString(album, 'cover_xl') : null,
        metadata: metadata as Prisma.InputJsonObject,
        ...processingData,
      },
    });

    // The track row and its processing are shared; this only links it to the
    // current user's media library.
    const link = await this.prisma.userTrack.upsert({
      where: {
        userId_trackId: { userId, trackId: sharedTrack.id },
      },
      create: { userId, trackId: sharedTrack.id },
      update: {},
    });

    if (!existing) {
      return this.library.toPublicTrack(
        await this.processing.enqueueDownload(sharedTrack),
        link.createdAt,
      );
    }
    if (existing.status === 'FAILED') {
      return this.library.toPublicTrack(
        await this.processing.retry(sharedTrack),
        link.createdAt,
      );
    }
    if (
      existing.s3Key &&
      (existing.status === 'DOWNLOADED' || existing.status === 'QUEUED')
    ) {
      await this.processing.startAutoAnalyses(sharedTrack, false);
      const refreshed = await this.prisma.track.findUnique({
        where: { id: sharedTrack.id },
      });
      await this.library.broadcast();
      return this.library.toPublicTrack(refreshed ?? sharedTrack, link.createdAt);
    }
    await this.library.broadcast();
    return this.library.toPublicTrack(sharedTrack, link.createdAt);
  }

  async removeTrack(userId: string, deezerId: string) {
    const track = await this.prisma.track.findUnique({
      where: { deezerId },
      select: { id: true },
    });
    if (!track) return { success: true };
    const link = await this.prisma.userTrack.findUnique({
      where: { userId_trackId: { userId, trackId: track.id } },
    });
    if (!link) return { success: true };

    // Shared tracks and their stored audio/results stay in the database; only
    // the current user's library link is removed.
    await this.prisma.userTrack.delete({ where: { id: link.id } });
    await this.library.broadcast();
    return { success: true };
  }

  async removeTrackCompletely(deezerId: string) {
    const track = await this.prisma.track.findUnique({
      where: { deezerId },
      select: { id: true, s3Key: true, textAnalysisS3Key: true },
    });
    if (!track) return { success: true };

    for (const key of [track.s3Key, track.textAnalysisS3Key]) {
      if (!key) continue;
      try {
        await this.s3.delete(key);
      } catch {
        // Global removal should still succeed if S3 cleanup is unavailable.
      }
    }
    await this.prisma.track.deleteMany({ where: { id: track.id } });
    await this.library.broadcast();
    return { success: true };
  }

  async retryTrack(userId: string, deezerId: string) {
    const track = await this.requireTrack(userId, deezerId);
    return this.library.toPublicTrack(await this.processing.retry(track));
  }

  async stopTrackGenre(userId: string, deezerId: string) {
    const track = await this.requireTrack(userId, deezerId);
    return this.library.toPublicTrack(await this.processing.stopTrackGenre(track));
  }

  async startTrackGenre(userId: string, deezerId: string) {
    const track = await this.requireTrack(userId, deezerId);
    return this.library.toPublicTrack(await this.processing.startTrackGenre(track));
  }

  async resetTrackGenre(userId: string, deezerId: string) {
    const track = await this.requireTrack(userId, deezerId);
    return this.library.toPublicTrack(await this.processing.resetTrackGenre(track));
  }

  async stopTrackText(userId: string, deezerId: string) {
    const track = await this.requireTrack(userId, deezerId);
    return this.library.toPublicTrack(await this.processing.stopTrackText(track));
  }

  async startTrackText(userId: string, deezerId: string) {
    const track = await this.requireTrack(userId, deezerId);
    return this.library.toPublicTrack(await this.processing.startTrackText(track));
  }

  async resetTrackText(userId: string, deezerId: string) {
    const track = await this.requireTrack(userId, deezerId);
    return this.library.toPublicTrack(await this.processing.resetTrackText(track));
  }

  async stopTrackVector(userId: string, deezerId: string) {
    const track = await this.requireTrack(userId, deezerId);
    return this.library.toPublicTrack(await this.processing.stopTrackVector(track));
  }

  async startTrackVector(userId: string, deezerId: string) {
    const track = await this.requireTrack(userId, deezerId);
    return this.library.toPublicTrack(await this.processing.startTrackVector(track));
  }

  async resetTrackVector(userId: string, deezerId: string) {
    const track = await this.requireTrack(userId, deezerId);
    return this.library.toPublicTrack(await this.processing.resetTrackVector(track));
  }

  async retrySharedTrack(deezerId: string) {
    const track = await this.requireSharedTrack(deezerId);
    return this.library.toPublicTrack(await this.processing.retry(track));
  }

  async setSharedTrackAnalysis(
    deezerId: string,
    kind: string,
    action: string,
  ) {
    if (kind !== 'genre' && kind !== 'text' && kind !== 'vector') {
      throw new BadRequestException('Unknown analysis kind');
    }
    if (action !== 'start' && action !== 'stop' && action !== 'reset') {
      throw new BadRequestException('Unknown analysis action');
    }
    const track = await this.requireSharedTrack(deezerId);
    let updated: Awaited<ReturnType<TrackProcessingService['retry']>>;
    if (kind === 'genre') {
      if (action === 'start') updated = await this.processing.startTrackGenre(track);
      else if (action === 'stop') updated = await this.processing.stopTrackGenre(track);
      else updated = await this.processing.resetTrackGenre(track);
    } else if (kind === 'text') {
      if (action === 'start') updated = await this.processing.startTrackText(track);
      else if (action === 'stop') updated = await this.processing.stopTrackText(track);
      else updated = await this.processing.resetTrackText(track);
    } else {
      if (action === 'start') updated = await this.processing.startTrackVector(track);
      else if (action === 'stop') updated = await this.processing.stopTrackVector(track);
      else updated = await this.processing.resetTrackVector(track);
    }
    return this.library.toPublicTrack(updated);
  }

  async getVectorMap() {
    const tracks = await this.prisma.track.findMany({
      where: { vectorAnalysisStatus: 'COMPLETED' },
      orderBy: { createdAt: 'asc' },
    });
    return buildVectorMap(
      tracks
        .map((track) => ({
          deezerId: track.deezerId,
          title: track.title,
          artistName: track.artistName,
          albumTitle: track.albumTitle,
          albumCoverMedium: track.albumCoverMedium,
          albumCover: track.albumCover,
          publicUrl: track.s3Key ? this.s3.publicUrl(track.s3Key) : null,
          processedAt: track.vectorAnalyzedAt,
          processingTimeMs: track.vectorAnalysisProcessingTimeMs,
          embedding:
            Array.isArray(track.vectorEmbedding) &&
            track.vectorEmbedding.every((value) => typeof value === 'number')
              ? (track.vectorEmbedding as number[])
              : [],
        }))
        .filter((track) => track.embedding.length > 0),
    );
  }

  private parsePagination(index?: string, limit?: string, defaultLimit = HOME_TRACK_LIMIT) {
    const parsedIndex = Number(index);
    const parsedLimit = Number(limit);
    return {
      index: Number.isInteger(parsedIndex) && parsedIndex >= 0 ? parsedIndex : 0,
      limit:
        Number.isInteger(parsedLimit) && parsedLimit > 0
          ? Math.min(parsedLimit, 50)
          : defaultLimit,
    };
  }

  private async fetchArtistCollection(url: string): Promise<Array<Record<string, unknown>>> {
    try {
      const response = await fetch(url);
      if (!response.ok) return [];
      const payload = (await response.json()) as DeezerCollection;
      return payload.data ?? [];
    } catch {
      return [];
    }
  }

  private async fetchDeezerJson(
    url: string,
    notFoundMessage?: string,
  ): Promise<Record<string, any>> {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new BadGatewayException('Deezer request failed');
      }
      const payload = (await response.json()) as Record<string, any>;
      if (payload.error) {
        if (notFoundMessage) throw new NotFoundException(notFoundMessage);
        throw new BadGatewayException('Deezer request failed');
      }
      return payload;
    } catch (error) {
      if (error instanceof BadGatewayException || error instanceof NotFoundException) throw error;
      throw new BadGatewayException('Could not reach Deezer');
    }
  }

  private async requireTrack(userId: string, deezerId: string) {
    const track = await this.prisma.track.findFirst({
      where: { deezerId, users: { some: { userId } } },
    });
    if (!track) throw new NotFoundException('Track not found');
    return track;
  }

  private async requireSharedTrack(deezerId: string) {
    const track = await this.prisma.track.findUnique({ where: { deezerId } });
    if (!track) throw new NotFoundException('Track not found');
    return track;
  }

  private requireDeezerId(item: Record<string, unknown>): string {
    const deezerId = item.deezerId;
    if ((typeof deezerId === 'number' || typeof deezerId === 'string') && /^\d+$/.test(String(deezerId))) return String(deezerId);
    const id = item.id;
    if (typeof id === 'number') return String(id);
    if (typeof id === 'string' && /^\d+$/.test(id)) return id;
    const nested = this.findDeezerPayload(item);
    const nestedId = nested?.id;
    if (typeof nestedId === 'number') return String(nestedId);
    if (typeof nestedId === 'string' && /^\d+$/.test(nestedId)) return nestedId;
    if (typeof id !== 'number' && typeof id !== 'string') throw new BadRequestException('Deezer id is required');
    return String(id);
  }

  private findDeezerPayload(item: Record<string, unknown>): Record<string, unknown> | null {
    const directId = item.id;
    if (typeof directId === 'number' || (typeof directId === 'string' && /^\d+$/.test(directId))) return item;
    for (const value of Object.values(item)) {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        const found = this.findDeezerPayload(value as Record<string, unknown>);
        if (found) return found;
      }
    }
    return null;
  }

  private requireString(item: Record<string, unknown>, key: string): string {
    const value = item[key];
    if (typeof value !== 'string') throw new BadRequestException(`${key} is required`);
    return value;
  }

  private optionalString(item: Record<string, unknown>, key: string): string | null {
    const value = item[key];
    return typeof value === 'string' ? value : null;
  }

  private optionalNumber(item: Record<string, unknown>, key: string): number | null {
    const value = item[key];
    return typeof value === 'number' ? value : null;
  }

  private optionalDeezerId(item: Record<string, unknown>): string | null {
    const value = item.id;
    if (typeof value === 'number') return String(value);
    return typeof value === 'string' ? value : null;
  }

  private optionalBoolean(item: Record<string, unknown>, key: string): boolean {
    return item[key] === true;
  }

  private objectValue(item: Record<string, unknown>, key: string): Record<string, unknown> | null {
    const value = item[key];
    return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  }
}
