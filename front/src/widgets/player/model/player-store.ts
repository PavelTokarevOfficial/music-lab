import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { TrackArtist } from '@/shared/api'

export interface PlayerTrack {
    deezerId: string
    title: string
    artistName?: string | null
    artists?: TrackArtist[] | null
    albumCoverMedium?: string | null
    albumCover?: string | null
    publicUrl?: string | null
    isPreview?: boolean
}

export const usePlayerStore = defineStore('player', () => {
    const currentTrack = ref<PlayerTrack | null>(null)
    const queue = ref<PlayerTrack[]>([])
    const currentIndex = ref(-1)
    const isPlaying = ref(false)
    const isLoading = ref(false)
    const currentTime = ref(0)
    const duration = ref(0)
    const volume = ref(1)
    const muted = ref(false)
    const error = ref('')

    const source = computed(() => currentTrack.value?.publicUrl ?? '')
    const hasTrack = computed(() => currentTrack.value !== null)
    const hasPrevious = computed(() => currentIndex.value > 0)
    const hasNext = computed(
        () => currentIndex.value >= 0 && currentIndex.value < queue.value.length - 1
    )

    function startTrack(track: PlayerTrack, autoPlay = true) {
        currentTrack.value = track
        currentTime.value = 0
        duration.value = 0
        error.value = ''
        isLoading.value = autoPlay
        isPlaying.value = autoPlay
    }

    function playFromQueue(tracks: PlayerTrack[], track: PlayerTrack) {
        if (!track.publicUrl) {
            error.value = 'Трек ещё не готов к воспроизведению'
            return
        }

        const playable = tracks.filter((item) => Boolean(item.publicUrl))
        const index = playable.findIndex((item) => item.deezerId === track.deezerId)

        if (index >= 0) {
            queue.value = playable
            currentIndex.value = index
        } else {
            queue.value = [track]
            currentIndex.value = 0
        }

        if (currentTrack.value?.deezerId === track.deezerId) {
            currentTrack.value = track
            error.value = ''
            isLoading.value = false
            isPlaying.value = true
            return
        }

        startTrack(track)
    }

    function playAt(index: number) {
        const track = queue.value[index]
        if (!track) return

        currentIndex.value = index
        if (currentTrack.value?.deezerId === track.deezerId) {
            error.value = ''
            isPlaying.value = true
            return
        }
        startTrack(track)
    }

    function next(): boolean {
        if (!hasNext.value) return false
        currentIndex.value += 1
        startTrack(queue.value[currentIndex.value])
        return true
    }

    function previous() {
        if (!hasPrevious.value) return
        currentIndex.value -= 1
        startTrack(queue.value[currentIndex.value])
    }

    function removeFromQueue(deezerId: string) {
        const index = queue.value.findIndex((item) => item.deezerId === deezerId)
        if (index < 0) return

        const wasCurrent = index === currentIndex.value
        const wasPlaying = isPlaying.value
        const nextQueue = [...queue.value]
        nextQueue.splice(index, 1)
        queue.value = nextQueue

        if (!nextQueue.length) {
            clearQueue()
            return
        }

        if (index < currentIndex.value) {
            currentIndex.value -= 1
            return
        }

        if (wasCurrent) {
            const nextIndex = Math.min(index, nextQueue.length - 1)
            currentIndex.value = nextIndex
            startTrack(nextQueue[nextIndex], wasPlaying)
        }
    }

    function clearQueue() {
        queue.value = []
        currentIndex.value = -1
        currentTrack.value = null
        isPlaying.value = false
        isLoading.value = false
        currentTime.value = 0
        duration.value = 0
        error.value = ''
    }

    function toggle() {
        if (!currentTrack.value?.publicUrl) return
        error.value = ''
        if (isPlaying.value) {
            isPlaying.value = false
            isLoading.value = false
        } else {
            isPlaying.value = true
        }
    }

    function setCurrentTime(value: number) {
        currentTime.value = Number.isFinite(value) ? Math.max(0, value) : 0
    }

    function setDuration(value: number) {
        duration.value = Number.isFinite(value) ? Math.max(0, value) : 0
    }

    function setVolume(value: number) {
        const next = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
        volume.value = next
        if (next > 0) muted.value = false
    }

    function toggleMute() {
        muted.value = !muted.value
    }

    function setLoading(value: boolean) {
        isLoading.value = value
    }

    function setError(message: string) {
        error.value = message
        isLoading.value = false
        if (message) isPlaying.value = false
    }

    function finish() {
        isPlaying.value = false
        isLoading.value = false
        currentTime.value = 0
    }

    return {
        currentTrack,
        queue,
        currentIndex,
        isPlaying,
        isLoading,
        currentTime,
        duration,
        volume,
        muted,
        error,
        source,
        hasTrack,
        hasPrevious,
        hasNext,
        playFromQueue,
        playAt,
        next,
        previous,
        removeFromQueue,
        clearQueue,
        toggle,
        setCurrentTime,
        setDuration,
        setVolume,
        toggleMute,
        setLoading,
        setError,
        finish,
    }
})
