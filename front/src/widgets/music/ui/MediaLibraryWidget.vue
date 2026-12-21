<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Disc3, Heart, ListMusic } from '@lucide/vue'
import { MusicSearch } from '@/shared/ui/music-search'
import TrackStatusIcons from './TrackStatusIcons.vue'
import {
    useMusicRealtime,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/lib/music-realtime'

interface FavoriteArtist {
    deezerId: string
    name: string
    pictureMedium?: string | null
    pictureBig?: string | null
    picture?: string | null
}

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const placeholderAlbums = Array.from({ length: 5 }, (_, index) => ({
    id: `album-${index}`,
}))
const placeholderPlaylists = Array.from({ length: 5 }, (_, index) => ({
    id: `playlist-${index}`,
}))
const artists = ref<FavoriteArtist[]>([])
const tracks = ref<FavoriteTrackProgress[]>([])
const loading = ref(true)
const error = ref('')

const stats = computed(() => {
    const counts = {
        queued: 0,
        downloading: 0,
        downloaded: 0,
        analyzing: 0,
        completed: 0,
        failed: 0,
        stopped: 0,
    }
    for (const track of tracks.value) {
        switch (track.status) {
            case 'QUEUED':
                counts.queued += 1
                break
            case 'DOWNLOADING':
                counts.downloading += 1
                break
            case 'DOWNLOADED':
                counts.downloaded += 1
                break
            case 'ANALYZING':
                counts.analyzing += 1
                break
            case 'COMPLETED':
                counts.completed += 1
                break
            case 'FAILED':
                counts.failed += 1
                break
            case 'STOPPED':
                counts.stopped += 1
                break
        }
    }
    return {
        total: tracks.value.length,
        ...counts,
        remaining:
            counts.queued +
            counts.downloading +
            counts.downloaded +
            counts.analyzing,
    }
})

function applySnapshot(snapshot: MusicSnapshot) {
    tracks.value = snapshot.tracks
}

function applyTrack(track: FavoriteTrackProgress) {
    const index = tracks.value.findIndex(
        (item) => item.deezerId === track.deezerId,
    )
    if (index >= 0) {
        tracks.value[index] = { ...tracks.value[index], ...track }
    } else {
        tracks.value.unshift(track)
    }
}

useMusicRealtime({
    onSnapshot: applySnapshot,
    onTrack: applyTrack,
})

async function load(options: { silent?: boolean } = {}) {
    if (!options.silent) loading.value = true
    error.value = ''
    try {
        const response = await fetch(`${apiUrl}/music/favorites`)
        if (!response.ok) throw new Error('Не удалось загрузить медиатеку')
        const result = (await response.json()) as {
            artists: FavoriteArtist[]
            tracks: FavoriteTrackProgress[]
        }
        artists.value = result.artists ?? []
        tracks.value = result.tracks ?? []
    } catch (reason) {
        error.value =
            reason instanceof Error ? reason.message : 'Ошибка загрузки'
    } finally {
        if (!options.silent) loading.value = false
    }
}

function onFavoritesChanged() {
    void load({ silent: true })
}

async function removeTrack(track: FavoriteTrackProgress) {
    const response = await fetch(
        `${apiUrl}/music/favorites/tracks/${encodeURIComponent(track.deezerId)}`,
        { method: 'DELETE' },
    )
    if (response.ok) await load({ silent: true })
}

async function removeArtist(artist: FavoriteArtist) {
    const response = await fetch(
        `${apiUrl}/music/favorites/artists/${encodeURIComponent(artist.deezerId)}`,
        { method: 'DELETE' },
    )
    if (response.ok) await load({ silent: true })
}

onMounted(load)
</script>

<template>
    <section>
        <div class="mb-8 flex flex-wrap items-center justify-between gap-3">
            <div
                class="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-full bg-zinc-800 px-5 py-2.5 text-sm text-zinc-300"
            >
                <span>Всего: {{ stats.total }}</span>
                <span>Обработано: {{ stats.completed }}</span>
                <span>Осталось: {{ stats.remaining }}</span>
                <span v-if="stats.queued">В очереди: {{ stats.queued }}</span>
                <span v-if="stats.downloading"
                    >Скачивается: {{ stats.downloading }}</span
                >
                <span v-if="stats.downloaded"
                    >Ждёт анализ: {{ stats.downloaded }}</span
                >
                <span v-if="stats.analyzing"
                    >Анализируется: {{ stats.analyzing }}</span
                >
                <span v-if="stats.failed" class="text-red-300"
                    >С ошибкой: {{ stats.failed }}</span
                >
                <span v-if="stats.stopped"
                    >Остановлено: {{ stats.stopped }}</span
                >
            </div>
            <MusicSearch
                scope="library"
                @favorites-changed="onFavoritesChanged"
            />
        </div>

        <p v-if="error" class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200">
            {{ error }}
        </p>
        <p v-if="loading" class="text-zinc-400">Загрузка…</p>

        <template v-if="!loading">
            <section class="mb-10">
                <h2
                    class="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-400"
                >
                    Избранное
                </h2>
                <p
                    v-if="!tracks.length"
                    class="rounded-xl bg-zinc-800 p-5 text-zinc-400"
                >
                    Нет избранных треков.
                </p>
                <div v-else class="flex flex-col gap-3">
                    <article
                        v-for="track in tracks"
                        :key="track.deezerId"
                        class="flex items-center gap-3 rounded-xl bg-zinc-800 p-1.5 pr-4"
                    >
                        <img
                            :src="
                                track.albumCoverMedium ||
                                track.albumCover ||
                                ''
                            "
                            :alt="track.title"
                            class="h-16 w-16 shrink-0 rounded-lg object-cover"
                        />
                        <div class="min-w-0 flex-1">
                            <RouterLink
                                :to="`/music/tracks/${track.deezerId}`"
                                class="block truncate font-semibold hover:underline"
                            >
                                {{ track.title }}
                            </RouterLink>
                            <div class="truncate text-sm text-zinc-400">
                                {{ track.artistName
                                }}<span v-if="track.albumTitle">
                                    · {{ track.albumTitle }}</span
                                >
                            </div>
                        </div>
                        <TrackStatusIcons :track="track" class='px-3'/>
                        <button
                            type="button"
                            @click="removeTrack(track)"
                            class="shrink-0 rounded-lg bg-zinc-700 px-3 py-2 text-sm transition-colors hover:bg-zinc-600"
                        >
                            Удалить
                        </button>
                    </article>
                </div>
            </section>

            <section>
                <h2
                    class="mb-4 text-sm font-semibold uppercase tracking-wide text-zinc-400"
                >
                    Артисты
                </h2>
                <p
                    v-if="!artists.length"
                    class="rounded-xl bg-zinc-800 p-5 text-zinc-400"
                >
                    Нет избранных артистов.
                </p>
                <div
                    v-else
                    class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5"
                >
                    <article
                        v-for="artist in artists"
                        :key="artist.deezerId"
                        class="relative min-w-0 text-center"
                    >
                        <RouterLink
                            :to="`/music/artists/${artist.deezerId}`"
                            class="block"
                        >
                            <img
                                :src="
                                    artist.pictureBig ||
                                    artist.pictureMedium ||
                                    artist.picture ||
                                    ''
                                "
                                :alt="artist.name"
                                class="aspect-square w-full rounded-full object-cover"
                            />
                            <div class="mt-3 truncate font-semibold">
                                {{ artist.name }}
                            </div>
                        </RouterLink>
                        <button
                            type="button"
                            @click="removeArtist(artist)"
                            class="absolute right-1 top-1 rounded-full bg-zinc-950/80 p-2 transition-colors hover:bg-zinc-950"
                            aria-label="Удалить из избранного"
                        >
                            <Heart
                                class="size-5 fill-amber-500 text-amber-500"
                            />
                        </button>
                    </article>
                </div>
            </section>

            <section class="mt-10">
                <h2
                    class="mb-4 text-sm font-semibold uppercase tracking-wide text-zinc-400"
                >
                    Альбомы
                </h2>
                <div
                    class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5"
                >
                    <article
                        v-for="album in placeholderAlbums"
                        :key="album.id"
                        class="min-w-0"
                    >
                        <div
                            class="flex aspect-square w-full items-center justify-center rounded-xl bg-zinc-800"
                        >
                            <Disc3 :size="40" class="text-zinc-600" />
                        </div>
                        <div class="mt-2 truncate font-semibold">
                            Название альбома
                        </div>
                        <div class="truncate text-sm text-zinc-400">
                            Исполнитель
                        </div>
                    </article>
                </div>
            </section>

            <section class="mt-10">
                <h2
                    class="mb-4 text-sm font-semibold uppercase tracking-wide text-zinc-400"
                >
                    Плейлисты
                </h2>
                <div
                    class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5"
                >
                    <article
                        v-for="playlist in placeholderPlaylists"
                        :key="playlist.id"
                        class="min-w-0"
                    >
                        <div
                            class="flex aspect-square w-full items-center justify-center rounded-xl bg-zinc-800"
                        >
                            <ListMusic :size="40" class="text-zinc-600" />
                        </div>
                        <div class="mt-2 truncate font-semibold">
                            Название плейлиста
                        </div>
                        <div class="truncate text-sm text-zinc-400">
                            Плейлист
                        </div>
                    </article>
                </div>
            </section>
        </template>
    </section>
</template>
