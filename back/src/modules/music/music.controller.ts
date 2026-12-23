import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { MusicService } from './music.service.js';

@Controller('music')
export class MusicController {
  constructor(private readonly musicService: MusicService) {}

  @Get('search')
  search(@Query('q') query?: string) {
    if (!query?.trim()) throw new BadRequestException('Query parameter "q" is required');
    return this.musicService.search(query.trim());
  }

  @Get('home')
  home() {
    return this.musicService.getHome();
  }

  @Get('home/:section')
  homeSection(
    @Param('section') section: string,
    @Query('index') index?: string,
    @Query('limit') limit?: string,
  ) {
    return this.musicService.getHomeSection(section, index, limit);
  }

  @Get('deezer/albums/:deezerId')
  deezerAlbum(@Param('deezerId') deezerId: string) {
    return this.musicService.getDeezerAlbum(deezerId);
  }

  @Get('deezer/playlists/:deezerId')
  deezerPlaylist(@Param('deezerId') deezerId: string) {
    return this.musicService.getDeezerPlaylist(deezerId);
  }

  @Get('deezer/genres/:deezerId')
  deezerGenre(@Param('deezerId') deezerId: string) {
    return this.musicService.getDeezerGenre(deezerId);
  }

  @Get('favorites')
  favorites() {
    return this.musicService.getFavorites();
  }

  @Get('library/tracks')
  libraryTracks(@Query('index') index?: string, @Query('limit') limit?: string) {
    return this.musicService.getLibraryTracks(index, limit);
  }

  @Get('library/artists')
  libraryArtists(@Query('index') index?: string, @Query('limit') limit?: string) {
    return this.musicService.getLibraryArtists(index, limit);
  }

  @Get('library/albums')
  libraryAlbums(@Query('index') index?: string, @Query('limit') limit?: string) {
    return this.musicService.getLibraryAlbums(index, limit);
  }

  @Get('library/albums/:albumId')
  libraryAlbum(@Param('albumId') albumId: string) {
    return this.musicService.getLibraryAlbum(albumId);
  }

  @Get('library/playlists')
  libraryPlaylists(@Query('index') index?: string, @Query('limit') limit?: string) {
    return this.musicService.getLibraryPlaylists(index, limit);
  }

  @Get('library/playlists/:deezerId')
  libraryPlaylist(@Param('deezerId') deezerId: string) {
    return this.musicService.getLibraryPlaylist(deezerId);
  }

  @Get('artists/:deezerId')
  artist(@Param('deezerId') deezerId: string) {
    return this.musicService.getArtist(deezerId);
  }

  @Post('favorites/artists')
  addArtist(@Body() artist: Record<string, unknown>) {
    return this.musicService.addArtist(artist);
  }

  @Delete('favorites/artists/:deezerId')
  removeArtist(@Param('deezerId') deezerId: string) {
    return this.musicService.removeArtist(deezerId);
  }

  @Post('favorites/playlists')
  addPlaylist(@Body() playlist: Record<string, unknown>) {
    return this.musicService.addPlaylist(playlist);
  }

  @Delete('favorites/playlists/:deezerId')
  removePlaylist(@Param('deezerId') deezerId: string) {
    return this.musicService.removePlaylist(deezerId);
  }

  @Post('favorites/tracks')
  addTrack(@Body() track: Record<string, unknown>) {
    return this.musicService.addTrack(track);
  }

  @Post('favorites/tracks/:deezerId/retry')
  retryTrack(@Param('deezerId') deezerId: string) {
    return this.musicService.retryTrack(deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/genre/stop')
  stopTrackGenreAnalysis(@Param('deezerId') deezerId: string) {
    return this.musicService.stopTrackGenre(deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/genre/start')
  startTrackGenreAnalysis(@Param('deezerId') deezerId: string) {
    return this.musicService.startTrackGenre(deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/genre/reset')
  resetTrackGenreAnalysis(@Param('deezerId') deezerId: string) {
    return this.musicService.resetTrackGenre(deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/text/stop')
  stopTrackTextAnalysis(@Param('deezerId') deezerId: string) {
    return this.musicService.stopTrackText(deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/text/start')
  startTrackTextAnalysis(@Param('deezerId') deezerId: string) {
    return this.musicService.startTrackText(deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/text/reset')
  resetTrackTextAnalysis(@Param('deezerId') deezerId: string) {
    return this.musicService.resetTrackText(deezerId);
  }

  @Delete('favorites/tracks/:deezerId')
  removeTrack(@Param('deezerId') deezerId: string) {
    return this.musicService.removeTrack(deezerId);
  }
}
