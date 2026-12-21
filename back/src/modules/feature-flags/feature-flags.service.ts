import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

export const DEFAULT_FEATURE_FLAGS = [
  {
    key: 'auto_start_genre_analysis',
    name: 'Автоанализ жанра',
    description:
      'Автоматически запускать анализ жанра после скачивания трека. Если выключено, анализ можно запустить вручную у конкретного трека.',
    value: 'true',
  },
  {
    key: 'auto_start_text_analysis',
    name: 'Автоанализ текста',
    description:
      'Автоматически запускать анализ текста после скачивания трека. Если выключено, анализ можно запустить вручную у конкретного трека.',
    value: 'true',
  },
] as const;

export type FeatureFlagKey = (typeof DEFAULT_FEATURE_FLAGS)[number]['key'];

export interface FeatureFlagRecord {
  key: string;
  name: string;
  description: string;
  value: string;
}

@Injectable()
export class FeatureFlagsService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaults();
  }

  async ensureDefaults(): Promise<void> {
    for (const flag of DEFAULT_FEATURE_FLAGS) {
      await this.prisma.featureFlag.upsert({
        where: { key: flag.key },
        create: flag,
        update: {},
      });
    }
  }

  async list(): Promise<FeatureFlagRecord[]> {
    await this.ensureDefaults();
    const flags = await this.prisma.featureFlag.findMany({
      orderBy: { key: 'asc' },
    });
    return flags.map(({ key, name, description, value }) => ({
      key,
      name,
      description,
      value,
    }));
  }

  async isEnabled(key: FeatureFlagKey, fallback = false): Promise<boolean> {
    const flag = await this.prisma.featureFlag.findUnique({ where: { key } });
    if (!flag) return fallback;
    return flag.value === 'true' || flag.value === '1';
  }

  async update(key: string, value: string): Promise<FeatureFlagRecord> {
    await this.ensureDefaults();
    const existing = await this.prisma.featureFlag.findUnique({ where: { key } });
    if (!existing) throw new NotFoundException('Feature flag not found');
    const flag = await this.prisma.featureFlag.update({
      where: { key },
      data: { value },
    });
    return {
      key: flag.key,
      name: flag.name,
      description: flag.description,
      value: flag.value,
    };
  }
}
