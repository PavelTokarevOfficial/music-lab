import { request, type AnalysisAction, type AnalysisKind } from '@/shared/api'

export async function setTrackAnalysis(
    deezerId: string,
    kind: AnalysisKind,
    action: AnalysisAction
): Promise<void> {
    await request<unknown>(
        `/music/favorites/tracks/${encodeURIComponent(deezerId)}/analysis/${kind}/${action}`,
        { method: 'POST' }
    )
}

export async function retryTrack(deezerId: string): Promise<void> {
    await request<unknown>(`/music/favorites/tracks/${encodeURIComponent(deezerId)}/retry`, {
        method: 'POST',
    })
}
