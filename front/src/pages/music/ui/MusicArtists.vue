<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { MusicSearch } from '@/shared/ui/music-search'

interface FavoriteArtist {
    deezerId: string
    name: string
    pictureMedium?: string | null
    pictureBig?: string | null
    picture?: string | null
}

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const artists = ref<FavoriteArtist[]>([])
const error = ref('')

async function load() {
    const response = await fetch(`${apiUrl}/music/favorites`)
    if (!response.ok) throw new Error('Не удалось загрузить избранных артистов')
    const result = (await response.json()) as { artists: FavoriteArtist[] }
    artists.value = result.artists
}

async function remove(artist: FavoriteArtist) {
    const response = await fetch(`${apiUrl}/music/favorites/artists/${encodeURIComponent(artist.deezerId)}`, { method: 'DELETE' })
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
            <MusicSearch mode="general" @favorites-changed="(kind) => kind === 'artists' && load()" />
        </div>
        <p v-if="error" class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200">{{ error }}</p>
        <p v-if="!artists.length && !error" class="rounded-xl bg-slate-900 p-5 text-slate-400">Нет избранных артистов.</p>
        <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <article v-for="artist in artists" :key="artist.deezerId" class="flex items-center gap-3 rounded-xl bg-slate-900 p-3">
                <img :src="artist.pictureMedium || artist.pictureBig || artist.picture || ''" :alt="artist.name" class="h-16 w-16 rounded-full object-cover" />
                <RouterLink :to="`/music/artists/${artist.deezerId}`" class="min-w-0 flex-1 truncate font-semibold hover:underline">
                    {{ artist.name }}
                </RouterLink>
                <button @click="remove(artist)" class="rounded-lg bg-slate-700 px-3 py-2 text-sm">Удалить</button>
            </article>
        </div>
    </section>
</template>
