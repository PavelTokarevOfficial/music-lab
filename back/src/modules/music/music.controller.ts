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

  @Get('favorites')
  favorites() {
    return this.musicService.getFavorites();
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
