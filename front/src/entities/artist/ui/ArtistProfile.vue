<script setup lang="ts">
import type { FavoriteArtist } from '@/shared/api'

withDefaults(
    defineProps<{
        artist: FavoriteArtist | null
        subtitle?: string
        loading?: boolean
        error?: string
    }>(),
    {
        subtitle: 'Треки из медиатеки',
        loading: false,
        error: '',
    }
)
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
        <header
            v-if="artist"
            class="mt-6 flex items-center gap-5"
        >
            <img
                :src="artist.pictureBig || artist.pictureMedium || artist.picture || ''"
                :alt="artist.name"
                class="h-32 w-32 rounded-full object-cover"
            />
            <div>
                <h1 class="text-3xl font-bold">{{ artist.name }}</h1>
                <p
                    v-if="subtitle"
                    class="mt-2 text-zinc-400"
                >
                    {{ subtitle }}
                </p>
            </div>
        </header>
    </div>
</template>
