<script setup lang="ts">
import { computed } from 'vue'
import {
    AudioLines,
    Check,
    CircleAlert,
    Clock3,
    Download,
    LoaderCircle,
} from '@lucide/vue'
import { Badge } from '@/shared/ui/badge'
import {
    Trace,
    TraceIcon,
    TraceLine,
    TraceTitle,
} from '@/shared/ui/trace'
import type { FavoriteTrackProgress } from '@/shared/lib/music-realtime'

const props = defineProps<{
    track: FavoriteTrackProgress
}>()

const hasDownloadError = computed(() => Boolean(props.track.downloadError))
const hasAnalysisError = computed(() => Boolean(props.track.analysisError))
const hasTextAnalysisError = computed(() => Boolean(props.track.textAnalysisError))

type StageState = 'active' | 'complete' | 'error' | 'pending'

const stages = computed<Array<{
    title: string
    state: StageState
    icon: unknown
    progress?: number
}>>(() => {
    const status = props.track.status
    const downloadComplete = ['DOWNLOADED', 'ANALYZING', 'COMPLETED'].includes(status)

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
            progress: props.track.analysisProgress,
        },
        {
            title:
                props.track.textAnalysisStatus === 'RUNNING' ||
                props.track.textAnalysisStatus === 'QUEUED'
                    ? `Анализ текста ${props.track.textAnalysisProgress ?? 0}%`
                    : 'Анализ текста',
            state: hasTextAnalysisError.value
                ? 'error'
                : props.track.textAnalysisStatus === 'RUNNING'
                  ? 'active'
                  : props.track.textAnalysisStatus === 'COMPLETED'
                    ? 'complete'
                    : props.track.textAnalysisStatus === 'QUEUED'
                      ? 'active'
                      : 'pending',
            icon: hasTextAnalysisError.value ? CircleAlert : AudioLines,
            progress: props.track.textAnalysisProgress ?? 0,
        },
        {
            title: 'Готово',
            state:
                status === 'COMPLETED' &&
                (props.track.textAnalysisStatus === 'COMPLETED' ||
                    props.track.textAnalysisStatus === 'FAILED')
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
