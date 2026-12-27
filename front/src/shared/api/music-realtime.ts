import { onMounted, onUnmounted, ref } from 'vue'
import { io, type Socket } from 'socket.io-client'
import type { FavoriteTrackProgress, MusicSnapshot } from './music'
import { getAccessToken } from './client'

export interface MusicRealtimeHandlers {
    onSnapshot?: (snapshot: MusicSnapshot) => void
    onTrack?: (track: FavoriteTrackProgress) => void
}

export interface MusicRealtimeOptions {
    enabled?: () => boolean
}

export function useMusicRealtime(
    handlers: MusicRealtimeHandlers,
    options: MusicRealtimeOptions = {}
) {
    const connected = ref(false)
    let socket: Socket | undefined

    onMounted(() => {
        if (!(options.enabled?.() ?? true)) return
        const websocketUrl =
            import.meta.env.VITE_WS_URL ||
            (import.meta.env.VITE_API_URL?.startsWith('http')
                ? import.meta.env.VITE_API_URL
                : window.location.origin)
        socket = io(`${websocketUrl}/updates`, {
            transports: ['websocket'],
            auth: { token: getAccessToken() ?? '' },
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
