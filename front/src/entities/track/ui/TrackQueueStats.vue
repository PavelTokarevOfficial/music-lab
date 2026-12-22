<script setup lang="ts">
import type { TrackQueueStatsData } from '../model/track-stats'

defineProps<{
    stats: TrackQueueStatsData
}>()
</script>

<template>
    <div
        class="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-full bg-zinc-800 px-5 py-2.5 text-sm text-zinc-300"
    >
        <span>Всего: {{ stats.total }}</span>
        <span>Обработано: {{ stats.completed }}</span>
        <span>Осталось: {{ stats.remaining }}</span>
        <span v-if="stats.queued">В очереди: {{ stats.queued }}</span>
        <span v-if="stats.downloading">Скачивается: {{ stats.downloading }}</span>
        <span v-if="stats.downloaded">Ждёт анализ: {{ stats.downloaded }}</span>
        <span v-if="stats.analyzing">Анализируется: {{ stats.analyzing }}</span>
        <span
            v-if="stats.failed"
            class="text-red-300"
            >С ошибкой: {{ stats.failed }}</span
        >
        <span v-if="stats.stopped">Остановлено: {{ stats.stopped }}</span>
    </div>
</template>
