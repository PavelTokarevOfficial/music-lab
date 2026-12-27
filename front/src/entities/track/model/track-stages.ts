import type {
    AnalysisAction,
    AnalysisKind,
    FavoriteTrackProgress,
    TextAnalysisStatus,
    VectorAnalysisStatus,
} from '@/shared/api'

export type StageState = 'pending' | 'active' | 'complete' | 'error'

export type StageAction =
    { type: 'analysis'; kind: AnalysisKind; mode: AnalysisAction } | { type: 'retry' }

export interface TrackStage {
    key: string
    title: string
    state: StageState
    icon: unknown
    progress?: number
    actions?: StageAction[]
}

export function getTextAnalysisStatus(track: FavoriteTrackProgress): TextAnalysisStatus {
    return track.textAnalysisStatus ?? 'NOT_STARTED'
}

export function getVectorAnalysisStatus(
    track: FavoriteTrackProgress
): VectorAnalysisStatus {
    return track.vectorAnalysisStatus ?? 'NOT_STARTED'
}

export function downloadStageState(track: FavoriteTrackProgress): StageState {
    if (track.downloadError) return 'error'
    if (track.status === 'DOWNLOADING') return 'active'
    if (track.s3Key || ['DOWNLOADED', 'ANALYZING', 'COMPLETED', 'STOPPED'].includes(track.status)) {
        return 'complete'
    }
    return 'pending'
}

export function genreStageState(track: FavoriteTrackProgress): StageState {
    if (track.analysisError) return 'error'
    if (track.status === 'ANALYZING' && track.analysisProgress >= 100) {
        return 'complete'
    }
    if (track.status === 'ANALYZING') return 'active'
    if (track.status === 'COMPLETED') return 'complete'
    return 'pending'
}

export function textStageState(track: FavoriteTrackProgress): StageState {
    const textStatus = getTextAnalysisStatus(track)
    if (track.textAnalysisError || textStatus === 'FAILED') return 'error'
    if (textStatus === 'RUNNING' || textStatus === 'QUEUED') return 'active'
    if (textStatus === 'COMPLETED') return 'complete'
    return 'pending'
}

export function vectorStageState(track: FavoriteTrackProgress): StageState {
    const vectorStatus = getVectorAnalysisStatus(track)
    if (track.vectorAnalysisError || vectorStatus === 'FAILED') return 'error'
    if (vectorStatus === 'RUNNING' || vectorStatus === 'QUEUED') return 'active'
    if (vectorStatus === 'COMPLETED') return 'complete'
    return 'pending'
}

export function doneStageState(track: FavoriteTrackProgress): StageState {
    return track.status === 'COMPLETED' &&
        ['COMPLETED', 'FAILED', 'STOPPED', 'NOT_STARTED'].includes(getTextAnalysisStatus(track)) &&
        ['COMPLETED', 'FAILED', 'STOPPED', 'NOT_STARTED'].includes(
            getVectorAnalysisStatus(track)
        )
        ? 'complete'
        : 'pending'
}

export function traceStatus(state: StageState): 'running' | 'error' | 'pending' | undefined {
    if (state === 'active') return 'running'
    if (state === 'error' || state === 'pending') return state
    return undefined
}

export function actionKey(action: StageAction): string {
    return action.type === 'retry' ? 'retry' : `${action.kind}-${action.mode}`
}

export function actionTitle(
    action: StageAction,
    state: StageState,
    pendingAction: string | null
): string {
    if (pendingAction === actionKey(action)) return 'Выполняется…'
    if (action.type === 'retry') return 'Повторить'
    if (action.mode === 'stop') return 'Поставить на паузу'
    if (action.mode === 'reset') return 'Остановить и удалить анализ'
    return state === 'error' ? 'Повторить' : 'Запустить'
}
