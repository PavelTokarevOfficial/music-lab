<script setup lang="ts">
import { computed } from 'vue'
import type { FavoriteTrackProgress } from '@/shared/api'
import {
    formatProcessingTime,
    formatTrackArtists,
    formatTrackDate,
    formatTrackDateTime,
    formatTrackDuration,
    formatTrackRank,
} from '@/entities/track'

const props = defineProps<{
    track: FavoriteTrackProgress
}>()

function formatAnalysis(
    completedAt?: string | null,
    durationMs?: number | null,
): string[] {
    return [formatTrackDateTime(completedAt), formatProcessingTime(durationMs)].filter(Boolean)
}

const rows = computed(() => {
    const track = props.track
    return [
        { label: 'Длительность', value: [formatTrackDuration(track.duration)] },
        { label: 'Артист', value: [formatTrackArtists(track) || ''] },
        { label: 'Альбом', value: [track.albumTitle || ''] },
        { label: 'Рейтинг Deezer', value: [formatTrackRank(track.rank)] },
        { label: 'Добавлен', value: [formatTrackDate(track.createdAt)] },
        { label: 'Скачан', value: [formatTrackDateTime(track.downloadedAt)] },
        {
            label: 'Анализ жанра',
            value: formatAnalysis(track.analyzedAt, track.processingTimeMs),
        },
        {
            label: 'Анализ текста',
            value: formatAnalysis(
                track.textAnalyzedAt,
                track.textAnalysisProcessingTimeMs,
            ),
        },
        {
            label: 'Векторный анализ',
            value: formatAnalysis(
                track.vectorAnalyzedAt,
                track.vectorAnalysisProcessingTimeMs,
            ),
        },
        { label: 'Deezer ID', value: [track.deezerId] },
    ].filter((row) => row.value.some((line) => line.length > 0))
})
</script>

<template>
    <aside
        class="rounded-3xl border border-white/10 bg-zinc-950/45 p-5 backdrop-blur-xl sm:p-6"
    >
        <h2 class="text-base font-semibold uppercase tracking-wide text-zinc-100">
            Информация
        </h2>
        <dl class="mt-3 divide-y divide-white/5">
            <div
                v-for="row in rows"
                :key="row.label"
                class="flex items-start justify-between gap-4 py-3 text-sm"
            >
                <dt class="shrink-0 font-medium text-zinc-400">{{ row.label }}</dt>
                <dd class="min-w-0 break-words text-right font-normal text-zinc-400">
                    <template
                        v-for="(line, lineIndex) in row.value"
                        :key="lineIndex"
                    >
                        <br v-if="lineIndex > 0" />{{ line }}
                    </template>
                </dd>
            </div>
        </dl>
    </aside>
</template>
