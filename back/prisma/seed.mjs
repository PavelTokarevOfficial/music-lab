import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEFAULT_FEATURE_FLAGS = [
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
];

for (const flag of DEFAULT_FEATURE_FLAGS) {
  await prisma.featureFlag.upsert({
    where: { key: flag.key },
    create: flag,
    update: {},
  });
}

console.log('Feature flag defaults are ready.');
await prisma.$disconnect();
