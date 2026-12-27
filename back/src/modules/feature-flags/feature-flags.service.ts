import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import type { FeatureFlag as FeatureFlagRow } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

export const FEATURE_FLAG_TYPES = ['string', 'number', 'boolean'] as const;
export type FeatureFlagType = (typeof FEATURE_FLAG_TYPES)[number];

export const DEFAULT_FEATURE_FLAGS = [
  {
    key: 'auto_start_genre_analysis',
    name: 'Автоанализ жанра',
    description:
      'Автоматически запускать анализ жанра после скачивания трека. Если выключено, анализ можно запустить вручную у конкретного трека.',
    type: 'boolean' as const,
    value: 'true',
  },
  {
    key: 'auto_start_text_analysis',
    name: 'Автоанализ текста',
    description:
      'Автоматически запускать анализ текста после скачивания трека. Если выключено, анализ можно запустить вручную у конкретного трека.',
    type: 'boolean' as const,
    value: 'true',
  },
  {
    key: 'auto_start_vector_analysis',
    name: 'Автоанализ векторного представления',
    description:
      'Автоматически запускать анализ векторного представления после завершения анализа жанра. Если выключено, анализ можно запустить вручную у конкретного трека.',
    type: 'boolean' as const,
    value: 'true',
  },
] as const;

export type FeatureFlagKey = (typeof DEFAULT_FEATURE_FLAGS)[number]['key'];

export interface FeatureFlagRecord {
  key: string;
  name: string;
  description: string;
  type: FeatureFlagType;
  value: string;
}

export interface FeatureFlagCreateInput {
  key?: unknown;
  name?: unknown;
  description?: unknown;
  type?: unknown;
  value?: unknown;
}

export interface FeatureFlagUpdateInput {
  key?: unknown;
  name?: unknown;
  description?: unknown;
  type?: unknown;
  value?: unknown;
}

const PRISMA_TYPES: Record<FeatureFlagType, FeatureFlagRow['type']> = {
  string: 'STRING',
  number: 'NUMBER',
  boolean: 'BOOLEAN',
};

function parseKey(raw: unknown): string {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new BadRequestException('Укажите ключ поля');
  }
  const key = raw.trim();
  if (/\s/.test(key)) {
    throw new BadRequestException('Ключ поля не должен содержать пробелы');
  }
  return key;
}

function parseName(raw: unknown): string {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new BadRequestException('Укажите название поля');
  }
  return raw.trim();
}

function parseDescription(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new BadRequestException('Описание должно быть строкой');
  }
  return raw.trim();
}

function parseType(raw: unknown): FeatureFlagType {
  if (typeof raw !== 'string') {
    throw new BadRequestException('Недопустимый тип поля');
  }
  const normalized = raw.trim().toLowerCase();
  if (!FEATURE_FLAG_TYPES.includes(normalized as FeatureFlagType)) {
    throw new BadRequestException('Недопустимый тип поля');
  }
  return normalized as FeatureFlagType;
}

function defaultValueForType(type: FeatureFlagType): string {
  if (type === 'boolean') return 'false';
  if (type === 'number') return '0';
  return '';
}

function normalizeValue(type: FeatureFlagType, raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new BadRequestException('Значение должно быть строкой');
  }
  if (type === 'boolean') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return 'true';
    if (normalized === 'false' || normalized === '0' || normalized === '') {
      return 'false';
    }
    throw new BadRequestException('Значение чекбокса должно быть true или false');
  }
  if (type === 'number') {
    const normalized = raw.trim();
    if (normalized === '' || !Number.isFinite(Number(normalized))) {
      throw new BadRequestException('Значение должно быть числом');
    }
    return normalized;
  }
  return raw;
}

function fromPrismaType(value: FeatureFlagRow['type']): FeatureFlagType {
  const normalized = value.toLowerCase();
  return FEATURE_FLAG_TYPES.includes(normalized as FeatureFlagType)
    ? (normalized as FeatureFlagType)
    : 'string';
}

function toRecord(flag: FeatureFlagRow): FeatureFlagRecord {
  return {
    key: flag.key,
    name: flag.name,
    description: flag.description,
    type: fromPrismaType(flag.type),
    value: flag.value,
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

@Injectable()
export class FeatureFlagsService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaults();
  }

  async ensureDefaults(): Promise<void> {
    const count = await this.prisma.featureFlag.count();
    if (count > 0) return;
    for (const flag of DEFAULT_FEATURE_FLAGS) {
      await this.prisma.featureFlag.upsert({
        where: { key: flag.key },
        create: {
          ...flag,
          type: PRISMA_TYPES[flag.type],
        },
        update: {},
      });
    }
  }

  async list(): Promise<FeatureFlagRecord[]> {
    const flags = await this.prisma.featureFlag.findMany({
      orderBy: { key: 'asc' },
    });
    return flags.map(toRecord);
  }

  async isEnabled(key: FeatureFlagKey, fallback = false): Promise<boolean> {
    const flag = await this.prisma.featureFlag.findUnique({ where: { key } });
    if (!flag) return fallback;
    const normalized = flag.value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }

  async create(input: FeatureFlagCreateInput): Promise<FeatureFlagRecord> {
    const key = parseKey(input.key);
    const name = parseName(input.name);
    const description = parseDescription(input.description ?? '');
    const type = input.type === undefined ? 'string' : parseType(input.type);
    const value = normalizeValue(
      type,
      input.value === undefined ? defaultValueForType(type) : input.value,
    );

    const existing = await this.prisma.featureFlag.findUnique({ where: { key } });
    if (existing) {
      throw new ConflictException(`Поле с ключом "${key}" уже существует`);
    }

    try {
      const flag = await this.prisma.featureFlag.create({
        data: {
          key,
          name,
          description,
          type: PRISMA_TYPES[type],
          value,
        },
      });
      return toRecord(flag);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(`Поле с ключом "${key}" уже существует`);
      }
      throw error;
    }
  }

  async update(
    currentKey: string,
    input: FeatureFlagUpdateInput,
  ): Promise<FeatureFlagRecord> {
    const existing = await this.prisma.featureFlag.findUnique({
      where: { key: currentKey },
    });
    if (!existing) throw new NotFoundException('Поле не найдено');

    const current = toRecord(existing);
    const key = input.key === undefined ? current.key : parseKey(input.key);
    const name = input.name === undefined ? current.name : parseName(input.name);
    const description =
      input.description === undefined
        ? current.description
        : parseDescription(input.description);
    const type = input.type === undefined ? current.type : parseType(input.type);
    const rawValue = input.value === undefined ? current.value : input.value;
    const value = normalizeValue(type, rawValue);

    if (key !== currentKey) {
      const conflicting = await this.prisma.featureFlag.findUnique({
        where: { key },
      });
      if (conflicting) {
        throw new ConflictException(`Поле с ключом "${key}" уже существует`);
      }
    }

    try {
      const flag = await this.prisma.featureFlag.update({
        where: { key: currentKey },
        data: {
          key,
          name,
          description,
          type: PRISMA_TYPES[type],
          value,
        },
      });
      return toRecord(flag);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(`Поле с ключом "${key}" уже существует`);
      }
      throw error;
    }
  }

  async remove(key: string): Promise<{ success: true }> {
    const existing = await this.prisma.featureFlag.findUnique({ where: { key } });
    if (!existing) throw new NotFoundException('Поле не найдено');
    await this.prisma.featureFlag.delete({ where: { key } });
    return { success: true };
  }
}
