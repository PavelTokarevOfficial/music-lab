<script setup lang="ts">
import { computed, type Component } from 'vue'
import { AudioLines, Check, Download, FileText } from '@lucide/vue'
import type { FavoriteTrackProgress } from '@/shared/lib/music-realtime'

const props = defineProps<{
    track: FavoriteTrackProgress
}>()

type StatusState = 'pending' | 'active' | 'complete' | 'error'

interface StatusIcon {
    key: string
    title: string
    icon: Component
    state: StatusState
}

const stateLabels: Record<StatusState, string> = {
    pending: 'ожидает',
    active: 'выполняется',
    complete: 'готово',
    error: 'ошибка',
}

const textStatus = computed(
    () => props.track.textAnalysisStatus ?? 'NOT_STARTED',
)

const downloadState = computed<StatusState>(() => {
    if (props.track.downloadError) return 'error'
    if (props.track.status === 'DOWNLOADING') return 'active'
    if (
        props.track.s3Key ||
        ['DOWNLOADED', 'ANALYZING', 'COMPLETED', 'STOPPED'].includes(
            props.track.status,
        )
    ) {
        return 'complete'
    }
    return 'pending'
})

const genreState = computed<StatusState>(() => {
    if (props.track.analysisError) return 'error'
    if (
        props.track.status === 'ANALYZING' &&
        props.track.analysisProgress >= 100
    ) {
        return 'complete'
    }
    if (props.track.status === 'ANALYZING') return 'active'
    if (props.track.status === 'COMPLETED') return 'complete'
    return 'pending'
})

const textState = computed<StatusState>(() => {
    if (
        props.track.textAnalysisError ||
        textStatus.value === 'FAILED'
    ) {
        return 'error'
    }
    if (
        textStatus.value === 'RUNNING' ||
        textStatus.value === 'QUEUED'
    ) {
        return 'active'
    }
    if (textStatus.value === 'COMPLETED') return 'complete'
    return 'pending'
})

const doneState = computed<StatusState>(() =>
    props.track.status === 'COMPLETED' &&
    ['COMPLETED', 'FAILED', 'STOPPED', 'NOT_STARTED'].includes(
        textStatus.value,
    )
        ? 'complete'
        : 'pending',
)

const statuses = computed<StatusIcon[]>(() => [
    {
        key: 'download',
        title: 'Скачивание',
        icon: Download,
        state: downloadState.value,
    },
    {
        key: 'genre',
        title: 'Анализ жанра',
        icon: AudioLines,
        state: genreState.value,
    },
    {
        key: 'text',
        title: 'Анализ текста',
        icon: FileText,
        state: textState.value,
    },
    {
        key: 'done',
        title: 'Готово',
        icon: Check,
        state: doneState.value,
    },
])

function stateClass(state: StatusState): string {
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
            <component :is="status.icon" :size="16" />
        </span>
    </div>
</template>
