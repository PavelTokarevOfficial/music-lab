<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
    url?: string | null
}>()

interface LyricsLine {
    text?: string
    start?: number
    end?: number
}

const lines = ref<LyricsLine[]>([])
const loading = ref(false)
const error = ref('')

watch(
    () => props.url,
    async (url) => {
        lines.value = []
        error.value = ''
        if (!url) return

        loading.value = true
        try {
            const response = await fetch(url)
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            const document = await response.json() as {
                lines?: LyricsLine[]
                text?: string
            }
            lines.value = Array.isArray(document.lines)
                ? document.lines
                : String(document.text ?? '')
                    .split('\n')
                    .filter(Boolean)
                    .map((text) => ({ text }))
        } catch (fetchError) {
            error.value = fetchError instanceof Error
                ? fetchError.message
                : 'Не удалось загрузить текст'
        } finally {
            loading.value = false
        }
    },
    { immediate: true },
)
</script>

<template>
    <div v-if="url" class="mt-3 max-h-72 overflow-y-auto rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
        <p v-if="loading" class="text-slate-500">Загрузка текста…</p>
        <p v-else-if="error" class="text-red-300">Текст недоступен: {{ error }}</p>
        <template v-else>
            <p v-for="(line, index) in lines" :key="`${index}-${line.text}`" class="py-1 text-slate-200">
                {{ line.text }}
            </p>
        </template>
    </div>
</template>
