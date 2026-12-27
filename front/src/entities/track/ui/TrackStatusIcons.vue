<script setup lang="ts">
import { computed, type Component } from 'vue'
import {
    AudioLines,
    ChartScatter,
    Check,
    Download,
    FileText,
    LoaderCircle,
} from '@lucide/vue'
import type { AnalysisKind, FavoriteTrackProgress } from '@/shared/api'
import {
    doneStageState,
    downloadStageState,
    genreStageState,
    textStageState,
    vectorStageState,
    type StageState,
} from '../model/track-stages'

const props = withDefaults(
    defineProps<{
        track: FavoriteTrackProgress
        pendingActionKey?: string | null
    }>(),
    {
        pendingActionKey: null,
    }
)

const emit = defineEmits<{
    startAnalysis: [kind: AnalysisKind]
    retry: []
}>()

interface StatusIcon {
    key: string
    title: string
    icon: Component
    state: StageState
    analysisKind?: AnalysisKind
    retry?: boolean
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
        retry: true,
    },
    {
        key: 'genre',
        title: 'Анализ жанра',
        icon: AudioLines,
        state: genreStageState(props.track),
        analysisKind: 'genre',
    },
    {
        key: 'text',
        title: 'Анализ текста',
        icon: FileText,
        state: textStageState(props.track),
        analysisKind: 'text',
    },
    {
        key: 'vector',
        title: 'Векторное представление',
        icon: ChartScatter,
        state: vectorStageState(props.track),
        analysisKind: 'vector',
    },
    {
        key: 'done',
        title: 'Готово',
        icon: Check,
        state: doneStageState(props.track),
    },
])

function statusKey(status: StatusIcon): string {
    return `${props.track.deezerId}:${status.key}`
}

function canRetry(status: StatusIcon): boolean {
    return Boolean(
        status.retry &&
            status.state === 'error' &&
            props.track.status === 'FAILED' &&
            props.track.downloadError
    )
}

function canStart(status: StatusIcon): boolean {
    if (!status.analysisKind || !props.track.s3Key) return false
    return status.state === 'pending' || status.state === 'error'
}

function canActivate(status: StatusIcon): boolean {
    return canRetry(status) || canStart(status)
}

function isPending(status: StatusIcon): boolean {
    return props.pendingActionKey === statusKey(status)
}

function statusTitle(status: StatusIcon): string {
    if (isPending(status)) {
        return status.retry ? `${status.title}: повтор…` : `${status.title}: запуск…`
    }
    if (canRetry(status)) return `Повторить: ${status.title.toLowerCase()}`
    if (canStart(status)) {
        return status.state === 'error'
            ? `Повторить: ${status.title.toLowerCase()}`
            : `Запустить: ${status.title.toLowerCase()}`
    }
    return `${status.title}: ${stateLabels[status.state]}`
}

function stateClass(status: StatusIcon): string {
    switch (status.state) {
        case 'active':
            return 'text-zinc-200 animate-pulse'
        case 'complete':
            return 'text-zinc-300'
        case 'error':
            return 'text-red-400'
        default:
            return canActivate(status) ? 'text-zinc-500' : 'text-zinc-600'
    }
}

function activate(status: StatusIcon) {
    if (canRetry(status)) {
        emit('retry')
        return
    }
    if (canStart(status) && status.analysisKind) {
        emit('startAnalysis', status.analysisKind)
    }
}
</script>

<template>
    <div class="flex shrink-0 items-center gap-1.5">
        <template
            v-for="status in statuses"
            :key="status.key"
        >
            <button
                v-if="canActivate(status)"
                type="button"
                :disabled="pendingActionKey !== null"
                :title="statusTitle(status)"
                :aria-label="statusTitle(status)"
                :class="[
                    'inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-zinc-700/70 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-wait disabled:opacity-60',
                    stateClass(status),
                ]"
                @click="activate(status)"
            >
                <LoaderCircle
                    v-if="isPending(status)"
                    :size="16"
                    class="animate-spin"
                />
                <component
                    v-else
                    :is="status.icon"
                    :size="16"
                />
            </button>
            <span
                v-else
                :title="statusTitle(status)"
                :aria-label="statusTitle(status)"
                role="img"
                :class="[
                    'inline-flex size-5 shrink-0 items-center justify-center',
                    stateClass(status),
                ]"
            >
                <component
                    :is="status.icon"
                    :size="16"
                />
            </span>
        </template>
    </div>
</template>
