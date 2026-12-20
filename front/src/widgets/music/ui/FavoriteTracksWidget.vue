<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { MusicSearch } from '@/shared/ui/music-search'

interface FavoriteTrack {
    deezerId: string
    title: string
    artistName?: string | null
    albumTitle?: string | null
    albumCoverMedium?: string | null
    albumCover?: string | null
    s3Key?: string | null
    publicUrl?: string | null
}

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const tracks = ref<FavoriteTrack[]>([])
const error = ref('')

async function load() {
    const response = await fetch(`${apiUrl}/music/favorites`)
    if (!response.ok) throw new Error('Не удалось загрузить избранные треки')
    const result = (await response.json()) as { tracks: FavoriteTrack[] }
    tracks.value = result.tracks
}

async function remove(track: FavoriteTrack) {
    const response = await fetch(`${apiUrl}/music/favorites/tracks/${encodeURIComponent(track.deezerId)}`, { method: 'DELETE' })
    if (response.ok) await load()
}

onMounted(async () => {
    try {
        await load()
    } catch (reason) {
        error.value = reason instanceof Error ? reason.message : 'Ошибка загрузки'
    }
})
</script>

<template>
    <section>
        <div class="mb-6">
            <MusicSearch mode="general" @favorites-changed="(kind) => kind === 'tracks' && load()" />
        </div>
        <p v-if="error" class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200">{{ error }}</p>
        <p v-if="!tracks.length && !error" class="rounded-xl bg-slate-900 p-5 text-slate-400">Нет избранных треков.</p>
        <div v-else class="grid gap-3 sm:grid-cols-2">
            <article v-for="track in tracks" :key="track.deezerId" class="flex items-center gap-3 rounded-xl bg-slate-900 p-3">
                <img :src="track.albumCoverMedium || track.albumCover || ''" :alt="track.title" class="h-16 w-16 rounded-lg object-cover" />
                <div class="min-w-0 flex-1">
                    <div class="truncate font-semibold">{{ track.title }}</div>
                    <div class="truncate text-sm text-slate-400">{{ track.artistName }}<span v-if="track.albumTitle"> · {{ track.albumTitle }}</span></div>
                    <audio
                        v-if="track.publicUrl"
                        :src="track.publicUrl"
                        controls
                        preload="metadata"
                        class="mt-2 h-8 w-full"
                    />
                </div>
                <button @click="remove(track)" class="shrink-0 rounded-lg bg-slate-700 px-3 py-2 text-sm">Удалить</button>
            </article>
        </div>
    </section>
</template>
