import { onMounted, onUnmounted, ref } from 'vue'
import { io, type Socket } from 'socket.io-client'
import type { FavoriteTrackProgress, MusicSnapshot } from './music'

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
