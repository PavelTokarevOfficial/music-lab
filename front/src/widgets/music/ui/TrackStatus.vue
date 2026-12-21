<script setup lang="ts">
import { computed, ref } from 'vue'
import {
    AudioLines,
    Check,
    CircleAlert,
    Clock3,
    Download,
    LoaderCircle,
    Play,
    Square,
} from '@lucide/vue'
import { Badge } from '@/shared/ui/badge'
import {
    Trace,
    TraceIcon,
    TraceLine,
    TraceTitle,
} from '@/shared/ui/trace'
import {
    setTrackAnalysis,
    type AnalysisAction,
    type AnalysisKind,
} from '@/shared/lib/music-analysis'
import type { FavoriteTrackProgress } from '@/shared/lib/music-realtime'

const props = defineProps<{
    track: FavoriteTrackProgress
}>()

const hasDownloadError = computed(() => Boolean(props.track.downloadError))
const hasAnalysisError = computed(() => Boolean(props.track.analysisError))
const hasTextAnalysisError = computed(() => Boolean(props.track.textAnalysisError))
const pendingAction = ref<string | null>(null)
const actionError = ref('')

type StageState = 'active' | 'complete' | 'error' | 'pending'

interface StageAction {
    kind: AnalysisKind
    mode: AnalysisAction
}

const stages = computed<Array<{
    title: string
    state: StageState
    icon: unknown
    progress?: number
    action?: StageAction
}>>(() => {
    const status = props.track.status
    const textStatus = props.track.textAnalysisStatus ?? 'NOT_STARTED'
    const downloadComplete = ['DOWNLOADED', 'ANALYZING', 'COMPLETED', 'STOPPED'].includes(status)

    return [
        {
            title: 'Очередь',
            state: status === 'QUEUED' ? 'active' : 'complete',
            icon: Clock3,
        },
        {
            title:
                status === 'DOWNLOADING'
                    ? `Скачивание ${props.track.downloadProgress}%`
                    : 'Скачивание',
            state: hasDownloadError.value
                ? 'error'
                : status === 'DOWNLOADING'
                  ? 'active'
                  : downloadComplete
                    ? 'complete'
                    : 'pending',
            icon: hasDownloadError.value ? CircleAlert : Download,
            progress: props.track.downloadProgress,
        },
        {
            title:
                status === 'ANALYZING'
                    ? `Анализ жанра ${props.track.analysisProgress}%`
                    : status === 'STOPPED'
                      ? 'Анализ жанра остановлен'
                      : 'Анализ жанра',
            state: hasAnalysisError.value
                ? 'error'
                : status === 'ANALYZING' && props.track.analysisProgress >= 100
                  ? 'complete'
                  : status === 'ANALYZING'
                    ? 'active'
                  : status === 'COMPLETED'
                    ? 'complete'
                    : 'pending',
            icon: hasAnalysisError.value ? CircleAlert : AudioLines,
            action:
                status === 'ANALYZING'
                    ? { kind: 'genre', mode: 'stop' }
                    : status === 'STOPPED'
                      ? { kind: 'genre', mode: 'start' }
                      : undefined,
        },
        {
            title:
                textStatus === 'RUNNING' || textStatus === 'QUEUED'
                    ? `Анализ текста ${props.track.textAnalysisProgress ?? 0}%`
                    : textStatus === 'STOPPED'
                      ? 'Анализ текста остановлен'
                      : 'Анализ текста',
            state: hasTextAnalysisError.value
                ? 'error'
                : textStatus === 'RUNNING'
                  ? 'active'
                  : textStatus === 'COMPLETED'
                    ? 'complete'
                    : textStatus === 'QUEUED'
                      ? 'active'
                      : 'pending',
            icon: hasTextAnalysisError.value ? CircleAlert : AudioLines,
            action:
                textStatus === 'RUNNING' || textStatus === 'QUEUED'
                    ? { kind: 'text', mode: 'stop' }
                    : ['STOPPED', 'FAILED', 'NOT_STARTED'].includes(textStatus)
                      ? { kind: 'text', mode: 'start' }
                      : undefined,
        },
        {
            title: 'Готово',
            state:
                status === 'COMPLETED' &&
                ['COMPLETED', 'FAILED', 'STOPPED', 'NOT_STARTED'].includes(textStatus)
                    ? 'complete'
                    : 'pending',
            icon: Check,
        },
    ]
})

