<script setup lang="ts">
import { computed, ref } from 'vue'
import {
    AudioLines,
    Check,
    CircleAlert,
    Clock3,
    Download,
    LoaderCircle,
    Pause,
    Play,
    RotateCcw,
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
    retryTrack,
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
const hasAudio = computed(() => Boolean(props.track.s3Key))
const pendingAction = ref<string | null>(null)
const actionError = ref('')

type StageState = 'active' | 'complete' | 'error' | 'pending'

type StageAction =
    | { type: 'analysis'; kind: AnalysisKind; mode: AnalysisAction }
    | { type: 'retry' }

const stages = computed<Array<{
    key: string
    title: string
    state: StageState
    icon: unknown
    progress?: number
    actions?: StageAction[]
}>>(() => {
    const status = props.track.status
    const textStatus = props.track.textAnalysisStatus ?? 'NOT_STARTED'
    const downloadComplete =
        hasAudio.value ||
        ['DOWNLOADED', 'ANALYZING', 'COMPLETED', 'STOPPED'].includes(status)

    const downloadActions: StageAction[] =
        hasDownloadError.value && status === 'FAILED'
            ? [{ type: 'retry' }]
            : []

    const genreActions: StageAction[] = []
    if (hasAudio.value) {
        if (status === 'ANALYZING') {
            genreActions.push(
                { type: 'analysis', kind: 'genre', mode: 'stop' },
                { type: 'analysis', kind: 'genre', mode: 'reset' },
            )
        } else if (status === 'STOPPED') {
            genreActions.push({ type: 'analysis', kind: 'genre', mode: 'start' })
            if (props.track.analysisStage !== 'Не запущен') {
                genreActions.push({
                    type: 'analysis',
                    kind: 'genre',
                    mode: 'reset',
                })
            }
        } else if (status === 'FAILED' && hasAnalysisError.value) {
            genreActions.push(
                { type: 'analysis', kind: 'genre', mode: 'start' },
                { type: 'analysis', kind: 'genre', mode: 'reset' },
            )
        } else if (status === 'DOWNLOADED') {
            genreActions.push({ type: 'analysis', kind: 'genre', mode: 'start' })
        }
    }

    const textActions: StageAction[] = []
    if (hasAudio.value) {
        if (textStatus === 'RUNNING' || textStatus === 'QUEUED') {
            textActions.push(
                { type: 'analysis', kind: 'text', mode: 'stop' },
                { type: 'analysis', kind: 'text', mode: 'reset' },
            )
        } else if (textStatus === 'STOPPED') {
            textActions.push({ type: 'analysis', kind: 'text', mode: 'start' })
            if (props.track.textAnalysisStage !== 'Не запущен') {
                textActions.push({
                    type: 'analysis',
                    kind: 'text',
                    mode: 'reset',
                })
            }
        } else if (textStatus === 'FAILED') {
            textActions.push(
                { type: 'analysis', kind: 'text', mode: 'start' },
                { type: 'analysis', kind: 'text', mode: 'reset' },
            )
        } else if (textStatus === 'NOT_STARTED') {
            textActions.push({ type: 'analysis', kind: 'text', mode: 'start' })
        }
    }

    return [
        {
            key: 'queue',
            title: 'Очередь',
            state: status === 'QUEUED' ? 'active' : 'complete',
            icon: Clock3,
        },
        {
            key: 'download',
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
            actions: downloadActions,
        },
        {
            key: 'genre',
            title:
                status === 'ANALYZING'
                    ? `Анализ жанра ${props.track.analysisProgress}%`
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
            actions: genreActions,
        },
        {
            key: 'text',
            title:
                textStatus === 'RUNNING' || textStatus === 'QUEUED'
                    ? `Анализ текста ${props.track.textAnalysisProgress ?? 0}%`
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
            actions: textActions,
        },
        {
            key: 'done',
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
    return action.type === 'retry'
        ? 'retry'
        : `${action.kind}-${action.mode}`
}

function actionTitle(action: StageAction, state: StageState): string {
    if (pendingAction.value === actionKey(action)) return 'Выполняется…'
    if (action.type === 'retry') return 'Повторить'
    if (action.mode === 'stop') return 'Поставить на паузу'
    if (action.mode === 'reset') return 'Остановить и удалить анализ'
    return state === 'error' ? 'Повторить' : 'Запустить'
}

async function runAction(action: StageAction) {
    if (pendingAction.value) return
    const key = actionKey(action)
    pendingAction.value = key
    actionError.value = ''
    try {
        if (action.type === 'retry') {
            await retryTrack(props.track.deezerId)
        } else {
            await setTrackAnalysis(props.track.deezerId, action.kind, action.mode)
        }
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
            <div v-for="stage in stages" :key="stage.key" class="min-w-0">
                <TraceLine
                    :status="traceStatus(stage.state)"
                    :class="[
                        'gap-2.5 text-base',
                        stage.state === 'active'
                            ? 'w-full text-violet-400 [&_[data-slot=trace-icon]]:text-violet-400'
                            : 'w-full',
                    ]"
                >
                    <TraceIcon class="size-5">
                        <LoaderCircle
                            v-if="stage.state === 'active'"
                            :size="20"
                            class="size-5 animate-spin"
                        />
                        <component
                            v-else
                            :is="stage.icon"
                            :size="20"
                            class="size-5"
                        />
                    </TraceIcon>
                    <TraceTitle>{{ stage.title }}</TraceTitle>
                    <button
                        v-for="action in stage.actions"
                        :key="actionKey(action)"
                        @click="runAction(action)"
                        :disabled="pendingAction !== null"
                        :title="actionTitle(action, stage.state)"
                        :aria-label="actionTitle(action, stage.state)"
                        class="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-700 text-slate-200 transition-colors hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        <LoaderCircle
                            v-if="pendingAction === actionKey(action)"
                            :size="12"
                            class="animate-spin"
                        />
                        <Pause
                            v-else-if="action.type === 'analysis' && action.mode === 'stop'"
                            :size="11"
                            fill="currentColor"
                        />
                        <Square
                            v-else-if="action.type === 'analysis' && action.mode === 'reset'"
                            :size="10"
                            fill="currentColor"
                        />
                        <RotateCcw
                            v-else-if="action.type === 'retry' || stage.state === 'error'"
                            :size="11"
                        />
                        <Play v-else :size="11" fill="currentColor" />
                    </button>
                </TraceLine>
                <div
                    v-if="stage.state === 'active' && stage.progress != null"
                    class="ml-7 mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800"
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
