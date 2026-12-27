<script setup lang="ts">
import { computed } from 'vue'
import { Clock3, ExternalLink, LoaderCircle, Music, Pause, Play, User } from '@lucide/vue'
import type { FavoriteTrackProgress, GenreProbability } from '@/shared/api'
import { Badge } from '@/shared/ui/badge'
import { Skeleton } from '@/shared/ui/skeleton'
import { getTrackArtists } from '../model/track-artists'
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
        isAdmin?: boolean
        showRemove?: boolean
        genres?: GenreProbability[]
    }>(),
    {
        loading: false,
        error: '',
        isPlaying: false,
        isLoading: false,
        removing: false,
        isAdmin: false,
        showRemove: true,
        genres: () => [],
    }
)

const emit = defineEmits<{
    play: []
    pause: []
    remove: []
    deletePermanently: []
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
const artists = computed(() => {
    const items = getTrackArtists(props.track ?? {})
    return items.length
        ? items
        : [{ deezerId: null, name: 'Неизвестный артист', picture: null }]
})
const canPlay = computed(() => Boolean(props.track?.publicUrl))
const playLabel = computed(() => {
    if (props.isLoading) return 'Загрузка…'
    return props.isPlaying ? 'Пауза' : 'Слушать'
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
        <section
            v-if="loading"
            class="relative mt-5 overflow-hidden rounded-[2rem] border p-5 backdrop-blur-2xl sm:p-7 lg:p-8"
            :style="heroStyle"
            aria-hidden="true"
        >
            <div
                aria-hidden
                class="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full blur-3xl"
                style="background: var(--track-accent-glow)"
            />
            <div class="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
                <Skeleton class="size-10 rounded-full" />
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
                    <Skeleton class="relative aspect-square w-full rounded-2xl" />
                </div>

                <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                        <Skeleton class="h-4 w-10 rounded-md" />
                        <Skeleton class="h-4 w-16" />
                    </div>
                    <Skeleton class="mt-3 h-10 w-4/5 max-w-md sm:h-12" />
                    <div class="mt-4 flex flex-wrap gap-1.5">
                        <Skeleton
                            v-for="index in 4"
                            :key="index"
                            class="h-5 w-20 rounded-full"
                        />
                    </div>
                    <div class="mt-5 flex items-center gap-3">
                        <Skeleton class="size-11 shrink-0 rounded-full" />
                        <div class="space-y-2">
                            <Skeleton class="h-4 w-36" />
                            <Skeleton class="h-3 w-24" />
                        </div>
                    </div>
                    <div class="mt-6 flex flex-wrap items-center gap-3">
                        <Skeleton class="h-11 w-32 rounded-full" />
                        <Skeleton class="h-10 w-28 rounded-full" />
                    </div>
                </div>
            </div>
            <span class="sr-only">Загрузка…</span>
        </section>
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
                    :is-admin="isAdmin"
                    :show-remove="showRemove"
                    :disabled="removing"
                    trigger-class="bg-zinc-950/45 ring-1 ring-white/10 backdrop-blur-md hover:bg-zinc-800/80"
                    @remove="emit('remove')"
                    @delete-permanently="emit('deletePermanently')"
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

                    <h1
                        class="mt-3 text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl"
                    >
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

                    <div class="mt-5">
                        <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
                            <template
                                v-for="artist in artists"
                                :key="artist.deezerId ?? artist.name"
                            >
                                <RouterLink
                                    v-if="artist.deezerId"
                                    :to="`/music/artists/${artist.deezerId}`"
                                    class="group flex min-w-0 max-w-full items-center gap-3 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
                                >
                                    <img
                                        v-if="artist.picture"
                                        :src="artist.picture"
                                        :alt="artist.name"
                                        class="size-11 shrink-0 rounded-full object-cover ring-1 ring-white/20 transition-[box-shadow] group-hover:ring-2 group-hover:ring-amber-300/70"
                                    />
                                    <div
                                        v-else
                                        class="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-zinc-300 ring-1 ring-white/10 transition-[box-shadow] group-hover:ring-2 group-hover:ring-amber-300/70"
                                    >
                                        <User :size="20" />
                                    </div>
                                    <p
                                        class="truncate text-base font-semibold text-white transition-colors group-hover:text-amber-300 group-focus-visible:text-amber-300 sm:text-lg"
                                    >
                                        {{ artist.name }}
                                    </p>
                                </RouterLink>
                                <div
                                    v-else
                                    class="flex min-w-0 max-w-full items-center gap-3"
                                >
                                    <img
                                        v-if="artist.picture"
                                        :src="artist.picture"
                                        :alt="artist.name"
                                        class="size-11 shrink-0 rounded-full object-cover ring-1 ring-white/20"
                                    />
                                    <div
                                        v-else
                                        class="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-zinc-300 ring-1 ring-white/10"
                                    >
                                        <User :size="20" />
                                    </div>
                                    <p class="truncate text-base font-semibold text-white sm:text-lg">
                                        {{ artist.name }}
                                    </p>
                                </div>
                            </template>
                        </div>
                    </div>

                    <div class="mt-6 flex flex-wrap items-center gap-3">
                        <button
                            type="button"
                            @click="onToggle"
                            :disabled="!canPlay"
                            :title="canPlay ? playLabel : 'Трек ещё не готов к воспроизведению'"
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
