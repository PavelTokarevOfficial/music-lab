<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Heart } from '@lucide/vue'
import { Input } from '@/shared/ui/input'

const emit = defineEmits<{
    (event: 'favoritesChanged', kind: 'artists' | 'tracks'): void
}>()

interface SearchArtist {
    id: number
    name: string
    picture_medium?: string
    picture_big?: string
    picture?: string
    nb_fan?: number
}

interface SearchTrack {
    id: number
    title: string
    artist?: { id?: number; name?: string; picture_medium?: string }
    album?: { title?: string; cover_medium?: string; cover?: string }
}

interface FavoriteArtist {
    deezerId: string
    name: string
    pictureMedium?: string | null
    pictureBig?: string | null
    picture?: string | null
}

interface FavoriteTrack {
    deezerId: string
    title: string
    artistName?: string | null
    albumTitle?: string | null
    albumCoverMedium?: string | null
    albumCover?: string | null
}

const props = defineProps<{
    mode?: 'general' | 'artist'
    artistId?: string
}>()

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const open = ref(false)
const query = ref('')
const loading = ref(false)
const error = ref('')
const searchArtists = ref<SearchArtist[]>([])
const searchTracks = ref<SearchTrack[]>([])
const favoriteArtists = ref<FavoriteArtist[]>([])
const favoriteTracks = ref<FavoriteTrack[]>([])
const topTracks = ref<SearchTrack[]>([])
let searchTimer: ReturnType<typeof setTimeout> | undefined

const favoriteArtistIds = computed(() => new Set(favoriteArtists.value.map((artist) => artist.deezerId)))
const favoriteTrackIds = computed(() => new Set(favoriteTracks.value.map((track) => track.deezerId)))

const normalizedQuery = computed(() => query.value.trim().toLowerCase())

const localArtists = computed(() => {
    if (!normalizedQuery.value) return favoriteArtists.value
    return favoriteArtists.value.filter((artist) => artist.name.toLowerCase().includes(normalizedQuery.value))
})

const localTracks = computed(() => {
    if (!normalizedQuery.value) return favoriteTracks.value
    return favoriteTracks.value.filter((track) =>
        [track.title, track.artistName, track.albumTitle].some((value) => value?.toLowerCase().includes(normalizedQuery.value)),
    )
})

async function loadFavorites() {
    const response = await fetch(`${apiUrl}/music/favorites`)
    if (!response.ok) return
    const result = (await response.json()) as { artists: FavoriteArtist[]; tracks: FavoriteTrack[] }
    favoriteArtists.value = result.artists
    favoriteTracks.value = result.tracks
}

async function loadTopTracks() {
    if (!props.artistId) return
    const response = await fetch(`${apiUrl}/music/artists/${encodeURIComponent(props.artistId)}`)
    if (!response.ok) return
    const result = (await response.json()) as { topTracks?: SearchTrack[] }
    topTracks.value = result.topTracks ?? []
}

async function runSearch() {
    const value = query.value.trim()
    if (!value) {
        searchArtists.value = []
        searchTracks.value = []
        return
    }
    loading.value = true
    error.value = ''
    try {
        const response = await fetch(`${apiUrl}/music/search?q=${encodeURIComponent(value)}`)
        if (!response.ok) throw new Error('Не удалось выполнить поиск')
        const result = (await response.json()) as { artists: SearchArtist[]; tracks: SearchTrack[] }
        searchArtists.value = result.artists
        searchTracks.value = result.tracks
    } catch (reason) {
        error.value = reason instanceof Error ? reason.message : 'Ошибка поиска'
    } finally {
        loading.value = false
    }
}

function scheduleSearch() {
    if (searchTimer) clearTimeout(searchTimer)
    searchTimer = setTimeout(runSearch, 300)
}

async function toggleFavoriteArtist(artist: SearchArtist | FavoriteArtist) {
    const isFavoriteArtist = 'deezerId' in artist
    const id = isFavoriteArtist ? artist.deezerId : String(artist.id)
    if (isFavoriteArtist && !favoriteArtistIds.value.has(id)) return
    const isFavorite = favoriteArtistIds.value.has(id)
    const response = await fetch(`${apiUrl}/music/favorites/artists${isFavorite ? `/${id}` : ''}`, {
        method: isFavorite ? 'DELETE' : 'POST',
        headers: isFavorite ? undefined : { 'Content-Type': 'application/json' },
        body: isFavorite ? undefined : JSON.stringify(artist),
    })
    if (response.ok) {
        await loadFavorites()
        emit('favoritesChanged', 'artists')
    }
}

