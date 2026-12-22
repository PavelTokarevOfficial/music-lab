<script setup lang="ts">
import type { LyricsLine } from '../model/lyrics'

defineProps<{
    url?: string | null
    lines: LyricsLine[]
    loading?: boolean
    error?: string
}>()
</script>

<template>
    <div
        v-if="url"
        class="max-h-72 overflow-y-auto rounded-lg bg-zinc-950/60 px-3 py-2 text-sm"
    >
        <p
            v-if="loading"
            class="text-zinc-500"
        >
            Загрузка текста…
        </p>
        <p
            v-else-if="error"
            class="text-red-300"
        >
            Текст недоступен: {{ error }}
        </p>
        <template v-else>
            <p
                v-for="(line, index) in lines"
                :key="`${index}-${line.text}`"
                class="py-1 text-zinc-200"
            >
                {{ line.text }}
            </p>
        </template>
    </div>
</template>
