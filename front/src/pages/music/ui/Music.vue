<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const isFullPage = computed(() => route.meta.fullPage === true)
</script>

<template>
    <RouterView v-if="isFullPage" />
    <main v-else class="min-h-screen bg-slate-950 px-4 py-8 text-slate-100">
        <div class="mx-auto max-w-6xl">
            <h1 class="mb-6 text-3xl font-bold">Музыка</h1>
            <nav class="mb-5 flex gap-2 border-b border-slate-800">
                <RouterLink to="/music/artists" class="border-b-2 border-transparent px-4 py-3" active-class="border-violet-500 text-white" exact-active-class="border-violet-500 text-white">Избранные артисты</RouterLink>
                <RouterLink to="/music/tracks" class="border-b-2 border-transparent px-4 py-3" active-class="border-violet-500 text-white" exact-active-class="border-violet-500 text-white">Избранные треки</RouterLink>
            </nav>
            <RouterView />
        </div>
    </main>
</template>
