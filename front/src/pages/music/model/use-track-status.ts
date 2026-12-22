import { computed, ref, type Component } from 'vue'
import { AudioLines, Check, CircleAlert, Clock3, Download } from '@lucide/vue'
import type { FavoriteTrackProgress } from '@/shared/api'
import {
    doneStageState,
    downloadStageState,
    genreStageState,
    getTextAnalysisStatus,
    textStageState,
    type StageAction,
    type TrackStage,
} from '@/entities/track'
import { retryTrack, setTrackAnalysis } from '../api/track-actions'

type TrackStageView = TrackStage & { icon: Component }

export function useTrackStatus(track: () => FavoriteTrackProgress | null) {
    const pendingAction = ref<string | null>(null)
    const actionError = ref('')

    const hasDownloadError = computed(() => Boolean(track()?.downloadError))
    const hasAnalysisError = computed(() => Boolean(track()?.analysisError))
    const hasTextAnalysisError = computed(() => Boolean(track()?.textAnalysisError))
    const hasAudio = computed(() => Boolean(track()?.s3Key))

    const stages = computed<TrackStageView[]>(() => {
        const current = track()
        if (!current) return []
        const status = current.status
        const textStatus = getTextAnalysisStatus(current)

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
                icon: hasTextAnalysisError.value ? CircleAlert : AudioLines,
                actions: textActions,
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
                await retryTrack(current.deezerId)
            } else {
                await setTrackAnalysis(current.deezerId, action.kind, action.mode)
            }
        } catch (reason) {
            actionError.value =
                reason instanceof Error ? reason.message : 'Не удалось изменить состояние анализа'
        } finally {
            pendingAction.value = null
        }
    }

    const errorMessage = computed(
        () => track()?.downloadError || track()?.analysisError || track()?.textAnalysisError || ''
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
