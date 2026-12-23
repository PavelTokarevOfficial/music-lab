<script setup lang="ts">
import { Pause, Play } from '@lucide/vue'
import type { FavoriteTrackProgress } from '@/shared/api'
import TrackStatusIcons from './TrackStatusIcons.vue'

const props = withDefaults(
    defineProps<{
        tracks: FavoriteTrackProgress[]
        loading?: boolean
        error?: string
        title?: string
        emptyText?: string
        showStatus?: boolean
        showRemove?: boolean
        showArtist?: boolean
        showAlbum?: boolean
        columns?: 1 | 2
        seeAllTo?: string
        currentTrackId?: string | null
        isPlaying?: boolean
    }>(),
    {
        loading: false,
        error: '',
        title: '',
        emptyText: '',
        showStatus: false,
        showRemove: false,
        showArtist: true,
        showAlbum: true,
        columns: 1,
        seeAllTo: '',
        currentTrackId: null,
        isPlaying: false,
    }
)

const emit = defineEmits<{
    remove: [track: FavoriteTrackProgress]
    play: [track: FavoriteTrackProgress]
    pause: []
}>()

function isCurrentTrack(track: FavoriteTrackProgress): boolean {
    return props.currentTrackId === track.deezerId
}

function isPauseVisible(track: FavoriteTrackProgress): boolean {
    return isCurrentTrack(track) && props.isPlaying
}

function onPlayClick(track: FavoriteTrackProgress) {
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
            class="mb-3 flex items-center justify-between gap-4"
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
                v-else
                :class="columns === 2 ? 'grid gap-3 lg:grid-cols-2' : 'flex flex-col gap-3'"
            >
                <article
                    v-for="track in tracks"
                    :key="track.deezerId"
                    class="flex items-center gap-3 rounded-xl bg-zinc-800 p-1.5 pr-4"
                >
                    <div class="group relative h-16 w-16 shrink-0 overflow-hidden rounded-lg">
                        <img
                            :src="track.albumCoverMedium || track.albumCover || ''"
                            :alt="track.title"
                            class="h-full w-full object-cover"
                        />
                        <button
                            type="button"
                            @click="onPlayClick(track)"
                            :disabled="!track.publicUrl && !isCurrentTrack(track)"
                            :title="
                                isPauseVisible(track)
                                    ? 'Пауза'
                                    : track.publicUrl
                                      ? 'Воспроизвести'
                                      : 'Трек ещё не готов к воспроизведению'
                            "
                            :aria-label="`${isPauseVisible(track) ? 'Пауза' : 'Воспроизвести'} ${track.title}`"
                            class="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100 disabled:cursor-not-allowed disabled:group-hover:opacity-60"
                        >
                            <Pause
                                v-if="isPauseVisible(track)"
                                :size="24"
                                fill="currentColor"
                                class="text-white"
                            />
                            <Play
                                v-else
                                :size="24"
                                fill="currentColor"
                                class="translate-x-0.5 text-white"
                            />
                        </button>
                    </div>
                    <div class="min-w-0 flex-1">
                        <RouterLink
                            :to="`/music/tracks/${track.deezerId}`"
                            class="block truncate font-semibold hover:underline"
                        >
                            {{ track.title }}
                        </RouterLink>
                        <div
                            v-if="showArtist || showAlbum"
                            class="truncate text-sm text-zinc-400"
                        >
                            <template v-if="showArtist && showAlbum">
                                {{ track.artistName
                                }}<span v-if="track.albumTitle"> · {{ track.albumTitle }}</span>
                            </template>
                            <template v-else-if="showArtist">
                                {{ track.artistName }}
                            </template>
                            <template v-else>
                                {{ track.albumTitle || 'Без альбома' }}
                            </template>
                        </div>
                    </div>
                    <TrackStatusIcons
                        v-if="showStatus"
                        :track="track"
                        class="px-3"
                    />
                    <button
                        v-if="showRemove"
                        type="button"
                        @click="emit('remove', track)"
                        class="shrink-0 rounded-lg bg-zinc-700 px-3 py-2 text-sm transition-colors hover:bg-zinc-600"
                    >
                        Удалить
                    </button>
                </article>
            </div>
        </template>
    </section>
</template>
