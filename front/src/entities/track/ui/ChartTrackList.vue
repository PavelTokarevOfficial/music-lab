<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import type { DeezerTrack } from '@/shared/api'
import TrackRow from './TrackRow.vue'

const props = withDefaults(
    defineProps<{
        tracks: DeezerTrack[]
        title?: string
        emptyText?: string
        loading?: boolean
        error?: string
        favoriteIds?: string[]
        downloadedIds?: string[]
        pendingFavoriteIds?: string[]
        seeAllTo?: string
        columns?: 1 | 2
        currentTrackId?: string | null
        isPlaying?: boolean
    }>(),
    {
        title: '',
        emptyText: '',
        loading: false,
        error: '',
        favoriteIds: () => [],
        downloadedIds: () => [],
        pendingFavoriteIds: () => [],
        seeAllTo: '',
        columns: 2,
        currentTrackId: null,
        isPlaying: false,
    }
)

const emit = defineEmits<{
    play: [track: DeezerTrack]
    pause: []
    toggleFavorite: [track: DeezerTrack]
}>()

function formatDuration(seconds?: number): string {
    if (!seconds || seconds < 0) return ''
    const minutes = Math.floor(seconds / 60)
    const rest = Math.floor(seconds % 60)
    return `${minutes}:${String(rest).padStart(2, '0')}`
}

function isCurrentTrack(track: DeezerTrack): boolean {
    return props.currentTrackId === String(track.id)
}

function isPauseVisible(track: DeezerTrack): boolean {
    return isCurrentTrack(track) && props.isPlaying
}

function isActiveTrack(track: DeezerTrack): boolean {
    return isCurrentTrack(track) && props.isPlaying
}

function isPreviewTrack(track: DeezerTrack): boolean {
    return !props.downloadedIds.includes(String(track.id))
}

function playTitle(track: DeezerTrack): string {
    if (isPauseVisible(track)) return 'Пауза'
    return track.preview
        ? 'Воспроизвести предпросмотр (30 сек)'
        : 'Предпросмотр недоступен'
}

function playAriaLabel(track: DeezerTrack): string {
    return `${isPauseVisible(track) ? 'Пауза' : 'Воспроизвести предпросмотр'} ${track.title}`
}
</script>

<template>
    <section>
        <div
            v-if="title || seeAllTo"
            class="mb-4 flex items-center justify-between gap-4"
        >
            <h2
                v-if="title"
                class="text-base font-semibold uppercase tracking-wide text-zinc-100"
            >
                {{ title }}
            </h2>
            <RouterLink
                v-if="seeAllTo"
                :to="seeAllTo"
                class="group inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-800/70 px-3 py-1.5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/15 hover:bg-zinc-700/80 hover:text-zinc-100"
            >
                Смотреть все
                <ChevronRight
                    :size="15"
                    class="transition-transform group-hover:translate-x-0.5"
                />
            </RouterLink>
        </div>
        <p
            v-if="error"
            class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
        >
            {{ error }}
        </p>
        <p
            v-if="loading"
            class="text-zinc-400"
        >
            Загрузка…
        </p>
        <template v-if="!loading && !error">
            <p
                v-if="!tracks.length && emptyText"
                class="rounded-xl bg-zinc-800 p-5 text-zinc-400"
            >
                {{ emptyText }}
            </p>
            <div
                v-else-if="tracks.length"
                :class="columns === 2 ? 'grid gap-3 lg:grid-cols-2' : 'flex flex-col gap-3'"
            >
                <TrackRow
                    v-for="(track, index) in tracks"
                    :key="track.id"
                    size="sm"
                    :title="track.title"
                    :subtitle="track.artist?.name"
                    :cover="track.album?.cover_medium || track.album?.cover || null"
                    :position="track.position ?? index + 1"
                    :duration="formatDuration(track.duration)"
                    :active="isActiveTrack(track)"
                    :playing="isPauseVisible(track)"
                    :play-disabled="!track.preview"
                    :play-title="playTitle(track)"
                    :play-aria-label="playAriaLabel(track)"
                    :preview="isPreviewTrack(track)"
                    :title-href="track.link"
                    show-favorite
                    :favorite="favoriteIds.includes(String(track.id))"
                    :favorite-pending="pendingFavoriteIds.includes(String(track.id))"
                    @play="emit('play', track)"
                    @pause="emit('pause')"
                    @toggle-favorite="emit('toggleFavorite', track)"
                />
            </div>
        </template>
    </section>
</template>
