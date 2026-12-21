const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'

export type AnalysisKind = 'genre' | 'text'
export type AnalysisAction = 'start' | 'stop' | 'reset'

async function post(path: string): Promise<unknown> {
    const response = await fetch(`${apiUrl}${path}`, { method: 'POST' })
    if (!response.ok) {
        const details = await response.text().catch(() => '')
        let message = details || `HTTP ${response.status}`
        try {
            const parsed = JSON.parse(details) as { message?: string | string[] }
            if (parsed.message) {
                message = Array.isArray(parsed.message)
                    ? parsed.message.join(', ')
                    : parsed.message
            }
        } catch {
            // Keep raw response text.
        }
        throw new Error(message)
    }
    const text = await response.text()
    return text ? JSON.parse(text) : null
}

export async function setTrackAnalysis(
    deezerId: string,
    kind: AnalysisKind,
    action: AnalysisAction,
): Promise<void> {
    await post(
        `/music/favorites/tracks/${encodeURIComponent(deezerId)}/analysis/${kind}/${action}`,
    )
}

export async function retryTrack(deezerId: string): Promise<void> {
    await post(
        `/music/favorites/tracks/${encodeURIComponent(deezerId)}/retry`,
    )
}
