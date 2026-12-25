<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { LyricsLine } from '../model/lyrics'

const props = withDefaults(
    defineProps<{
        url?: string | null
        lines: LyricsLine[]
        loading?: boolean
        error?: string
        currentTime?: number | null
    }>(),
    {
        loading: false,
        error: '',
        currentTime: null,
    }
)

const container = ref<HTMLElement | null>(null)

const activeIndex = computed(() => {
    if (props.currentTime == null) return -1
    const time = props.currentTime
    let index = -1
    for (let i = 0; i < props.lines.length; i += 1) {
        const start = props.lines[i]?.start
        if (typeof start !== 'number') continue
        if (start <= time) index = i
        else if (index >= 0) break
    }
    return index
})

async function centerActiveLine(index: number) {
    if (index < 0) return
    await nextTick()
    const root = container.value
    if (!root) return
    const line = root.querySelector<HTMLElement>(
        `[data-lyrics-line="${index}"]`
    )
    if (!line) return
    const rootRect = root.getBoundingClientRect()
    const lineRect = line.getBoundingClientRect()
    const top =
        root.scrollTop +
        (lineRect.top - rootRect.top) -
        root.clientHeight / 2 +
        lineRect.height / 2
    root.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
}

watch(activeIndex, (index) => {
    void centerActiveLine(index)
})
</script>

<template>
    <div
        v-if="url"
        ref="container"
        class="max-h-96 overflow-y-auto pr-1 text-sm leading-relaxed"
    >
        <p
            v-if="loading"
            class="py-1.5 text-zinc-500"
        >
            Загрузка текста…
        </p>
        <p
            v-else-if="error"
            class="py-1.5 text-red-300"
        >
            Текст недоступен: {{ error }}
        </p>
        <div
            v-else
            :class="activeIndex >= 0 ? 'py-44' : ''"
        >
            <p
                v-for="(line, index) in lines"
                :key="`${index}-${line.text}`"
                :data-lyrics-line="index"
                class="rounded-lg px-2 py-1.5 transition-colors duration-300"
                :class="
                    index === activeIndex
                        ? 'bg-amber-400/10 font-medium text-amber-300'
                        : 'text-zinc-400'
                "
            >
                {{ line.text }}
            </p>
        </div>
    </div>
</template>
