<script setup lang="ts">
import { computed } from 'vue'
import { Clock3, ExternalLink, LoaderCircle, Music, Pause, Play, User } from '@lucide/vue'
import type { FavoriteTrackProgress, GenreProbability } from '@/shared/api'
import { Badge } from '@/shared/ui/badge'
import { formatTrackDuration } from '../model/track-format'
import TrackActionsMenu from './TrackActionsMenu.vue'

const props = withDefaults(
    defineProps<{
        track: FavoriteTrackProgress | null
        loading?: boolean
        error?: string
        isPlaying?: boolean
        isLoading?: boolean
        removing?: boolean
        genres?: GenreProbability[]
    }>(),
    {
        loading: false,
        error: '',
        isPlaying: false,
        isLoading: false,
        removing: false,
        genres: () => [],
    }
)

const emit = defineEmits<{
    play: []
    pause: []
    remove: []
}>()

const coverUrl = computed(() => {
    const track = props.track
    if (!track) return ''
    return (
        track.albumCoverXl ||
        track.albumCoverBig ||
        track.albumCoverMedium ||
        track.albumCover ||
        ''
    )
})

const duration = computed(() => formatTrackDuration(props.track?.duration))
const canPlay = computed(() => Boolean(props.track?.publicUrl))
const playLabel = computed(() => {
    if (props.isLoading) return 'Загрузка…'
    return props.isPlaying ? 'Пауза' : 'Слушать'
})

const statusInfo = computed(() => {
    switch (props.track?.status) {
        case 'COMPLETED':
            return {
                label: 'Готов',
                className: 'border-emerald-400/25 bg-emerald-500/15 text-emerald-300',
            }
        case 'FAILED':
            return {
                label: 'Ошибка',
                className: 'border-red-400/25 bg-red-500/15 text-red-300',
            }
        case 'DOWNLOADING':
            return {
                label: 'Скачивается',
                className: 'border-sky-400/25 bg-sky-500/15 text-sky-300',
            }
        case 'ANALYZING':
            return {
                label: 'Анализируется',
                className: 'border-violet-400/25 bg-violet-500/15 text-violet-300',
            }
        case 'DOWNLOADED':
            return {
                label: 'Ожидает анализа',
                className: 'border-amber-400/25 bg-amber-500/15 text-amber-300',
            }
        case 'STOPPED':
            return {
                label: 'Остановлен',
                className: 'border-zinc-400/25 bg-zinc-500/15 text-zinc-300',
            }
        default:
            return {
                label: 'В очереди',
                className: 'border-zinc-400/25 bg-zinc-500/15 text-zinc-300',
            }
    }
})

const heroStyle = {
    background:
        'linear-gradient(135deg, var(--track-hero-from), rgb(9 9 11 / 0.78) 46%, var(--track-hero-to)), radial-gradient(75% 95% at 100% 0%, var(--track-accent-glow), transparent 62%)',
    borderColor: 'var(--track-border)',
}


function onToggle() {
    if (!props.track || !canPlay.value) return
    if (props.isPlaying) {
        emit('pause')
    } else {
        emit('play')
    }
}
</script>

