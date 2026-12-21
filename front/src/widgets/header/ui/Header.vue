<script setup lang="ts">
import { Settings } from '@lucide/vue'
</script>

<template>
    <header>
        <nav class="flex items-center justify-between gap-4 bg-gray-900/50 p-4">
            <RouterLink
                to="/music"
                class="rounded-xl px-2 py-1 text-white"
                active-class="bg-gray-400/40"
            >
                Музыка
            </RouterLink>
            <RouterLink
                to="/settings"
                class="rounded-xl p-2 text-white transition-colors hover:bg-gray-400/30"
                active-class="bg-gray-400/40"
                title="Настройки"
                aria-label="Настройки"
            >
                <Settings :size="20" />
            </RouterLink>
        </nav>
    </header>
</template>
