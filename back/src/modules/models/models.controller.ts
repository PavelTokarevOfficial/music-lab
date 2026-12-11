import { Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ModelManagerService } from './model-manager.service.js';

@Controller('models')
export class ModelsController {
  constructor(private readonly manager: ModelManagerService) {}

  @Get()
  list() {
    return this.manager.list();
  }

  @Post(':catalogId/download')
  download(@Param('catalogId') catalogId: string) {
    return this.manager.download(catalogId);
  }

  @Post(':catalogId/download/cancel')
  cancel(@Param('catalogId') catalogId: string) {
    return this.manager.cancel(catalogId);
  }

  @Delete(':catalogId')
  remove(@Param('catalogId') catalogId: string) {
    return this.manager.remove(catalogId);
  }
}
