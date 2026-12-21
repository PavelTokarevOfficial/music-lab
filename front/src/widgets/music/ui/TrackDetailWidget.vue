<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
    useMusicRealtime,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/lib/music-realtime'
import TrackStatus from './TrackStatus.vue'
import TrackLyrics from './TrackLyrics.vue'

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const route = useRoute()
const track = ref<FavoriteTrackProgress | null>(null)
const loading = ref(true)
const error = ref('')

function applyTrack(updated: FavoriteTrackProgress) {
    if (track.value && updated.deezerId === track.value.deezerId) {
        track.value = { ...track.value, ...updated }
    }
}

function applySnapshot(snapshot: MusicSnapshot) {
    const found = snapshot.tracks.find(
        (item) => item.deezerId === String(route.params.deezerId),
    )
    if (found) track.value = found
}

useMusicRealtime({
    onSnapshot: applySnapshot,
    onTrack: applyTrack,
})

async function load() {
    loading.value = true
    error.value = ''
    track.value = null
    try {
        const response = await fetch(`${apiUrl}/music/favorites`)
        if (!response.ok) throw new Error('Не удалось загрузить медиатеку')
        const result = (await response.json()) as {
            tracks: FavoriteTrackProgress[]
        }
        const found = (result.tracks ?? []).find(
            (item) => item.deezerId === String(route.params.deezerId),
        )
        if (!found) throw new Error('Трек не найден')
        track.value = found
    } catch (reason) {
        error.value =
            reason instanceof Error
                ? reason.message
                : 'Не удалось загрузить трек'
    } finally {
        loading.value = false
    }
}

onMounted(load)
watch(() => route.params.deezerId, load)
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-5xl">
            <RouterLink
                to="/music"
                class="text-sm text-amber-400 hover:underline"
            >
                ← Назад к медиатеке
            </RouterLink>
            <p v-if="loading" class="mt-8 text-zinc-400">Загрузка…</p>
            <p
                v-if="error"
                class="mt-8 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ error }}
            </p>
            <template v-if="track">
                <h1 class="mt-6 text-3xl font-bold">{{ track.title }}</h1>
                <p class="mt-2 text-zinc-400">
                    {{ track.artistName
                    }}<span v-if="track.albumTitle">
                        · {{ track.albumTitle }}</span
                    >
                </p>
                <TrackStatus :track="track" />
                <audio
                    v-if="track.publicUrl"
                    :src="track.publicUrl"
                    controls
                    preload="metadata"
                    class="h-8 w-full"
                />
                <TrackLyrics :url="track.publicTextAnalysisUrl" />
            </template>
        </div>
    </main>
</template>
