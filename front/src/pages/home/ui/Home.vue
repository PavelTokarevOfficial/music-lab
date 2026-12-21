<script setup lang="ts">
import { MusicSearch } from '@/shared/ui/music-search'
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-4xl">
            <div class="flex items-center justify-between gap-4">
                <h1 class="text-3xl font-bold">Главная</h1>
                <MusicSearch scope="deezer" />
            </div>
        </div>
    </main>
</template>