<template>
    <div>
        <p
            v-if="loading"
            class="mt-8 text-zinc-400"
        >
            Загрузка…
        </p>
        <p
            v-if="error"
            class="mt-8 rounded-xl bg-red-950 px-4 py-3 text-red-200"
        >
            {{ error }}
        </p>
        <section
            v-if="track"
            class="relative mt-5 overflow-hidden rounded-[2rem] border p-5 backdrop-blur-2xl sm:p-7 lg:p-8"
            :style="heroStyle"
        >
            <div
                aria-hidden
                class="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full blur-3xl"
                style="background: var(--track-accent-glow)"
            />
            <div class="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
                <TrackActionsMenu
                    :track-title="track.title"
                    :disabled="removing"
                    trigger-class="bg-zinc-950/45 ring-1 ring-white/10 backdrop-blur-md hover:bg-zinc-800/80"
                    @remove="emit('remove')"
                />
            </div>
            <div
                class="relative grid items-end gap-7 sm:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-9"
            >
                <div class="relative mx-auto w-full max-w-[280px] sm:mx-0">
                    <div
                        aria-hidden
                        class="absolute -inset-3 rounded-[2rem] opacity-70 blur-2xl"
                        style="background: var(--track-accent-glow)"
                    />
                    <img
                        v-if="coverUrl"
                        :src="coverUrl"
                        :alt="track.title"
                        class="relative aspect-square w-full rounded-2xl object-cover ring-1 ring-white/15"
                    />
                    <div
                        v-else
                        class="relative flex aspect-square w-full items-center justify-center rounded-2xl bg-zinc-800 ring-1 ring-white/10"
                    >
                        <Music
                            :size="64"
                            class="text-zinc-500"
                        />
                    </div>
                </div>

                <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                        <span
                            class="inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold uppercase tracking-wide"
                            :class="statusInfo.className"
                        >
                            {{ statusInfo.label }}
                        </span>
                        <span
                            v-if="track.explicitLyrics"
                            class="rounded-md bg-zinc-100/90 px-1.5 py-0.5 text-[11px] font-bold text-zinc-950"
                        >
                            18+
                        </span>
                        <span
                            v-if="duration"
                            class="inline-flex items-center gap-1.5 text-sm text-zinc-300"
                        >
                            <Clock3 :size="14" />
                            {{ duration }}
                        </span>
                    </div>

                    <h1 class="mt-3 text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
                        {{ track.title }}
                    </h1>

                    <div
                        v-if="genres.length"
                        class="mt-4 flex flex-wrap gap-1.5"
                    >
                        <Badge
                            v-for="(item, index) in genres"
                            :key="item.genre"
                            :class="
                                index < 3
                                    ? 'genre-badge-accent border-transparent'
                                    : 'bg-zinc-700 text-zinc-200'
                            "
                        >
                            {{ item.genre }} · {{ (item.probability * 100).toFixed(1) }}%
                        </Badge>
                    </div>

                    <div class="mt-5 flex items-center gap-3">
                        <img
                            v-if="track.artistPicture"
                            :src="track.artistPicture"
                            :alt="track.artistName || 'Артист'"
                            class="size-11 shrink-0 rounded-full object-cover ring-1 ring-white/20"
                        />
                        <div
                            v-else
                            class="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-zinc-300 ring-1 ring-white/10"
                        >
                            <User :size="20" />
                        </div>
                        <div class="min-w-0">
                            <p class="truncate text-base font-semibold text-white sm:text-lg">
                                {{ track.artistName || 'Неизвестный артист' }}
                            </p>
                            <p
                                v-if="track.albumTitle"
                                class="truncate text-sm text-zinc-300"
                            >
                                {{ track.albumTitle }}
                            </p>
                        </div>
                    </div>

                    <div class="mt-6 flex flex-wrap items-center gap-3">
                        <button
                            type="button"
                            @click="onToggle"
                            :disabled="!canPlay"
                            :title="
                                canPlay ? playLabel : 'Трек ещё не готов к воспроизведению'
                            "
                            :aria-label="
                                canPlay
                                    ? `${playLabel} ${track.title}`
                                    : 'Трек ещё не готов к воспроизведению'
                            "
                            class="inline-flex cursor-pointer items-center gap-2.5 rounded-full px-5 py-3 text-sm font-semibold transition-transform hover:scale-[1.03] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:saturate-50 disabled:hover:scale-100"
                            :style="{
                                backgroundColor: 'var(--track-accent)',
                                color: 'var(--track-accent-contrast)',
                            }"
                        >
                            <LoaderCircle
                                v-if="isLoading"
                                :size="20"
                                class="animate-spin"
                            />
                            <Pause
                                v-else-if="isPlaying"
                                :size="20"
                                fill="currentColor"
                            />
                            <Play
                                v-else
                                :size="20"
                                fill="currentColor"
                                class="translate-x-0.5"
                            />
                            {{ playLabel }}
                        </button>

                        <a
                            v-if="track.link"
                            :href="track.link"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-100 backdrop-blur transition-colors hover:bg-white/10"
                        >
                            <ExternalLink :size="16" />
                            Deezer
                        </a>

                        <p
                            v-if="!canPlay"
                            class="text-sm text-zinc-400"
                        >
                            Аудио ещё не готово к воспроизведению.
                        </p>
                    </div>
                </div>
            </div>
        </section>
    </div>
</template>

<style scoped>
.genre-badge-accent {
    background-color: var(--track-accent);
    color: var(--track-accent-contrast);
    color: contrast-color(var(--track-accent));
}
</style>
