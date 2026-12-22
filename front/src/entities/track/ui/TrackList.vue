<script setup lang="ts">
import type { FavoriteTrackProgress } from '@/shared/api'
import TrackStatusIcons from './TrackStatusIcons.vue'

withDefaults(
    defineProps<{
        tracks: FavoriteTrackProgress[]
        loading?: boolean
        error?: string
        title?: string
        emptyText?: string
        showStatus?: boolean
        showRemove?: boolean
        showArtist?: boolean
    }>(),
    {
        loading: false,
        error: '',
        title: '',
        emptyText: '',
        showStatus: false,
        showRemove: false,
        showArtist: true,
    }
)

const emit = defineEmits<{
    remove: [track: FavoriteTrackProgress]
}>()
</script>

<template>
    <section>
        <h2
            v-if="title"
            class="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-400"
        >
            {{ title }}
        </h2>
        <p
            v-if="error"
            class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
        >
            {{ error }}
        </p>
        <p
            v-if="loading"
            class="text-zinc-400"
        >
            Загрузка…
        </p>
        <template v-if="!loading && !error">
            <p
                v-if="!tracks.length && emptyText"
                class="rounded-xl bg-zinc-800 p-5 text-zinc-400"
            >
                {{ emptyText }}
            </p>
            <div
                v-else
                class="flex flex-col gap-3"
            >
                <article
                    v-for="track in tracks"
                    :key="track.deezerId"
                    class="flex items-center gap-3 rounded-xl bg-zinc-800 p-1.5 pr-4"
                >
                    <img
                        :src="track.albumCoverMedium || track.albumCover || ''"
                        :alt="track.title"
                        class="h-16 w-16 shrink-0 rounded-lg object-cover"
                    />
                    <div class="min-w-0 flex-1">
                        <RouterLink
                            :to="`/music/tracks/${track.deezerId}`"
                            class="block truncate font-semibold hover:underline"
                        >
                            {{ track.title }}
                        </RouterLink>
                        <div class="truncate text-sm text-zinc-400">
                            <template v-if="showArtist">
                                {{ track.artistName
                                }}<span v-if="track.albumTitle"> · {{ track.albumTitle }}</span>
                            </template>
                            <template v-else>
                                {{ track.albumTitle || 'Без альбома' }}
                            </template>
                        </div>
                    </div>
                    <TrackStatusIcons
                        v-if="showStatus"
                        :track="track"
                        class="px-3"
                    />
                    <button
                        v-if="showRemove"
                        type="button"
                        @click="emit('remove', track)"
                        class="shrink-0 rounded-lg bg-zinc-700 px-3 py-2 text-sm transition-colors hover:bg-zinc-600"
                    >
                        Удалить
                    </button>
                </article>
            </div>
        </template>
    </section>
</template>
