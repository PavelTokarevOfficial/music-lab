import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_FEATURE_FLAGS, FeatureFlagsService } from './feature-flags.service.js';

type Row = {
  key: string;
  name: string;
  description: string;
  type: 'STRING' | 'NUMBER' | 'BOOLEAN';
  value: string;
};

function createService(initial: Row[] = []) {
  const rows = new Map<string, Row>();
  for (const row of initial) rows.set(row.key, { ...row });

  const prisma = {
    featureFlag: {
      count: vi.fn(() => Promise.resolve(rows.size)),
      upsert: vi.fn(
        ({
          where,
          create,
        }: {
          where: { key: string };
          create: Omit<Row, 'type'> & { type: Row['type'] };
        }) => {
          if (!rows.has(where.key)) rows.set(where.key, { ...create });
          return Promise.resolve(rows.get(where.key));
        },
      ),
      findUnique: vi.fn(({ where }: { where: { key: string } }) =>
        Promise.resolve(rows.get(where.key) ?? null),
      ),
      findMany: vi.fn(() =>
        Promise.resolve(
          [...rows.values()].sort((a, b) => a.key.localeCompare(b.key)),
        ),
      ),
      create: vi.fn(({ data }: { data: Row }) => {
        if (rows.has(data.key)) {
          return Promise.reject({ code: 'P2002' });
        }
        const created = { ...data };
        rows.set(created.key, created);
        return Promise.resolve(created);
      }),
      update: vi.fn(
        ({ where, data }: { where: { key: string }; data: Partial<Row> }) => {
          const current = rows.get(where.key);
          if (!current) return Promise.resolve(null);
          if (data.key && data.key !== where.key && rows.has(data.key)) {
            return Promise.reject({ code: 'P2002' });
          }
          rows.delete(where.key);
          const updated = { ...current, ...data } as Row;
          rows.set(updated.key, updated);
          return Promise.resolve(updated);
        },
      ),
      delete: vi.fn(({ where }: { where: { key: string } }) => {
        const current = rows.get(where.key);
        rows.delete(where.key);
        return Promise.resolve(current);
      }),
    },
  };
  return { service: new FeatureFlagsService(prisma as never), prisma, rows };
}

describe('FeatureFlagsService', () => {
  it('seeds default flags only when the table is empty', async () => {
    const { service, rows, prisma } = createService();
    await service.ensureDefaults();
    expect(rows.size).toBe(DEFAULT_FEATURE_FLAGS.length);
    expect(rows.get('auto_start_genre_analysis')).toMatchObject({
      type: 'BOOLEAN',
      value: 'true',
    });

    rows.delete('auto_start_genre_analysis');
    prisma.featureFlag.count.mockResolvedValueOnce(1);
    await service.ensureDefaults();
    expect(rows.has('auto_start_genre_analysis')).toBe(false);
  });

  it('lists flags with lowercase types', async () => {
    const { service } = createService();
    await service.ensureDefaults();
    const flags = await service.list();
    expect(flags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'auto_start_genre_analysis',
          type: 'boolean',
          value: 'true',
        }),
      ]),
    );
  });

  it('creates, updates including key, and removes flags', async () => {
    const { service } = createService();
    const created = await service.create({
      key: 'max_retries',
      name: 'Максимум попыток',
      description: 'Сколько раз повторять',
      type: 'number',
      value: '3',
    });
    expect(created).toMatchObject({
      key: 'max_retries',
      type: 'number',
      value: '3',
    });

    const updated = await service.update('max_retries', {
      key: 'retry_limit',
      name: 'Лимит повторов',
      type: 'boolean',
      value: 'true',
    });
    expect(updated).toMatchObject({
      key: 'retry_limit',
      name: 'Лимит повторов',
      type: 'boolean',
      value: 'true',
    });
    await expect(service.list()).resolves.toEqual([
      expect.objectContaining({ key: 'retry_limit' }),
    ]);

    await expect(service.remove('retry_limit')).resolves.toEqual({ success: true });
    await expect(service.list()).resolves.toEqual([]);
  });

  it('validates input and reports conflicts and missing flags', async () => {
    const { service } = createService();
    await service.create({
      key: 'existing',
      name: 'Existing',
      description: '',
      type: 'string',
      value: 'value',
    });

    await expect(
      service.create({ key: 'existing', name: 'Duplicate' }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.create({ key: 'bad', name: 'Bad', type: 'number', value: 'abc' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create({ key: 'bad key', name: 'Bad' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create({ key: 'missing_name', name: '  ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.update('missing', { name: 'X' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.remove('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('evaluates boolean flag values', async () => {
    const { service } = createService();
    await service.ensureDefaults();
    const updated = await service.update('auto_start_genre_analysis', {
      value: 'false',
    });
    expect(updated.value).toBe('false');
    await expect(service.isEnabled('auto_start_genre_analysis')).resolves.toBe(false);
    await expect(service.isEnabled('auto_start_text_analysis')).resolves.toBe(true);
  });
});