function traceStatus(state: StageState): 'running' | 'error' | 'pending' | undefined {
    if (state === 'active') return 'running'
    if (state === 'error' || state === 'pending') return state
    return undefined
}

function actionKey(action: StageAction): string {
    return `${action.kind}-${action.mode}`
}

function actionTitle(action: StageAction): string {
    if (pendingAction.value === actionKey(action)) return 'Выполняется…'
    return action.mode === 'stop' ? 'Остановить' : 'Запустить'
}

async function runAction(action: StageAction) {
    if (pendingAction.value) return
    const key = actionKey(action)
    pendingAction.value = key
    actionError.value = ''
    try {
        await setTrackAnalysis(props.track.deezerId, action.kind, action.mode)
    } catch (reason) {
        actionError.value = reason instanceof Error
            ? reason.message
            : 'Не удалось изменить состояние анализа'
    } finally {
        pendingAction.value = null
    }
}

const errorMessage = computed(() =>
    props.track.downloadError ||
    props.track.analysisError ||
    props.track.textAnalysisError ||
    '',
)
const topGenres = computed(() => (props.track.genres ?? []).slice(0, 5))
</script>

<template>
    <div class="mb-10">
        <Trace class="gap-1">
            <div v-for="stage in stages" :key="stage.title" class="min-w-0">
                <TraceLine
                    :status="traceStatus(stage.state)"
                    :class="stage.state === 'active' ? 'w-full text-violet-400 [&_[data-slot=trace-icon]]:text-violet-400' : 'w-full'"
                >
                    <TraceIcon>
                        <LoaderCircle v-if="stage.state === 'active'" :size="16" class="animate-spin" />
                        <component v-else :is="stage.icon" :size="16" />
                    </TraceIcon>
                    <TraceTitle>{{ stage.title }}</TraceTitle>
                    <button
                        v-if="stage.action"
                        @click="runAction(stage.action)"
                        :disabled="pendingAction !== null"
                        :title="actionTitle(stage.action)"
                        :aria-label="actionTitle(stage.action)"
                        class="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-slate-700 text-slate-200 transition-colors hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        <LoaderCircle
                            v-if="pendingAction === actionKey(stage.action)"
                            :size="10"
                            class="animate-spin"
                        />
                        <Play
                            v-else-if="stage.action.mode === 'start'"
                            :size="9"
                            fill="currentColor"
                        />
                        <Square v-else :size="8" fill="currentColor" />
                    </button>
                </TraceLine>
                <div
                    v-if="stage.state === 'active' && stage.progress != null"
                    class="ml-5 mt-1.5 h-1 overflow-hidden rounded-full bg-slate-800"
                >
                    <div
                        class="h-full rounded-full bg-violet-500 transition-all duration-500"
                        :style="{ width: `${Math.max(0, Math.min(100, stage.progress))}%` }"
                    />
                </div>
            </div>
        </Trace>

        <p v-if="errorMessage" class="mt-3 rounded-lg bg-red-950/60 px-2.5 py-2 text-xs text-red-300">
            {{ errorMessage }}
        </p>
        <p v-if="actionError" class="mt-2 rounded-lg bg-red-950/60 px-2.5 py-2 text-xs text-red-300">
            {{ actionError }}
        </p>
        <div v-if="topGenres.length" class="mt-3 flex flex-wrap gap-1.5">
            <Badge
                v-for="(item, index) in topGenres"
                :key="item.genre"
                :class="index < 3 ? 'bg-violet-600 text-white' : 'bg-slate-800 text-slate-200'"
            >
                {{ item.genre }} · {{ (item.probability * 100).toFixed(1) }}%
            </Badge>
        </div>
    </div>
</template>
