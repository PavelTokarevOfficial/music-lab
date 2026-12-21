<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { MusicSearch } from '@/shared/ui/music-search'

const route = useRoute()
const isFullPage = computed(() => route.meta.fullPage === true)
const libraryVersion = ref(0)

function reloadLibrary() {
    libraryVersion.value += 1
}
</script>

<template>
    <RouterView v-if="isFullPage" />
    <main v-else class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <div class="mb-6 flex items-center justify-between gap-4">
                <h1 class="text-3xl font-bold">Музыка</h1>
                <MusicSearch scope="library" @favorites-changed="reloadLibrary" />
            </div>
            <nav class="mb-5 flex gap-2 border-b border-zinc-800">
                <RouterLink to="/music/artists" class="border-b-2 border-transparent px-4 py-3" active-class="border-amber-500 text-white" exact-active-class="border-amber-500 text-white">Избранные артисты</RouterLink>
                <RouterLink to="/music/tracks" class="border-b-2 border-transparent px-4 py-3" active-class="border-amber-500 text-white" exact-active-class="border-amber-500 text-white">Избранные треки</RouterLink>
            </nav>
            <RouterView :key="libraryVersion" />
        </div>
    </main>
</template>
