import { Module } from '@nestjs/common';
import { ModelsController } from './models.controller.js';
import { ModelManagerService } from './model-manager.service.js';

@Module({
  controllers: [ModelsController],
  providers: [ModelManagerService],
  exports: [ModelManagerService],
})
export class ModelsModule {}
