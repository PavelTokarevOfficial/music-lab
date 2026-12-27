<script setup lang="ts">
import { formatTrackArtists } from '@/entities/track'
import { computed, onBeforeUnmount, ref } from 'vue'
import {
    LoaderCircle,
    Music2,
    Pause,
    Play,
    SkipBack,
    SkipForward,
    Volume2,
    VolumeX,
} from '@lucide/vue'
import { usePlayerStore } from '../model/player-store'
import PlayerQueueDialog from './PlayerQueueDialog.vue'

const emit = defineEmits<{
    seek: [time: number]
}>()

const player = usePlayerStore()

const cover = computed(
    () => player.currentTrack?.albumCoverMedium || player.currentTrack?.albumCover || ''
)

const progressPercent = computed(() => {
    if (!player.duration) return 0
    return Math.min(100, Math.max(0, (player.currentTime / player.duration) * 100))
})

function formatTime(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
    const total = Math.floor(seconds)
    const minutes = Math.floor(total / 60)
    const rest = total % 60
    return `${minutes}:${rest.toString().padStart(2, '0')}`
}

function onSeekInput(event: Event) {
    const value = Number((event.target as HTMLInputElement).value)
    if (Number.isFinite(value)) emit('seek', value)
}

function onVolumeInput(event: Event) {
    const value = Number((event.target as HTMLInputElement).value)
    if (Number.isFinite(value)) player.setVolume(value)
}

const volumeOpen = ref(false)
let volumeCloseTimer: ReturnType<typeof setTimeout> | undefined

function openVolume() {
    if (volumeCloseTimer) clearTimeout(volumeCloseTimer)
    volumeOpen.value = true
}

function scheduleCloseVolume() {
    if (volumeCloseTimer) clearTimeout(volumeCloseTimer)
    volumeCloseTimer = setTimeout(() => {
        volumeOpen.value = false
    }, 150)
}

onBeforeUnmount(() => {
    if (volumeCloseTimer) clearTimeout(volumeCloseTimer)
})
</script>

<template>
    <div
        v-if="player.currentTrack"
        class="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"
    >
        <div
            class="group/player pointer-events-auto relative grid w-full max-w-6xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-white/5 bg-zinc-900/50 p-2 backdrop-blur-sm sm:gap-5"
        >
            <div class="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                <div
                    aria-hidden="true"
                    class="h-full bg-amber-400/15 transition-[width] duration-200 ease-linear"
                    :style="{ width: `${progressPercent}%` }"
                />

                <div
                    class="pointer-events-none absolute inset-x-0 top-0 z-20 h-1.5 opacity-0 transition-opacity duration-200 group-hover/player:pointer-events-auto group-hover/player:opacity-100"
                >
                    <div class="pointer-events-none h-1 w-full bg-white/10" />
                    <div
                        class="pointer-events-none absolute left-0 top-0 h-1 bg-amber-500"
                        :style="{ width: `${progressPercent}%` }"
                    />
                    <input
                        type="range"
                        min="0"
                        :max="player.duration || 0"
                        step="0.1"
                        :value="player.currentTime"
                        :disabled="!player.duration"
                        @input="onSeekInput"
                        aria-label="Позиция воспроизведения"
                        class="absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent opacity-0 disabled:cursor-default"
                    />
                </div>
            </div>

            <div class="relative z-10 flex min-w-0 items-center gap-3">
                <img
                    v-if="cover"
                    :src="cover"
                    :alt="player.currentTrack.title"
                    class="h-12 w-12 shrink-0 rounded-lg object-cover"
                />
                <div
                    v-else
                    class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-zinc-500"
                >
                    <Music2 :size="20" />
                </div>
                <div class="min-w-0">
                    <RouterLink
                        v-if="!player.currentTrack.isPreview"
                        :to="`/music/tracks/${player.currentTrack.deezerId}`"
                        class="block truncate text-sm font-semibold hover:underline"
                    >
                        {{ player.currentTrack.title }}
                    </RouterLink>
                    <span
                        v-else
                        class="block truncate text-sm font-semibold"
                    >
                        {{ player.currentTrack.title }}
                    </span>
                    <p class="truncate text-xs text-zinc-400">
                        {{ formatTrackArtists(player.currentTrack) || 'Неизвестный исполнитель'
                        }}<span v-if="player.currentTrack.isPreview"> · предпросмотр</span>
                    </p>
                    <p
                        v-if="player.error"
                        class="truncate text-xs text-red-300"
                    >
                        {{ player.error }}
                    </p>
                </div>
            </div>

            <div class="relative z-10 flex items-center justify-center gap-1">
                <button
                    type="button"
                    @click="player.previous"
                    :disabled="!player.hasPrevious"
                    aria-label="Предыдущий трек"
                    class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                >
                    <SkipBack
                        :size="18"
                        fill="currentColor"
                    />
                </button>

                <button
                    type="button"
                    @click="player.toggle"
                    :aria-label="player.isPlaying ? 'Пауза' : 'Воспроизвести'"
                    class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500 text-zinc-950 transition-colors hover:bg-amber-400"
                >
                    <LoaderCircle
                        v-if="player.isLoading && player.isPlaying"
                        :size="20"
                        class="animate-spin"
                    />
                    <Pause
                        v-else-if="player.isPlaying"
                        :size="18"
                        fill="currentColor"
                    />
                    <Play
                        v-else
                        :size="18"
                        fill="currentColor"
                        class="translate-x-px"
                    />
                </button>

                <button
                    type="button"
                    @click="player.next"
                    :disabled="!player.hasNext"
                    aria-label="Следующий трек"
                    class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                >
                    <SkipForward
                        :size="18"
                        fill="currentColor"
                    />
                </button>

                <span
                    class="absolute left-full ml-3 hidden whitespace-nowrap text-xs tabular-nums text-zinc-400 md:inline"
                >
                    {{ formatTime(player.currentTime) }} / {{ formatTime(player.duration) }}
                </span>
            </div>

            <div class="relative z-30 flex items-center justify-end gap-1">
                <PlayerQueueDialog />

                <div
                    class="relative"
                    @mouseenter="openVolume"
                    @mouseleave="scheduleCloseVolume"
                    @focusin="openVolume"
                    @focusout="scheduleCloseVolume"
                >
                    <button
                        type="button"
                        @click="player.toggleMute"
                        :aria-label="
                            player.muted || player.volume === 0 ? 'Включить звук' : 'Выключить звук'
                        "
                        class="inline-flex items-center justify-center rounded-full p-2 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
                    >
                        <VolumeX
                            v-if="player.muted || player.volume === 0"
                            :size="20"
                        />
                        <Volume2
                            v-else
                            :size="20"
                        />
                    </button>

                    <div
                        :class="[
                            'absolute bottom-full left-1/2 z-30 -translate-x-1/2 pb-2 transition-all duration-200',
                            volumeOpen
                                ? 'pointer-events-auto translate-y-0 opacity-100'
                                : 'pointer-events-none translate-y-1 opacity-0',
                        ]"
                    >
                        <div class="rounded-xl border border-white/10 bg-zinc-800 p-2.5">
                            <input
                                type="range"
                                min="0"
                                max="1"
                                step="0.01"
                                :value="player.muted ? 0 : player.volume"
                                @input="onVolumeInput"
                                aria-label="Громкость"
                                class="block h-1.5 w-24 cursor-pointer accent-amber-500"
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>
