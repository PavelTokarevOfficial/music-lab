<script setup lang="ts">
import { ChevronRight, Heart } from '@lucide/vue'
import { Skeleton } from '@/shared/ui/skeleton'
import type { ArtistGridItem } from '../model/types'

withDefaults(
    defineProps<{
        artists: ArtistGridItem[]
        title?: string
        emptyText?: string
        loading?: boolean
        error?: string
        linkBase?: string
        seeAllTo?: string
    }>(),
    {
        title: '',
        emptyText: '',
        loading: false,
        error: '',
        linkBase: '/music/artists',
        seeAllTo: '',
    }
)

const emit = defineEmits<{
    toggleFavorite: [artist: ArtistGridItem]
}>()

const skeletonItems = 10
</script>

<template>
    <section :aria-busy="loading">
        <template v-if="loading">
            <div
                v-if="title || seeAllTo"
                class="mb-4 flex items-center justify-between gap-4"
            >
                <Skeleton
                    v-if="title"
                    class="h-5 w-32 max-w-[70%]"
                />
                <Skeleton
                    v-if="seeAllTo"
                    class="h-8 w-28 rounded-full"
                />
            </div>
            <div
                class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5"
                aria-hidden="true"
            >
                <article
                    v-for="index in skeletonItems"
                    :key="index"
                    class="min-w-0 text-center"
                >
                    <Skeleton class="aspect-square w-full rounded-full" />
                    <Skeleton class="mx-auto mt-3 h-4 w-2/3" />
                </article>
            </div>
            <span class="sr-only">Загрузка…</span>
        </template>
        <template v-else>
            <div
                v-if="title || seeAllTo"
                class="mb-4 flex items-center justify-between gap-4"
            >
                <h2
                    v-if="title"
                    class="text-base font-semibold uppercase tracking-wide text-zinc-100"
                >
                    {{ title }}
                </h2>
                <RouterLink
                    v-if="seeAllTo"
                    :to="seeAllTo"
                    class="group inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-800/70 px-3 py-1.5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/15 hover:bg-zinc-700/80 hover:text-zinc-100"
                >
                    Смотреть все
                    <ChevronRight
                        :size="15"
                        class="transition-transform group-hover:translate-x-0.5"
                    />
                </RouterLink>
            </div>
            <p
                v-if="error"
                class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ error }}
            </p>
            <template v-if="!error">
                <p
                    v-if="!artists.length && emptyText"
                    class="rounded-xl bg-zinc-800 p-5 text-zinc-400"
                >
                    {{ emptyText }}
                </p>
                <div
                    v-else-if="artists.length"
                    class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5"
                >
                    <article
                        v-for="artist in artists"
                        :key="artist.id"
                        class="relative min-w-0 text-center"
                    >
                        <RouterLink
                            :to="`${linkBase}/${artist.id}`"
                            class="block"
                        >
                            <img
                                :src="artist.image"
                                :alt="artist.name"
                                class="aspect-square w-full rounded-full object-cover"
                            />
                            <div class="mt-3 truncate font-semibold">
                                {{ artist.name }}
                            </div>
                        </RouterLink>
                        <button
                            v-if="artist.favorite !== undefined"
                            type="button"
                            @click="emit('toggleFavorite', artist)"
                            class="absolute right-0 top-0 cursor-pointer rounded-full border border-amber-400/30 bg-zinc-950/80 p-3 transition-colors hover:border-amber-400/60 hover:bg-zinc-950"
                            :aria-label="
                                artist.favorite ? 'Удалить из избранного' : 'Добавить в избранное'
                            "
                        >
                            <Heart
                                :class="
                                    artist.favorite
                                        ? 'fill-amber-500 text-amber-500'
                                        : 'text-zinc-300'
                                "
                                class="size-6"
                            />
                        </button>
                    </article>
                </div>
            </template>
        </template>
    </section>
</template>
