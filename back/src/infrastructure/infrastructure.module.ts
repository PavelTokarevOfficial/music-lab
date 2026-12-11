import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { S3Module } from './s3/s3.module.js';

@Module({
  imports: [PrismaModule, S3Module],
  exports: [PrismaModule, S3Module],
})
export class InfrastructureModule {}
