import { onBeforeUnmount, watch, type Ref } from 'vue'
import { usePlayerStore } from './player-store'

export function usePlayerAudio(audioRef: Ref<HTMLAudioElement | null>) {
    const player = usePlayerStore()
    let playbackAttempt = 0

    function syncVolume() {
        const audio = audioRef.value
        if (!audio) return
        audio.volume = player.volume
        audio.muted = player.muted
    }

    async function startPlayback() {
        const audio = audioRef.value
        const src = player.source
        if (!audio || !src) return

        const attempt = ++playbackAttempt
        syncVolume()
        player.setError('')
        player.setLoading(true)

        try {
            await audio.play()
        } catch (error) {
            if (attempt !== playbackAttempt || src !== player.source) return
            if (error instanceof DOMException && error.name === 'AbortError') return
            player.setError('Не удалось воспроизвести трек')
        }
    }

    watch(
        () => player.source,
        (src) => {
            const audio = audioRef.value
            if (!audio) return

            playbackAttempt += 1
            audio.pause()
            if (!src) {
                audio.removeAttribute('src')
                audio.load()
                player.setLoading(false)
                return
            }

            audio.src = src
            audio.load()
            audio.currentTime = 0
            syncVolume()
            if (player.isPlaying) void startPlayback()
        }
    )

    watch([() => player.volume, () => player.muted], syncVolume)

    watch(
        () => player.isPlaying,
        (playing) => {
            const audio = audioRef.value
            if (!audio || !player.source) return

            if (playing) {
                if (audio.paused) void startPlayback()
            } else {
                audio.pause()
            }
        }
    )

    function syncDuration() {
        const audio = audioRef.value
        if (!audio) return
        player.setDuration(audio.duration)
    }

    function onTimeUpdate() {
        const audio = audioRef.value
        if (!audio) return
        player.setCurrentTime(audio.currentTime)
    }

    function onCanPlay() {
        player.setLoading(false)
    }

    function onWaiting() {
        if (player.isPlaying) player.setLoading(true)
    }

    function onPlaying() {
        player.setLoading(false)
    }

    function onEnded() {
        if (player.next()) return
        const audio = audioRef.value
        if (audio) audio.currentTime = 0
        player.finish()
    }

    function onError() {
        if (!player.source) return
        player.setError('Не удалось воспроизвести трек')
    }

    function seek(time: number) {
        const audio = audioRef.value
        if (audio && Number.isFinite(audio.duration)) {
            audio.currentTime = time
        }
        player.setCurrentTime(time)
    }

    onBeforeUnmount(() => {
        playbackAttempt += 1
        audioRef.value?.pause()
    })

    return {
        syncDuration,
        onTimeUpdate,
        onCanPlay,
        onWaiting,
        onPlaying,
        onEnded,
        onError,
        seek,
    }
}
