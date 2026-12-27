import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators.js';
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
  favorites(@CurrentUser('id') userId: string) {
    return this.musicService.getFavorites(userId);
  }

  @Get('library/tracks')
  libraryTracks(
    @CurrentUser('id') userId: string,
    @Query('index') index?: string,
    @Query('limit') limit?: string,
  ) {
    return this.musicService.getLibraryTracks(userId, index, limit);
  }

  @Roles('ADMIN')
  @Get('admin/tracks')
  adminTracks(
    @Query('index') index?: string,
    @Query('limit') limit?: string,
    @Query('q') query?: string,
  ) {
    return this.musicService.getAdminTracks(index, limit, query);
  }

  @Roles('ADMIN')
  @Get('admin/tracks/:deezerId')
  adminTrack(@Param('deezerId') deezerId: string) {
    return this.musicService.getSharedTrack(deezerId);
  }

  @Roles('ADMIN')
  @Post('admin/tracks/retry-failed-downloads')
  adminRetryFailedDownloads() {
    return this.musicService.retryFailedDownloadTracks();
  }

  @Roles('ADMIN')
  @Post('admin/tracks/:deezerId/retry')
  adminRetryTrack(@Param('deezerId') deezerId: string) {
    return this.musicService.retrySharedTrack(deezerId);
  }

  @Roles('ADMIN')
  @Post('admin/tracks/:deezerId/analysis/:kind/:action')
  adminTrackAnalysis(
    @Param('deezerId') deezerId: string,
    @Param('kind') kind: string,
    @Param('action') action: string,
  ) {
    return this.musicService.setSharedTrackAnalysis(deezerId, kind, action);
  }

  @Get('library/artists')
  libraryArtists(@Query('index') index?: string, @Query('limit') limit?: string) {
    return this.musicService.getLibraryArtists(index, limit);
  }

  @Get('library/albums')
  libraryAlbums(
    @CurrentUser('id') userId: string,
    @Query('index') index?: string,
    @Query('limit') limit?: string,
  ) {
    return this.musicService.getLibraryAlbums(userId, index, limit);
  }

  @Get('library/albums/:albumId')
  libraryAlbum(
    @CurrentUser('id') userId: string,
    @Param('albumId') albumId: string,
  ) {
    return this.musicService.getLibraryAlbum(userId, albumId);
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
  artist(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.getArtist(userId, deezerId);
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
  addTrack(
    @CurrentUser('id') userId: string,
    @Body() track: Record<string, unknown>,
  ) {
    return this.musicService.addTrack(userId, track);
  }

  @Post('favorites/tracks/:deezerId/retry')
  retryTrack(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.retryTrack(userId, deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/genre/stop')
  stopTrackGenreAnalysis(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.stopTrackGenre(userId, deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/genre/start')
  startTrackGenreAnalysis(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.startTrackGenre(userId, deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/genre/reset')
  resetTrackGenreAnalysis(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.resetTrackGenre(userId, deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/text/stop')
  stopTrackTextAnalysis(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.stopTrackText(userId, deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/text/start')
  startTrackTextAnalysis(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.startTrackText(userId, deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/text/reset')
  resetTrackTextAnalysis(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.resetTrackText(userId, deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/vector/stop')
  stopTrackVectorAnalysis(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.stopTrackVector(userId, deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/vector/start')
  startTrackVectorAnalysis(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.startTrackVector(userId, deezerId);
  }

  @Post('favorites/tracks/:deezerId/analysis/vector/reset')
  resetTrackVectorAnalysis(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.resetTrackVector(userId, deezerId);
  }

  @Delete('favorites/tracks/:deezerId')
  removeTrack(
    @CurrentUser('id') userId: string,
    @Param('deezerId') deezerId: string,
  ) {
    return this.musicService.removeTrack(userId, deezerId);
  }

  @Get('vector-map')
  vectorMap() {
    return this.musicService.getVectorMap();
  }

  @Roles('ADMIN')
  @Delete('tracks/:deezerId')
  removeTrackCompletely(@Param('deezerId') deezerId: string) {
    return this.musicService.removeTrackCompletely(deezerId);
  }
}
