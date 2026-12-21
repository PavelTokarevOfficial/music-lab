import { BadRequestException, Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { FeatureFlagsService } from './feature-flags.service.js';

@Controller('feature-flags')
export class FeatureFlagsController {
  constructor(private readonly flags: FeatureFlagsService) {}

  @Get()
  list() {
    return this.flags.list();
  }

  @Patch(':key')
  update(@Param('key') key: string, @Body() body: { value?: unknown }) {
    if (typeof body?.value !== 'string') {
      throw new BadRequestException('value must be a string');
    }
    return this.flags.update(key, body.value);
  }
}
