<script setup lang="ts">
import { ChevronRight, Heart, Pause, Play } from '@lucide/vue'
import type { DeezerTrack } from '@/shared/api'
import { Badge } from '@/shared/ui/badge'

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

function onPlayClick(track: DeezerTrack) {
    if (isPauseVisible(track)) {
        emit('pause')
        return
    }
    emit('play', track)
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
                <article
                    v-for="(track, index) in tracks"
                    :key="track.id"
                    class="flex items-center gap-3 rounded-xl p-2 pr-4 ring-1 ring-inset transition-all duration-300"
                    :class="
                        isActiveTrack(track)
                            ? 'bg-amber-500/15 ring-amber-400/45'
                            : 'bg-zinc-800 ring-transparent'
                    "
                >
                    <span
                        class="w-6 shrink-0 text-center text-sm font-semibold transition-colors"
                        :class="isActiveTrack(track) ? 'text-amber-300' : 'text-zinc-500'"
                    >
                        {{ track.position ?? index + 1 }}
                    </span>
                    <div class="group relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-700">
                        <img
                            v-if="track.album?.cover_medium || track.album?.cover"
                            :src="track.album?.cover_medium || track.album?.cover"
                            :alt="track.title"
                            class="h-full w-full object-cover"
                        />
                        <button
                            type="button"
                            @click="onPlayClick(track)"
                            :disabled="!track.preview && !isPauseVisible(track)"
                            :title="
                                isPauseVisible(track)
                                    ? 'Пауза'
                                    : track.preview
                                      ? 'Воспроизвести предпросмотр (30 сек)'
                                      : 'Предпросмотр недоступен'
                            "
                            :aria-label="`${isPauseVisible(track) ? 'Пауза' : 'Воспроизвести предпросмотр'} ${track.title}`"
                            class="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100 disabled:cursor-not-allowed disabled:group-hover:opacity-60"
                        >
                            <Pause
                                v-if="isPauseVisible(track)"
                                :size="22"
                                fill="currentColor"
                                class="text-white"
                            />
                            <Play
                                v-else
                                :size="22"
                                fill="currentColor"
                                class="translate-x-0.5 text-white"
                            />
                        </button>
                    </div>
                    <div class="min-w-0 flex-1">
                        <div class="flex min-w-0 items-center gap-2">
                            <component
                                :is="track.link ? 'a' : 'div'"
                                :href="track.link"
                                :target="track.link ? '_blank' : undefined"
                                :rel="track.link ? 'noopener noreferrer' : undefined"
                                class="min-w-0 truncate font-semibold"
                                :class="[
                                    track.link ? 'hover:underline' : '',
                                    isActiveTrack(track) ? 'text-amber-100' : '',
                                ]"
                            >
                                {{ track.title }}
                            </component>
                            <Badge
                                v-if="isPreviewTrack(track)"
                                variant="outline"
                                class="shrink-0 border-zinc-600/60 bg-zinc-900/40 px-1.5 py-0 text-[10px] leading-4 font-medium text-zinc-400"
                                :class="
                                    isActiveTrack(track)
                                        ? 'border-amber-400/30 text-amber-200/80'
                                        : ''
                                "
                            >
                                Предпросмотр
                            </Badge>
                        </div>
                        <div
                            class="truncate text-sm"
                            :class="isActiveTrack(track) ? 'text-amber-200/75' : 'text-zinc-400'"
                        >
                            {{ track.artist?.name }}
                        </div>
                    </div>
                    <span
                        v-if="track.duration"
                        class="shrink-0 text-sm transition-colors"
                        :class="isActiveTrack(track) ? 'text-amber-200/80' : 'text-zinc-500'"
                    >
                        {{ formatDuration(track.duration) }}
                    </span>
                    <button
                        type="button"
                        @click="emit('toggleFavorite', track)"
                        :disabled="pendingFavoriteIds.includes(String(track.id))"
                        :aria-label="
                            favoriteIds.includes(String(track.id))
                                ? 'Удалить из избранного'
                                : 'Добавить в избранное'
                        "
                        :title="
                            favoriteIds.includes(String(track.id))
                                ? 'Удалить из избранного'
                                : 'Добавить в избранное'
                        "
                        class="shrink-0 rounded-full p-2 transition-colors hover:bg-zinc-700 disabled:cursor-wait disabled:opacity-50"
                    >
                        <Heart
                            :class="
                                favoriteIds.includes(String(track.id))
                                    ? 'fill-amber-500 text-amber-500'
                                    : 'text-zinc-300'
                            "
                            class="size-5"
                        />
                    </button>
                </article>
            </div>
        </template>
    </section>
</template>
