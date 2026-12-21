<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { MusicSearch } from '@/shared/ui/music-search'
import {
    useMusicRealtime,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/lib/music-realtime'
import TrackStatus from './TrackStatus.vue'
import TrackLyrics from './TrackLyrics.vue'

interface FavoriteArtist {
    deezerId: string
    name: string
    pictureMedium?: string | null
    pictureBig?: string | null
    picture?: string | null
}

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const route = useRoute()
const artist = ref<FavoriteArtist | null>(null)
const tracks = ref<FavoriteTrackProgress[]>([])
const loading = ref(true)
const error = ref('')
const retryingIds = ref<string[]>([])

function applyTrack(track: FavoriteTrackProgress) {
    const index = tracks.value.findIndex((item) => item.deezerId === track.deezerId)
    if (index >= 0) {
        tracks.value[index] = { ...tracks.value[index], ...track }
    }
}

function applySnapshot(snapshot: MusicSnapshot) {
    const byDeezerId = new Map(snapshot.tracks.map((track) => [track.deezerId, track]))
    tracks.value = tracks.value.map((track) => byDeezerId.get(track.deezerId) ?? track)
}

useMusicRealtime({
    onSnapshot: applySnapshot,
    onTrack: applyTrack,
})

async function load() {
    loading.value = true
    error.value = ''
    try {
        const response = await fetch(`${apiUrl}/music/artists/${encodeURIComponent(String(route.params.id))}`)
        if (!response.ok) throw new Error('Артист не найден')
        const result = (await response.json()) as { artist: FavoriteArtist; tracks: FavoriteTrackProgress[] }
        artist.value = result.artist
        tracks.value = result.tracks
    } catch (reason) {
        error.value = reason instanceof Error ? reason.message : 'Не удалось загрузить страницу артиста'
    } finally {
        loading.value = false
    }
}

async function retry(track: FavoriteTrackProgress) {
    retryingIds.value = [...retryingIds.value, track.deezerId]
    error.value = ''
    try {
        const response = await fetch(
            `${apiUrl}/music/favorites/tracks/${encodeURIComponent(track.deezerId)}/retry`,
            { method: 'POST' },
        )
        if (!response.ok) throw new Error(await response.text())
        await load()
    } catch (reason) {
        error.value = reason instanceof Error ? reason.message : 'Не удалось перезапустить обработку'
    } finally {
        retryingIds.value = retryingIds.value.filter((id) => id !== track.deezerId)
    }
}

onMounted(load)
watch(() => route.params.id, load)

function onFavoritesChanged(kind: 'artists' | 'tracks') {
    if (kind === 'tracks') void load()
}
</script>

<template>
    <main class="min-h-screen bg-slate-950 px-4 py-8 text-slate-100">
        <div class="mx-auto max-w-5xl">
            <RouterLink to="/music" class="text-sm text-violet-400 hover:underline">← Назад к музыке</RouterLink>
            <div v-if="artist" class="mt-5">
                <MusicSearch mode="artist" :artist-id="String(route.params.id)" @favorites-changed="onFavoritesChanged" />
            </div>
            <p v-if="loading" class="mt-8 text-slate-400">Загрузка…</p>
            <p v-if="error" class="mt-8 rounded-xl bg-red-950 px-4 py-3 text-red-200">{{ error }}</p>
            <template v-if="artist">
                <header class="mt-6 flex items-center gap-5">
                    <img :src="artist.pictureBig || artist.pictureMedium || artist.picture || ''" :alt="artist.name" class="h-32 w-32 rounded-full object-cover" />
                    <div><h1 class="text-3xl font-bold">{{ artist.name }}</h1><p class="mt-2 text-slate-400">Треки из медиатеки</p></div>
                </header>
                <section class="mt-8">
                    <h2 class="mb-4 text-xl font-semibold">Треки</h2>
                    <p v-if="!tracks.length" class="rounded-xl bg-slate-900 p-5 text-slate-400">У этого артиста пока нет сохранённых треков.</p>
                    <div v-else class="grid gap-3">
                        <article v-for="track in tracks" :key="track.deezerId" class="flex items-start gap-4 rounded-xl bg-slate-900 p-3">
                            <img :src="track.albumCoverMedium || track.albumCover || ''" :alt="track.title" class="h-16 w-16 rounded-lg object-cover" />
                            <div class="min-w-0 flex-1">
                                <div class="truncate font-semibold">{{ track.title }}</div>
                                <div class="truncate text-sm text-slate-400">{{ track.albumTitle || 'Без альбома' }}</div>
                                <TrackStatus :track="track" />
                                <audio
                                    v-if="track.publicUrl"
                                    :src="track.publicUrl"
                                    controls
                                    preload="metadata"
                                    class="mt-2 h-8 w-full"
                                />
                                <TrackLyrics :url="track.publicTextAnalysisUrl" />
                            </div>
                            <button
                                v-if="track.status === 'FAILED'"
                                @click="retry(track)"
                                :disabled="retryingIds.includes(track.deezerId)"
                                class="shrink-0 rounded-lg bg-violet-700 px-3 py-2 text-sm disabled:opacity-50"
                            >
                                {{ retryingIds.includes(track.deezerId) ? '…' : 'Повторить' }}
                            </button>
                        </article>
                    </div>
                </section>
            </template>
        </div>
    </main>
</template>
