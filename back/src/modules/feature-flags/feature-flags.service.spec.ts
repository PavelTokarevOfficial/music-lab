import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_FEATURE_FLAGS, FeatureFlagsService } from './feature-flags.service.js';

function createService() {
  const rows = new Map<string, { key: string; name: string; description: string; value: string }>();
  const prisma = {
    featureFlag: {
      upsert: vi.fn(
        ({
          where,
          create,
        }: {
          where: { key: string };
          create: { key: string; name: string; description: string; value: string };
        }) => {
          if (!rows.has(where.key)) rows.set(where.key, { ...create });
          return Promise.resolve(rows.get(where.key));
        },
      ),
      findUnique: vi.fn(({ where }: { where: { key: string } }) =>
        Promise.resolve(rows.get(where.key) ?? null),
      ),
      findMany: vi.fn(() =>
        Promise.resolve([...rows.values()].sort((a, b) => a.key.localeCompare(b.key))),
      ),
      update: vi.fn(({ where, data }: { where: { key: string }; data: { value: string } }) => {
        const row = rows.get(where.key);
        if (!row) return Promise.resolve(null);
        const updated = { ...row, ...data };
        rows.set(where.key, updated);
        return Promise.resolve(updated);
      }),
    },
  };
  return { service: new FeatureFlagsService(prisma as never), prisma, rows };
}

describe('FeatureFlagsService', () => {
  it('seeds default flags', async () => {
    const { service, rows } = createService();
    await service.ensureDefaults();
    expect(rows.size).toBe(DEFAULT_FEATURE_FLAGS.length);
    expect(rows.get('auto_start_genre_analysis')?.value).toBe('true');
    expect(rows.get('auto_start_text_analysis')?.value).toBe('true');
  });

  it('updates flag values and evaluates boolean strings', async () => {
    const { service } = createService();
    await service.ensureDefaults();
    const updated = await service.update('auto_start_genre_analysis', 'false');
    expect(updated.value).toBe('false');
    await expect(service.isEnabled('auto_start_genre_analysis')).resolves.toBe(false);
    await expect(service.isEnabled('auto_start_text_analysis')).resolves.toBe(true);
  });
});