async function toggleFavoriteTrack(track: SearchTrack | FavoriteTrack) {
    const isFavoriteTrack = 'deezerId' in track
    const id = isFavoriteTrack ? track.deezerId : String(track.id)
    if (isFavoriteTrack && !favoriteTrackIds.value.has(id)) return
    const isFavorite = favoriteTrackIds.value.has(id)
    const response = await fetch(`${apiUrl}/music/favorites/tracks${isFavorite ? `/${id}` : ''}`, {
        method: isFavorite ? 'DELETE' : 'POST',
        headers: isFavorite ? undefined : { 'Content-Type': 'application/json' },
        body: isFavorite ? undefined : JSON.stringify(track),
    })
    if (response.ok) {
        await loadFavorites()
        emit('favoritesChanged', 'tracks')
    }
}

function heartClass(isFavorite: boolean) {
    return isFavorite ? 'fill-violet-500 text-violet-500' : 'text-slate-300'
}

watch(open, (isOpen) => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    if (isOpen) {
        void loadFavorites()
        if (props.mode === 'artist') void loadTopTracks()
        void nextTick(() => {
            document.querySelector<HTMLInputElement>('input[data-music-search-input]')?.focus()
        })
    }
})

function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') open.value = false
}

onMounted(() => {
    window.addEventListener('keydown', closeOnEscape)
    void loadFavorites()
    if (props.mode === 'artist') void loadTopTracks()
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
            class="flex h-12 w-full items-center rounded-xl border border-slate-700 bg-slate-900 px-4 text-left text-slate-400 transition hover:border-violet-500"
        >
            Поиск исполнителей и треков
        </button>

        <Teleport to="body">
            <div v-if="open" class="fixed inset-0 z-50 overflow-y-auto bg-slate-950/10 backdrop-blur-md" @mousedown.self="open = false">
                <div class="mx-auto min-h-full w-full max-w-6xl px-4 py-8 sm:px-6">
                    <div class="sticky top-0 z-10 -mx-4 px-4 py-3 sm:-mx-6 sm:px-6">
                        <div class="relative">
                            <Input
                                :model-value="query"
                                @update:model-value="(value) => { query = String(value); scheduleSearch() }"
                                type="search"
                                data-music-search-input
                                autofocus
                                placeholder="Поиск исполнителей и треков"
                                class="h-14 border-slate-600/80 bg-slate-950/70 pr-12 text-lg backdrop-blur-md [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
                            />
                            <button type="button" @click="open = false" class="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Закрыть поиск">×</button>
                        </div>
                    </div>

                    <div class="space-y-8 py-6">
                <p v-if="loading" class="text-slate-400">Поиск…</p>
                <p v-if="error" class="rounded-xl bg-red-950 px-4 py-3 text-red-200">{{ error }}</p>

                <template v-if="mode !== 'artist'">
                    <template v-if="normalizedQuery">
                        <section v-if="localArtists.length">
                            <h2 class="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Артисты в нашей базе</h2>
                            <div class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
                                <article v-for="artist in localArtists" :key="artist.deezerId" class="relative min-w-0 text-center">
                                    <RouterLink :to="`/music/artists/${artist.deezerId}`" @click="open = false" class="block">
                                        <img :src="artist.pictureBig || artist.pictureMedium || artist.picture || ''" :alt="artist.name" class="aspect-square w-full rounded-full object-cover" />
                                        <div class="mt-3 truncate font-semibold">{{ artist.name }}</div>
                                    </RouterLink>
                                    <button type="button" @click="toggleFavoriteArtist(artist)" class="absolute right-1 top-1 rounded-full bg-slate-950/80 p-2" :aria-label="favoriteArtistIds.has(artist.deezerId) ? 'Удалить из избранного' : 'Добавить в избранное'">
                                        <Heart :class="heartClass(favoriteArtistIds.has(artist.deezerId))" class="size-5" />
                                    </button>
                                </article>
                            </div>
                        </section>
                        <section v-if="searchArtists.length">
                            <h2 class="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Исполнители из Deezer</h2>
                            <div class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
                                <article v-for="artist in searchArtists" :key="artist.id" class="relative min-w-0 text-center">
                                    <RouterLink :to="`/music/artists/${artist.id}`" @click="open = false" class="block">
                                        <img :src="artist.picture_big || artist.picture_medium || artist.picture" :alt="artist.name" class="aspect-square w-full rounded-full object-cover" />
                                        <div class="mt-3 truncate font-semibold">{{ artist.name }}</div>
                                    </RouterLink>
                                    <button type="button" @click="toggleFavoriteArtist(artist)" class="absolute right-1 top-1 rounded-full bg-slate-950/80 p-2" :aria-label="favoriteArtistIds.has(String(artist.id)) ? 'Удалить из избранного' : 'Добавить в избранное'">
                                        <Heart :class="heartClass(favoriteArtistIds.has(String(artist.id)))" class="size-5" />
                                    </button>
                                </article>
                            </div>
                        </section>

                        <section>
                            <h2 class="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Треки в нашей базе</h2>
                            <p v-if="!localTracks.length" class="text-sm text-slate-500">Совпадений нет</p>
                            <div v-else class="grid gap-3 sm:grid-cols-2">
                                <article v-for="track in localTracks" :key="track.deezerId" class="flex items-center gap-3 rounded-xl bg-slate-900 p-3">
                                    <img :src="track.albumCoverMedium || track.albumCover || ''" :alt="track.title" class="h-14 w-14 rounded-lg object-cover" />
                                    <div class="min-w-0">
                                        <div class="truncate font-semibold">{{ track.title }}</div>
                                        <div class="truncate text-sm text-slate-400">{{ track.artistName }}</div>
                                    </div>
                                    <button type="button" @click="toggleFavoriteTrack(track)" class="ml-auto p-2" :aria-label="'Удалить из избранного'">
                                        <Heart :class="heartClass(true)" class="size-5" />
                                    </button>
                                </article>
                            </div>
                        </section>

                        <section v-if="searchTracks.length">
                            <h2 class="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Треки из Deezer</h2>
                            <div class="grid gap-3 sm:grid-cols-2">
                                <article v-for="track in searchTracks" :key="track.id" class="flex items-center gap-3 rounded-xl bg-slate-900 p-3">
                                    <img :src="track.album?.cover_medium || track.album?.cover" :alt="track.title" class="h-14 w-14 rounded-lg object-cover" />
                                    <div class="min-w-0">
                                        <RouterLink v-if="track.artist?.id" :to="`/music/artists/${track.artist.id}`" @click="open = false" class="block truncate text-sm text-slate-400 hover:underline">{{ track.artist.name }}</RouterLink>
                                        <div class="truncate font-semibold">{{ track.title }}</div>
                                    </div>
                                    <button type="button" @click="toggleFavoriteTrack(track)" class="ml-auto p-2" :aria-label="favoriteTrackIds.has(String(track.id)) ? 'Удалить из избранного' : 'Добавить в избранное'">
                                        <Heart :class="heartClass(favoriteTrackIds.has(String(track.id)))" class="size-5" />
                                    </button>
                                </article>
                            </div>
                        </section>
                    </template>
                    <template v-else>
                        <section v-if="favoriteArtists.length">
                            <h2 class="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Избранные артисты</h2>
                            <div class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
                                <article v-for="artist in localArtists" :key="artist.deezerId" class="relative min-w-0 text-center">
                                    <RouterLink :to="`/music/artists/${artist.deezerId}`" @click="open = false" class="block">
                                        <img :src="artist.pictureBig || artist.pictureMedium || artist.picture || ''" :alt="artist.name" class="aspect-square w-full rounded-full object-cover" />
                                        <div class="mt-3 truncate font-semibold">{{ artist.name }}</div>
                                    </RouterLink>
                                    <button type="button" @click="toggleFavoriteArtist(artist)" class="absolute right-1 top-1 rounded-full bg-slate-950/80 p-2" aria-label="Удалить из избранного">
                                        <Heart :class="heartClass(true)" class="size-5" />
                                    </button>
                                </article>
                            </div>
                        </section>
                    </template>
                </template>

                <template v-else>
                    <section>
                        <h2 class="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
                            {{ normalizedQuery ? 'Результаты поиска' : 'Популярные треки' }}
                        </h2>
                        <div class="grid gap-3 sm:grid-cols-2">
                            <article v-for="track in (normalizedQuery ? searchTracks : topTracks)" :key="track.id" class="flex items-center gap-3 rounded-xl bg-slate-900 p-3">
                                <img :src="track.album?.cover_medium || track.album?.cover" :alt="track.title" class="h-14 w-14 rounded-lg object-cover" />
                                <div class="min-w-0">
                                    <div class="truncate font-semibold">{{ track.title }}</div>
                                    <div class="truncate text-sm text-slate-400">{{ track.artist?.name }}</div>
                                </div>
                                <button type="button" @click="toggleFavoriteTrack(track)" class="ml-auto p-2" :aria-label="favoriteTrackIds.has(String(track.id)) ? 'Удалить из избранного' : 'Добавить в избранное'">
                                    <Heart :class="heartClass(favoriteTrackIds.has(String(track.id)))" class="size-5" />
                                </button>
                            </article>
                        </div>
                    </section>
                </template>
                    </div>
                </div>
            </div>
        </Teleport>
    </div>
</template>
