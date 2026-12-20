import { Body, Controller, Get, Post } from '@nestjs/common';
import { DownloadsService } from './downloads.service.js';

@Controller('downloads')
export class DownloadsController {
  constructor(private readonly downloadsService: DownloadsService) {}

  @Get()
  list() {
    return this.downloadsService.list();
  }

  @Post('search')
  search(@Body() body: { title?: string; artist?: string }) {
    return this.downloadsService.search(body?.title ?? '', body?.artist ?? '');
  }

  @Post()
  download(@Body() body: { title?: string; artist?: string }) {
    return this.downloadsService.download(body?.title ?? '', body?.artist ?? '');
  }
}
