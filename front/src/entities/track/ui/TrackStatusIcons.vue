<script setup lang="ts">
import { computed, type Component } from 'vue'
import { AudioLines, Check, Download, FileText } from '@lucide/vue'
import type { FavoriteTrackProgress } from '@/shared/api'
import {
    doneStageState,
    downloadStageState,
    genreStageState,
    textStageState,
    type StageState,
} from '../model/track-stages'

const props = defineProps<{
    track: FavoriteTrackProgress
}>()

interface StatusIcon {
    key: string
    title: string
    icon: Component
    state: StageState
}

const stateLabels: Record<StageState, string> = {
    pending: 'ожидает',
    active: 'выполняется',
    complete: 'готово',
    error: 'ошибка',
}

const statuses = computed<StatusIcon[]>(() => [
    {
        key: 'download',
        title: 'Скачивание',
        icon: Download,
        state: downloadStageState(props.track),
    },
    {
        key: 'genre',
        title: 'Анализ жанра',
        icon: AudioLines,
        state: genreStageState(props.track),
    },
    {
        key: 'text',
        title: 'Анализ текста',
        icon: FileText,
        state: textStageState(props.track),
    },
    {
        key: 'done',
        title: 'Готово',
        icon: Check,
        state: doneStageState(props.track),
    },
])

function stateClass(state: StageState): string {
    switch (state) {
        case 'active':
            return 'text-zinc-200 animate-pulse'
        case 'complete':
            return 'text-zinc-300'
        case 'error':
            return 'text-red-400'
        default:
            return 'text-zinc-600'
    }
}
</script>

<template>
    <div class="flex shrink-0 items-center gap-1.5">
        <span
            v-for="status in statuses"
            :key="status.key"
            :title="`${status.title}: ${stateLabels[status.state]}`"
            :aria-label="`${status.title}: ${stateLabels[status.state]}`"
            role="img"
            :class="stateClass(status.state)"
        >
            <component
                :is="status.icon"
                :size="16"
            />
        </span>
    </div>
</template>
