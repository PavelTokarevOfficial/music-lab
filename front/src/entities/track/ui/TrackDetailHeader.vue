<script setup lang="ts">
import type { FavoriteTrackProgress } from '@/shared/api'

defineProps<{
    track: FavoriteTrackProgress | null
    loading?: boolean
    error?: string
}>()
</script>

<template>
    <div>
        <p
            v-if="loading"
            class="mt-8 text-zinc-400"
        >
            Загрузка…
        </p>
        <p
            v-if="error"
            class="mt-8 rounded-xl bg-red-950 px-4 py-3 text-red-200"
        >
            {{ error }}
        </p>
        <template v-if="track">
            <h1 class="mt-6 text-3xl font-bold">{{ track.title }}</h1>
            <p class="mt-2 text-zinc-400">
                {{ track.artistName }}<span v-if="track.albumTitle"> · {{ track.albumTitle }}</span>
            </p>
        </template>
    </div>
</template>
