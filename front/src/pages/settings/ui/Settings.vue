<script setup lang="ts">
import FeatureFlagsPanel from './FeatureFlagsPanel.vue'
import VectorRepresentationPanel from './VectorRepresentationPanel.vue'
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <h1 class="text-3xl font-bold">Настройки приложения</h1>
            <p class="mt-2 text-sm text-zinc-400">
                Глобальные параметры хранятся в базе данных и применяются к новым трекам.
            </p>

            <FeatureFlagsPanel />
            <VectorRepresentationPanel />
        </div>
    </main>
</template>
