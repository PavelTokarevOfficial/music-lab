<script setup lang="ts">
import { Skeleton } from '@/shared/ui/skeleton'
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
    <div :aria-busy="loading">
        <header
            v-if="loading"
            class="mt-6 flex items-center gap-5"
            aria-hidden="true"
        >
            <Skeleton class="h-32 w-32 shrink-0 rounded-full" />
            <div class="min-w-0 flex-1 space-y-3">
                <Skeleton class="h-8 w-48 max-w-[70%]" />
                <Skeleton
                    v-if="subtitle"
                    class="h-4 w-36"
                />
            </div>
        </header>
        <span
            v-if="loading"
            class="sr-only"
        >
            Загрузка…
        </span>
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
