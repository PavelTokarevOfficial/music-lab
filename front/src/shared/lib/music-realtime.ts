import { onMounted, onUnmounted, ref } from 'vue'
import { io, type Socket } from 'socket.io-client'

export type TrackProcessingStatus =
    | 'QUEUED'
    | 'DOWNLOADING'
    | 'DOWNLOADED'
    | 'ANALYZING'
    | 'COMPLETED'
    | 'FAILED'
    | 'STOPPED'

export interface GenreProbability {
    genre: string
    probability: number
}

export interface FavoriteTrackProgress {
    id: string
    deezerId: string
    title: string
    artistName?: string | null
    albumTitle?: string | null
    albumCoverMedium?: string | null
    albumCover?: string | null
    s3Key?: string | null
    publicUrl?: string | null
    status: TrackProcessingStatus
    downloadProgress: number
    downloadError?: string | null
    analysisProgress: number
    analysisStage: string
    analysisError?: string | null
    textAnalysisStatus?: 'NOT_STARTED' | 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'STOPPED'
    textAnalysisProgress?: number
    textAnalysisStage?: string
    textAnalysisError?: string | null
    publicTextAnalysisUrl?: string | null
    genres?: GenreProbability[] | null
    processingTimeMs?: number | null
    downloadedAt?: string | null
    analyzedAt?: string | null
}

export interface QueueStats {
    total: number
    queued: number
    downloading: number
    downloaded: number
    analyzing: number
    completed: number
    failed: number
    stopped?: number
}

export interface MusicSnapshot {
    artists: Array<Record<string, unknown>>
    tracks: FavoriteTrackProgress[]
    queue: QueueStats
}

export interface MusicRealtimeHandlers {
    onSnapshot?: (snapshot: MusicSnapshot) => void
    onTrack?: (track: FavoriteTrackProgress) => void
}

export function useMusicRealtime(handlers: MusicRealtimeHandlers) {
    const connected = ref(false)
    let socket: Socket | undefined

    onMounted(() => {
        const websocketUrl =
            import.meta.env.VITE_WS_URL ||
            (import.meta.env.VITE_API_URL?.startsWith('http')
                ? import.meta.env.VITE_API_URL
                : window.location.origin)
        socket = io(`${websocketUrl}/updates`, {
            transports: ['websocket'],
        })
        socket.on('connect', () => {
            connected.value = true
        })
        socket.on('disconnect', () => {
            connected.value = false
        })
        socket.on('music-updated', (snapshot: MusicSnapshot) => {
            handlers.onSnapshot?.(snapshot)
        })
        socket.on('track-progress', (track: FavoriteTrackProgress) => {
            handlers.onTrack?.(track)
        })
        socket.emit('subscribe-music')
    })

    onUnmounted(() => {
        socket?.disconnect()
    })

    return { connected }
}
