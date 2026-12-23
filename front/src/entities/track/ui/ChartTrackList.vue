<script setup lang="ts">
import { Heart, Pause, Play } from '@lucide/vue'
import type { DeezerTrack } from '@/shared/api'

const props = withDefaults(
    defineProps<{
        tracks: DeezerTrack[]
        title?: string
        emptyText?: string
        loading?: boolean
        error?: string
        favoriteIds?: string[]
        pendingFavoriteIds?: string[]
        seeAllTo?: string
        currentTrackId?: string | null
        isPlaying?: boolean
    }>(),
    {
        title: '',
        emptyText: '',
        loading: false,
        error: '',
        favoriteIds: () => [],
        pendingFavoriteIds: () => [],
        seeAllTo: '',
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
                class="text-sm font-semibold uppercase tracking-wide text-zinc-400"
            >
                {{ title }}
            </h2>
            <RouterLink
                v-if="seeAllTo"
                :to="seeAllTo"
                class="text-sm font-medium text-amber-400 hover:underline"
            >
                Смотреть все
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
                class="grid gap-3 lg:grid-cols-2"
            >
                <article
                    v-for="(track, index) in tracks"
                    :key="track.id"
                    class="flex items-center gap-3 rounded-xl bg-zinc-800 p-2 pr-4"
                >
                    <span class="w-6 shrink-0 text-center text-sm font-semibold text-zinc-500">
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
                        <component
                            :is="track.link ? 'a' : 'div'"
                            :href="track.link"
                            :target="track.link ? '_blank' : undefined"
                            :rel="track.link ? 'noopener noreferrer' : undefined"
                            class="block truncate font-semibold"
                            :class="track.link ? 'hover:underline' : ''"
                        >
                            {{ track.title }}
                        </component>
                        <div class="truncate text-sm text-zinc-400">
                            {{ track.artist?.name }}
                        </div>
                    </div>
                    <span
                        v-if="track.duration"
                        class="shrink-0 text-sm text-zinc-500"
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
