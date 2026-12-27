import { onMounted, onUnmounted, ref, watch, type WatchStopHandle } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { io, type Socket } from 'socket.io-client'
import type { FavoriteTrackProgress, MusicSnapshot } from './music'
import { getAccessToken } from './client'
import { applyMusicSnapshot, applyMusicTrack } from './music-cache'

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
    let stopEnabledWatch: WatchStopHandle | undefined

    function disconnect() {
        socket?.disconnect()
        socket = undefined
        connected.value = false
    }

    function connect() {
        if (socket) return
        const websocketUrl =
            import.meta.env.VITE_WS_URL ||
            (import.meta.env.VITE_API_URL?.startsWith('http')
                ? import.meta.env.VITE_API_URL
                : window.location.origin)
        socket = io(`${websocketUrl}/updates`, {
            transports: ['websocket'],
            auth: (callback) => callback({ token: getAccessToken() ?? '' }),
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
    }

    onMounted(() => {
        stopEnabledWatch = watch(
            () => options.enabled?.() ?? true,
            (enabled) => {
                if (enabled) connect()
                else disconnect()
            },
            { immediate: true }
        )
    })

    onUnmounted(() => {
        stopEnabledWatch?.()
        disconnect()
    })

    return { connected }
}

export function useMusicCacheRealtime(options: MusicRealtimeOptions = {}) {
    const queryClient = useQueryClient()
    return useMusicRealtime(
        {
            onSnapshot: (snapshot) => applyMusicSnapshot(queryClient, snapshot),
            onTrack: (track) => applyMusicTrack(queryClient, track),
        },
        options
    )
}
