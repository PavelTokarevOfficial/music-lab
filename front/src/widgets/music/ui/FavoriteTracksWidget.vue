<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { MusicSearch } from '@/shared/ui/music-search'
import {
    useMusicRealtime,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/lib/music-realtime'
import TrackStatus from './TrackStatus.vue'
import TrackLyrics from './TrackLyrics.vue'

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const tracks = ref<FavoriteTrackProgress[]>([])
const error = ref('')
const retryingIds = ref<string[]>([])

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
            counts.queued + counts.downloading + counts.downloaded + counts.analyzing,
    }
})

function applySnapshot(snapshot: MusicSnapshot) {
    tracks.value = snapshot.tracks
}

function applyTrack(track: FavoriteTrackProgress) {
    const index = tracks.value.findIndex((item) => item.deezerId === track.deezerId)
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

async function load() {
    error.value = ''
    const response = await fetch(`${apiUrl}/music/favorites`)
    if (!response.ok) throw new Error('Не удалось загрузить избранные треки')
    const result = (await response.json()) as { tracks: FavoriteTrackProgress[] }
    tracks.value = result.tracks
}

async function remove(track: FavoriteTrackProgress) {
    const response = await fetch(`${apiUrl}/music/favorites/tracks/${encodeURIComponent(track.deezerId)}`, {
        method: 'DELETE',
    })
    if (response.ok) await load()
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
        <div
            v-if="tracks.length"
            class="mb-4 flex flex-wrap gap-x-4 gap-y-1 rounded-xl bg-slate-900 px-4 py-3 text-sm text-slate-300"
        >
            <span>Всего: {{ stats.total }}</span>
            <span>Обработано: {{ stats.completed }}</span>
            <span>Осталось: {{ stats.remaining }}</span>
            <span v-if="stats.queued">В очереди: {{ stats.queued }}</span>
            <span v-if="stats.downloading">Скачивается: {{ stats.downloading }}</span>
            <span v-if="stats.downloaded">Ждёт анализ: {{ stats.downloaded }}</span>
            <span v-if="stats.analyzing">Анализируется: {{ stats.analyzing }}</span>
            <span v-if="stats.failed" class="text-red-300">С ошибкой: {{ stats.failed }}</span>
            <span v-if="stats.stopped">Остановлено: {{ stats.stopped }}</span>
        </div>
        <p v-if="!tracks.length && !error" class="rounded-xl bg-slate-900 p-5 text-slate-400">
            Нет избранных треков.
        </p>
        <div v-else class="grid gap-3 sm:grid-cols-2">
            <article
                v-for="track in tracks"
                :key="track.deezerId"
                class="flex items-start gap-3 rounded-xl bg-slate-900 p-3"
            >
                <img
                    :src="track.albumCoverMedium || track.albumCover || ''"
                    :alt="track.title"
                    class="h-16 w-16 rounded-lg object-cover"
                />
                <div class="min-w-0 flex-1">
                    <div class="truncate font-semibold">{{ track.title }}</div>
                    <div class="truncate text-sm text-slate-400 mb-10">
                        {{ track.artistName }}<span v-if="track.albumTitle"> · {{ track.albumTitle }}</span>
                    </div>
                    <TrackStatus :track="track" />
                    <audio
                        v-if="track.publicUrl"
                        :src="track.publicUrl"
                        controls
                        preload="metadata"
                        class="h-8 w-full"
                    />
                    <TrackLyrics :url="track.publicTextAnalysisUrl" />
                </div>
                <div class="flex shrink-0 flex-col gap-2">
                    <button
                        v-if="track.status === 'FAILED'"
                        @click="retry(track)"
                        :disabled="retryingIds.includes(track.deezerId)"
                        class="rounded-lg bg-violet-700 px-3 py-2 text-sm disabled:opacity-50"
                    >
                        {{ retryingIds.includes(track.deezerId) ? '…' : 'Повторить' }}
                    </button>
                    <button @click="remove(track)" class="rounded-lg bg-slate-700 px-3 py-2 text-sm">
                        Удалить
                    </button>
                </div>
            </article>
        </div>
    </section>
</template>
