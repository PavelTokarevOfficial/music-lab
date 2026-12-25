<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Heart, Search, X } from '@lucide/vue'
import { Input } from '@/shared/ui/input'
import { useMusicSearch, type MusicSearchScope } from '../model/use-music-search'

const props = defineProps<{
    scope: MusicSearchScope
}>()

const emit = defineEmits<{
    (event: 'favoritesChanged', kind: 'artists' | 'tracks'): void
}>()

const {
    query,
    searching,
    error,
    title,
    placeholder,
    loading,
    hasQuery,
    artists,
    tracks,
    onQueryInput,
    toggleFavoriteArtist,
    toggleFavoriteTrack,
    loadFavorites,
    prepareOpen,
} = useMusicSearch({
    scope: () => props.scope,
    onFavoritesChanged: (kind) => emit('favoritesChanged', kind),
})

const open = ref(false)

function heartClass(isFavorite: boolean): string {
    return isFavorite ? 'fill-amber-500 text-amber-500' : 'text-zinc-300'
}

function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') open.value = false
}

watch(open, (isOpen) => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    if (!isOpen) return
    prepareOpen()
    void nextTick(() => {
        document.querySelector<HTMLInputElement>('input[data-music-search-input]')?.focus()
    })
})

onMounted(() => {
    window.addEventListener('keydown', closeOnEscape)
    void loadFavorites()
})

onBeforeUnmount(() => {
    window.removeEventListener('keydown', closeOnEscape)
    document.body.style.overflow = ''
})
</script>

<template>
    <div>
        <button
            type="button"
            @click="open = true"
            class="inline-flex items-center gap-2 rounded-full border border-white/10 bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-300 transition-colors duration-300 ease-out hover:bg-amber-400/15 hover:text-amber-300"
        >
            <Search :size="18" />
            <span>Поиск</span>
        </button>

        <Teleport to="body">
            <div
                v-if="open"
                class="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/70 backdrop-blur-xl"
                @mousedown.self="open = false"
            >
                <div class="mx-auto min-h-full w-full max-w-4xl px-4 py-8 sm:px-6">
                    <div class="sticky top-0 z-10 -mx-4 px-4 pb-3 pt-2 sm:-mx-6 sm:px-6">
                        <h2 class="mb-10 text-3xl font-bold leading-none text-zinc-100">
                            {{ title }}
                        </h2>
                        <div class="relative">
                            <Search
                                :size="18"
                                class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
                            />
                            <Input
                                :model-value="query"
                                @update:model-value="onQueryInput"
                                type="search"
                                data-music-search-input
                                autofocus
                                :placeholder="placeholder"
                                class="h-12 border-zinc-700 bg-zinc-900/60 pl-10 pr-12 text-base text-zinc-100 backdrop-blur-md placeholder:text-zinc-500 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
                            />
                            <button
                                type="button"
                                @click="open = false"
                                class="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-zinc-400 transition-colors hover:bg-zinc-700 hover:text-white"
                                aria-label="Закрыть поиск"
                            >
                                <X :size="18" />
                            </button>
                        </div>
                    </div>

                    <div class="space-y-8 py-6">
                        <p
                            v-if="loading"
                            class="text-zinc-400"
                        >
                            {{ searching ? 'Поиск…' : 'Загрузка…' }}
                        </p>
                        <p
                            v-if="error"
                            class="rounded-xl bg-red-950 px-4 py-3 text-red-200"
                        >
                            {{ error }}
                        </p>
                        <p
                            v-if="!loading && !error && scope === 'deezer' && !hasQuery"
                            class="text-zinc-400"
                        >
                            Введите запрос, чтобы найти исполнителей и треки.
                        </p>
                        <p
                            v-if="
                                !loading &&
                                !error &&
                                scope === 'library' &&
                                !artists.length &&
                                !tracks.length
                            "
                            class="text-zinc-400"
                        >
                            {{ hasQuery ? 'Ничего не найдено.' : 'В медиатеке пока ничего нет.' }}
                        </p>

                        <template v-if="!loading && !(scope === 'deezer' && !hasQuery)">
                            <section v-if="artists.length">
                                <h2
                                    class="mb-3 text-base font-semibold uppercase tracking-wide text-zinc-100"
                                >
                                    Артисты
                                </h2>
                                <div
                                    class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5"
                                >
                                    <article
                                        v-for="artist in artists"
                                        :key="artist.id"
                                        class="relative min-w-0 text-center"
                                    >
                                        <RouterLink
                                            :to="`/music/artists/${artist.id}`"
                                            @click="open = false"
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
                                            type="button"
                                            @click="toggleFavoriteArtist(artist.raw)"
                                            class="absolute right-0 top-0 cursor-pointer rounded-full border border-amber-400/30 bg-zinc-950/80 p-3 transition-colors hover:border-amber-400/60 hover:bg-zinc-950"
                                            :aria-label="
                                                artist.favorite
                                                    ? 'Удалить из избранного'
                                                    : 'Добавить в избранное'
                                            "
                                        >
                                            <Heart
                                                :class="heartClass(artist.favorite)"
                                                class="size-6"
                                            />
                                        </button>
                                    </article>
                                </div>
                            </section>

                            <section v-if="tracks.length">
                                <h2
                                    class="mb-3 text-base font-semibold uppercase tracking-wide text-zinc-100"
                                >
                                    Треки
                                </h2>
                                <div class="flex flex-col gap-2">
                                    <article
                                        v-for="track in tracks"
                                        :key="track.id"
                                        class="flex items-center gap-3 rounded-xl bg-zinc-800 p-3"
                                    >
                                        <img
                                            :src="track.image"
                                            :alt="track.title"
                                            class="h-14 w-14 shrink-0 rounded-lg object-cover"
                                        />
                                        <div class="min-w-0 flex-1">
                                            <div class="truncate font-semibold">
                                                {{ track.title }}
                                            </div>
                                            <RouterLink
                                                v-if="track.artistId"
                                                :to="`/music/artists/${track.artistId}`"
                                                @click="open = false"
                                                class="block truncate text-sm text-zinc-400 hover:underline"
                                            >
                                                {{ track.artistName }}
                                            </RouterLink>
                                            <div
                                                v-else
                                                class="truncate text-sm text-zinc-400"
                                            >
                                                {{ track.artistName }}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            @click="toggleFavoriteTrack(track.raw)"
                                            class="shrink-0 rounded-full p-2 transition-colors hover:bg-zinc-700"
                                            :aria-label="
                                                track.favorite
                                                    ? 'Удалить из избранного'
                                                    : 'Добавить в избранное'
                                            "
                                        >
                                            <Heart
                                                :class="heartClass(track.favorite)"
                                                class="size-5"
                                            />
                                        </button>
                                    </article>
                                </div>
                            </section>

                            <p
                                v-if="
                                    scope === 'deezer' &&
                                    hasQuery &&
                                    !searching &&
                                    !artists.length &&
                                    !tracks.length
                                "
                                class="text-zinc-400"
                            >
                                Ничего не найдено.
                            </p>
                        </template>
                    </div>
                </div>
            </div>
        </Teleport>
    </div>
</template>
