<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChartScatter, LoaderCircle, Pause, Play, RefreshCw, RotateCcw } from '@lucide/vue'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'
import { usePlayerStore } from '@/widgets/player'
import { useVectorMap } from '../model/use-vector-map'
import VectorMapChart from './VectorMapChart.vue'

const player = usePlayerStore()
const {
    points,
    summary,
    selectedPoint,
    selectedId,
    currentTrackId,
    isPlaying,
    loading,
    error,
    playbackError,
    xLabel,
    yLabel,
    load,
    playPoint,
    selectNeighbor,
} = useVectorMap()

const chartRef = ref<InstanceType<typeof VectorMapChart> | null>(null)

const totalVariance = computed(() =>
    (summary.value.explainedVarianceRatio ?? [0, 0])
        .map((value) => `${(value * 100).toFixed(1)}%`)
        .join(' / ')
)

const selectedIsCurrent = computed(
    () => Boolean(selectedPoint.value) && selectedPoint.value?.deezerId === currentTrackId.value
)

function onPointSelect(point: Parameters<typeof playPoint>[0]) {
    playPoint(point)
}

function onNeighborSelect(deezerId: string) {
    selectNeighbor(deezerId)
}
</script>

<template>
    <section class="mt-10 rounded-2xl border border-zinc-700/70 bg-zinc-800 p-5 sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-4">
            <div>
                <h2 class="flex items-center gap-2 text-lg font-semibold text-zinc-100">
                    <ChartScatter :size="20" />
                    Векторное представление треков
                </h2>
                <p class="mt-2 max-w-2xl text-sm text-zinc-400">
                    Проекция усреднённых аудио-эмбеддингов Discogs-EffNet на плоскость (PCA). Каждая
                    точка — трек; клик по точке запускает его в плеере. Колесо мыши масштабирует
                    карту, перетаскивание сдвигает её.
                </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <Button
                    variant="outline"
                    size="sm"
                    class="border-zinc-600 bg-zinc-900/50 text-zinc-200 hover:bg-zinc-700 hover:text-zinc-100"
                    :disabled="!points.length"
                    @click="chartRef?.resetZoom()"
                >
                    <RotateCcw :size="15" />
                    Сбросить масштаб
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    class="border-zinc-600 bg-zinc-900/50 text-zinc-200 hover:bg-zinc-700 hover:text-zinc-100"
                    :disabled="loading"
                    @click="load"
                >
                    <LoaderCircle
                        v-if="loading"
                        :size="15"
                        class="animate-spin"
                    />
                    <RefreshCw
                        v-else
                        :size="15"
                    />
                    Обновить
                </Button>
            </div>
        </div>

        <div class="mt-4 flex flex-wrap gap-2 text-xs text-zinc-300">
            <template v-if="loading">
                <Skeleton class="h-6 w-40 rounded-full" />
                <Skeleton class="h-6 w-52 rounded-full" />
            </template>
            <template v-else>
                <span class="rounded-full border border-zinc-700 bg-zinc-900/50 px-3 py-1">
                    Треков на карте: {{ summary.trackCount }}
                </span>
                <span class="rounded-full border border-zinc-700 bg-zinc-900/50 px-3 py-1">
                    Объяснённая дисперсия: {{ totalVariance }}
                </span>
            </template>
        </div>

        <p
            v-if="error"
            class="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-red-950 px-4 py-3 text-sm text-red-200"
        >
            <span>{{ error }}</span>
            <button
                type="button"
                class="rounded-lg bg-red-900 px-3 py-1.5 text-sm font-medium text-red-100 transition-colors hover:bg-red-800"
                @click="load"
            >
                Повторить
            </button>
        </p>

        <p
            v-if="playbackError"
            class="mt-4 rounded-xl bg-red-950 px-4 py-3 text-sm text-red-200"
        >
            {{ playbackError }}
        </p>

        <div
            v-if="loading"
            class="mt-4 overflow-hidden rounded-xl border border-zinc-700/70 bg-zinc-900/50 p-2"
            aria-hidden="true"
        >
            <Skeleton class="h-[460px] w-full rounded-lg sm:h-[520px]" />
        </div>
        <span
            v-if="loading"
            class="sr-only"
        >
            Загрузка карты…
        </span>

        <div
            v-else-if="!error && !points.length"
            class="mt-4 flex h-[320px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/40 px-6 text-center text-sm text-zinc-400"
        >
            <ChartScatter
                :size="28"
                class="text-zinc-500"
            />
            <p>Пока нет треков с завершённым векторным анализом.</p>
            <p class="text-xs text-zinc-500">
                Включите авто-запуск в настройках или запустите анализ из строки трека.
            </p>
        </div>

        <template v-else-if="!error">
            <div
                class="mt-4 overflow-hidden rounded-xl border border-zinc-700/70 bg-zinc-900/50 p-2"
            >
                <VectorMapChart
                    ref="chartRef"
                    :points="points"
                    :selected-id="selectedId"
                    :current-track-id="currentTrackId"
                    :is-playing="isPlaying"
                    :x-label="xLabel"
                    :y-label="yLabel"
                    @select="onPointSelect"
                />
            </div>

            <div
                v-if="selectedPoint"
                class="mt-4 grid gap-4 rounded-xl border border-zinc-700/70 bg-zinc-900/50 p-4 lg:grid-cols-[minmax(0,1fr)_280px]"
            >
                <div class="min-w-0">
                    <p class="text-xs uppercase tracking-wide text-zinc-500">Выбранный трек</p>
                    <div class="mt-2 flex min-w-0 items-center gap-3">
                        <img
                            v-if="selectedPoint.albumCoverMedium || selectedPoint.albumCover"
                            :src="selectedPoint.albumCoverMedium || selectedPoint.albumCover || ''"
                            :alt="selectedPoint.title"
                            class="size-14 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                        />
                        <div class="min-w-0">
                            <p class="truncate font-semibold text-zinc-100">
                                {{ selectedPoint.title }}
                            </p>
                            <p class="truncate text-sm text-zinc-400">
                                {{
                                    [selectedPoint.artistName, selectedPoint.albumTitle]
                                        .filter(Boolean)
                                        .join(' · ')
                                }}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            class="ml-auto shrink-0 border-zinc-600 bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
                            :disabled="!selectedPoint.publicUrl"
                            @click="
                                selectedIsCurrent && isPlaying
                                    ? player.toggle()
                                    : playPoint(selectedPoint)
                            "
                        >
                            <Pause
                                v-if="selectedIsCurrent && isPlaying"
                                :size="15"
                                fill="currentColor"
                            />
                            <Play
                                v-else
                                :size="15"
                                fill="currentColor"
                            />
                            {{ selectedIsCurrent && isPlaying ? 'Пауза' : 'Слушать' }}
                        </Button>
                    </div>
                </div>

                <div
                    v-if="selectedPoint.nearest.length"
                    class="min-w-0 border-t border-zinc-700/70 pt-3 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0"
                >
                    <p class="text-xs uppercase tracking-wide text-zinc-500">Ближайшие треки</p>
                    <ul class="mt-2 space-y-1">
                        <li
                            v-for="neighbor in selectedPoint.nearest"
                            :key="neighbor.deezerId"
                        >
                            <button
                                type="button"
                                class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
                                :title="neighbor.title"
                                @click="onNeighborSelect(neighbor.deezerId)"
                            >
                                <span class="truncate">{{ neighbor.title }}</span>
                                <span class="shrink-0 text-xs tabular-nums text-zinc-500">
                                    {{ (neighbor.similarity * 100).toFixed(0) }}%
                                </span>
                            </button>
                        </li>
                    </ul>
                </div>
            </div>

            <p
                v-else
                class="mt-3 text-xs text-zinc-500"
            >
                Кликните по точке на графике, чтобы выбрать трек и запустить его воспроизведение.
            </p>
        </template>
    </section>
</template>
