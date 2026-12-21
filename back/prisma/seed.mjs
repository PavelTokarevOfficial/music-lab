import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEFAULT_FEATURE_FLAGS = [
  {
    key: 'auto_start_genre_analysis',
    name: 'Автоанализ жанра',
    description:
      'Автоматически запускать анализ жанра после скачивания трека. Если выключено, анализ можно запустить вручную у конкретного трека.',
    type: 'BOOLEAN',
    value: 'true',
  },
  {
    key: 'auto_start_text_analysis',
    name: 'Автоанализ текста',
    description:
      'Автоматически запускать анализ текста после скачивания трека. Если выключено, анализ можно запустить вручную у конкретного трека.',
    type: 'BOOLEAN',
    value: 'true',
  },
];

const count = await prisma.featureFlag.count();
if (count === 0) {
  await prisma.featureFlag.createMany({ data: DEFAULT_FEATURE_FLAGS });
  console.log('Feature flag defaults are ready.');
} else {
  console.log('Feature flags already exist; skipping default seed.');
}

await prisma.$disconnect();
