import { computed, ref, type Component } from 'vue'
import {
    AudioLines,
    ChartScatter,
    Check,
    CircleAlert,
    Clock3,
    Download,
    FileText,
} from '@lucide/vue'
import type { FavoriteTrackProgress } from '@/shared/api'
import {
    doneStageState,
    downloadStageState,
    genreStageState,
    getTextAnalysisStatus,
    getVectorAnalysisStatus,
    textStageState,
    vectorStageState,
    type StageAction,
    type TrackStage,
} from '@/entities/track'
import {
    queryErrorMessage,
    useAdminTrackAnalysisMutation,
    useRetryAdminTrackMutation,
    useRetryTrackMutation,
    useTrackAnalysisMutation,
} from '@/shared/api'

type TrackStageView = TrackStage & { icon: Component }

export interface TrackStatusOptions {
    admin?: () => boolean
}

export function useTrackStatus(
    track: () => FavoriteTrackProgress | null,
    options: TrackStatusOptions = {}
) {
    const adminMode = computed(() => options.admin?.() ?? false)
    const analysisMutation = useTrackAnalysisMutation()
    const retryMutation = useRetryTrackMutation()
    const adminAnalysisMutation = useAdminTrackAnalysisMutation()
    const adminRetryMutation = useRetryAdminTrackMutation()
    const pendingAction = ref<string | null>(null)
    const actionError = ref('')

    const hasDownloadError = computed(() => Boolean(track()?.downloadError))
    const hasAnalysisError = computed(() => Boolean(track()?.analysisError))
    const hasTextAnalysisError = computed(() => Boolean(track()?.textAnalysisError))
    const hasVectorAnalysisError = computed(() => Boolean(track()?.vectorAnalysisError))
    const hasAudio = computed(() => Boolean(track()?.s3Key))

    const stages = computed<TrackStageView[]>(() => {
        const current = track()
        if (!current) return []
        const status = current.status
        const textStatus = getTextAnalysisStatus(current)
        const vectorStatus = getVectorAnalysisStatus(current)

        const downloadActions: StageAction[] =
            hasDownloadError.value && status === 'FAILED' ? [{ type: 'retry' }] : []

        const genreActions: StageAction[] = []
        if (hasAudio.value) {
            if (status === 'ANALYZING') {
                genreActions.push(
                    { type: 'analysis', kind: 'genre', mode: 'stop' },
                    { type: 'analysis', kind: 'genre', mode: 'reset' }
                )
            } else if (status === 'STOPPED') {
                genreActions.push({
                    type: 'analysis',
                    kind: 'genre',
                    mode: 'start',
                })
                if (current.analysisStage !== 'Не запущен') {
                    genreActions.push({
                        type: 'analysis',
                        kind: 'genre',
                        mode: 'reset',
                    })
                }
            } else if (status === 'FAILED' && hasAnalysisError.value) {
                genreActions.push(
                    { type: 'analysis', kind: 'genre', mode: 'start' },
                    { type: 'analysis', kind: 'genre', mode: 'reset' }
                )
            } else if (status === 'DOWNLOADED') {
                genreActions.push({
                    type: 'analysis',
                    kind: 'genre',
                    mode: 'start',
                })
            }
        }

        const textActions: StageAction[] = []
        if (hasAudio.value) {
            if (textStatus === 'RUNNING' || textStatus === 'QUEUED') {
                textActions.push(
                    { type: 'analysis', kind: 'text', mode: 'stop' },
                    { type: 'analysis', kind: 'text', mode: 'reset' }
                )
            } else if (textStatus === 'STOPPED') {
                textActions.push({
                    type: 'analysis',
                    kind: 'text',
                    mode: 'start',
                })
                if (current.textAnalysisStage !== 'Не запущен') {
                    textActions.push({
                        type: 'analysis',
                        kind: 'text',
                        mode: 'reset',
                    })
                }
            } else if (textStatus === 'FAILED') {
                textActions.push(
                    { type: 'analysis', kind: 'text', mode: 'start' },
                    { type: 'analysis', kind: 'text', mode: 'reset' }
                )
            } else if (textStatus === 'NOT_STARTED') {
                textActions.push({
                    type: 'analysis',
                    kind: 'text',
                    mode: 'start',
                })
            }
        }

        const vectorActions: StageAction[] = []
        if (hasAudio.value) {
            if (vectorStatus === 'RUNNING' || vectorStatus === 'QUEUED') {
                vectorActions.push(
                    { type: 'analysis', kind: 'vector', mode: 'stop' },
                    { type: 'analysis', kind: 'vector', mode: 'reset' }
                )
            } else if (vectorStatus === 'STOPPED') {
                vectorActions.push({
                    type: 'analysis',
                    kind: 'vector',
                    mode: 'start',
                })
                if (current.vectorAnalysisStage !== 'Не запущен') {
                    vectorActions.push({
                        type: 'analysis',
                        kind: 'vector',
                        mode: 'reset',
                    })
                }
            } else if (vectorStatus === 'FAILED') {
                vectorActions.push(
                    { type: 'analysis', kind: 'vector', mode: 'start' },
                    { type: 'analysis', kind: 'vector', mode: 'reset' }
                )
            } else if (vectorStatus === 'NOT_STARTED') {
                vectorActions.push({
                    type: 'analysis',
                    kind: 'vector',
                    mode: 'start',
                })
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
                        ? `Скачивание ${current.downloadProgress}%`
                        : 'Скачивание',
                state: downloadStageState(current),
                icon: hasDownloadError.value ? CircleAlert : Download,
                progress: current.downloadProgress,
                actions: downloadActions,
            },
            {
                key: 'genre',
                title:
                    status === 'ANALYZING'
                        ? `Анализ жанра ${current.analysisProgress}%`
                        : 'Анализ жанра',
                state: genreStageState(current),
                icon: hasAnalysisError.value ? CircleAlert : AudioLines,
                actions: genreActions,
            },
            {
                key: 'text',
                title:
                    textStatus === 'RUNNING' || textStatus === 'QUEUED'
                        ? `Анализ текста ${current.textAnalysisProgress ?? 0}%`
                        : 'Анализ текста',
                state: textStageState(current),
                icon: hasTextAnalysisError.value ? CircleAlert : FileText,
                actions: textActions,
            },
            {
                key: 'vector',
                title:
                    vectorStatus === 'RUNNING' || vectorStatus === 'QUEUED'
                        ? `Векторное представление ${current.vectorAnalysisProgress ?? 0}%`
                        : 'Векторное представление',
                state: vectorStageState(current),
                icon: hasVectorAnalysisError.value ? CircleAlert : ChartScatter,
                actions: vectorActions,
            },
            {
                key: 'done',
                title: 'Готово',
                state: doneStageState(current),
                icon: Check,
            },
        ]
    })

    async function runAction(action: StageAction) {
        const current = track()
        if (!current || pendingAction.value) return
        const key = action.type === 'retry' ? 'retry' : `${action.kind}-${action.mode}`
        pendingAction.value = key
        actionError.value = ''
        try {
            if (action.type === 'retry') {
                if (adminMode.value) await adminRetryMutation.mutateAsync(current.deezerId)
                else await retryMutation.mutateAsync(current.deezerId)
            } else {
                const input = {
                    deezerId: current.deezerId,
                    kind: action.kind,
                    action: action.mode,
                }
                if (adminMode.value) await adminAnalysisMutation.mutateAsync(input)
                else await analysisMutation.mutateAsync(input)
            }
        } catch (reason) {
            actionError.value = queryErrorMessage(reason, 'Не удалось изменить состояние анализа')
        } finally {
            pendingAction.value = null
        }
    }

    const errorMessage = computed(
        () =>
            track()?.downloadError ||
            track()?.analysisError ||
            track()?.textAnalysisError ||
            track()?.vectorAnalysisError ||
            ''
    )
    const genres = computed(() => (track()?.genres ?? []).slice(0, 5))

    return {
        stages,
        pendingAction,
        actionError,
        errorMessage,
        genres,
        runAction,
    }
}
