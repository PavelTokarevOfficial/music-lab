import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Roles } from '../auth/decorators.js';
import {
  FeatureFlagsService,
  type FeatureFlagCreateInput,
  type FeatureFlagUpdateInput,
} from './feature-flags.service.js';

@Roles('ADMIN')
@Controller('feature-flags')
export class FeatureFlagsController {
  constructor(private readonly flags: FeatureFlagsService) {}

  @Get()
  list() {
    return this.flags.list();
  }

  @Post()
  create(@Body() body: FeatureFlagCreateInput) {
    return this.flags.create(body ?? {});
  }

  @Patch(':key')
  update(@Param('key') key: string, @Body() body: FeatureFlagUpdateInput) {
    return this.flags.update(key, body ?? {});
  }

  @Delete(':key')
  remove(@Param('key') key: string) {
    return this.flags.remove(key);
  }
}
