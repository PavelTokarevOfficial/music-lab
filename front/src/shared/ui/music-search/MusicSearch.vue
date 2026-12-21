<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Heart, Search, X } from '@lucide/vue'
import { Input } from '@/shared/ui/input'

const props = defineProps<{
    scope: 'deezer' | 'library'
}>()

const emit = defineEmits<{
    (event: 'favoritesChanged', kind: 'artists' | 'tracks'): void
}>()

interface DeezerArtist {
    id: number
    name: string
    picture_medium?: string
    picture_big?: string
    picture?: string
}

interface DeezerTrack {
    id: number
    title: string
    artist?: { id?: number; name?: string }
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
    artistDeezerId?: string | null
    albumTitle?: string | null
    albumCoverMedium?: string | null
    albumCover?: string | null
}

interface ArtistItem {
    id: string
    name: string
    image: string
    favorite: boolean
    raw: DeezerArtist | FavoriteArtist
}

interface TrackItem {
    id: string
    title: string
    artistName: string
    artistId?: string
    image: string
    favorite: boolean
    raw: DeezerTrack | FavoriteTrack
}

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const open = ref(false)
const query = ref('')
const searching = ref(false)
const loadingFavorites = ref(false)
const favoritesLoaded = ref(false)
const error = ref('')
const deezerArtists = ref<DeezerArtist[]>([])
const deezerTracks = ref<DeezerTrack[]>([])
const favoriteArtists = ref<FavoriteArtist[]>([])
const favoriteTracks = ref<FavoriteTrack[]>([])
let searchTimer: ReturnType<typeof setTimeout> | undefined
let searchRequest = 0

const title = computed(() =>
    props.scope === 'deezer' ? 'Глобальный поиск' : 'Поиск по медиатеке',
)

const placeholder = computed(() =>
    props.scope === 'deezer'
        ? 'Исполнители и треки Deezer'
        : 'Поиск в медиатеке',
)

const loading = computed(() => searching.value || loadingFavorites.value)
const normalizedQuery = computed(() => query.value.trim().toLowerCase())
const hasQuery = computed(() => normalizedQuery.value.length > 0)

const favoriteArtistIds = computed(
    () => new Set(favoriteArtists.value.map((artist) => artist.deezerId)),
)
const favoriteTrackIds = computed(
    () => new Set(favoriteTracks.value.map((track) => track.deezerId)),
)

const libraryArtists = computed(() => {
    if (!normalizedQuery.value) return favoriteArtists.value
    return favoriteArtists.value.filter((artist) =>
        artist.name.toLowerCase().includes(normalizedQuery.value),
    )
})

const libraryTracks = computed(() => {
    if (!normalizedQuery.value) return favoriteTracks.value
    return favoriteTracks.value.filter((track) =>
        [track.title, track.artistName, track.albumTitle].some((value) =>
            value?.toLowerCase().includes(normalizedQuery.value),
        ),
    )
})

const artists = computed<ArtistItem[]>(() => {
    if (props.scope === 'deezer') {
        return deezerArtists.value.map((artist) => ({
            id: String(artist.id),
            name: artist.name,
            image:
                artist.picture_big ||
                artist.picture_medium ||
                artist.picture ||
                '',
            favorite: favoriteArtistIds.value.has(String(artist.id)),
            raw: artist,
        }))
    }
    return libraryArtists.value.map((artist) => ({
        id: artist.deezerId,
        name: artist.name,
        image:
            artist.pictureBig ||
            artist.pictureMedium ||
            artist.picture ||
            '',
        favorite: true,
        raw: artist,
    }))
})

const tracks = computed<TrackItem[]>(() => {
    if (props.scope === 'deezer') {
        return deezerTracks.value.map((track) => ({
            id: String(track.id),
            title: track.title,
            artistName: track.artist?.name ?? '',
            artistId:
                track.artist?.id != null
                    ? String(track.artist.id)
                    : undefined,
            image:
                track.album?.cover_medium ||
                track.album?.cover ||
                '',
            favorite: favoriteTrackIds.value.has(String(track.id)),
            raw: track,
        }))
    }
    return libraryTracks.value.map((track) => ({
        id: track.deezerId,
        title: track.title,
        artistName: track.artistName ?? '',
        artistId: track.artistDeezerId
            ? String(track.artistDeezerId)
            : undefined,
        image:
            track.albumCoverMedium ||
            track.albumCover ||
            '',
        favorite: true,
        raw: track,
    }))
})

function heartClass(isFavorite: boolean): string {
    return isFavorite
        ? 'fill-amber-500 text-amber-500'
        : 'text-zinc-300'
}

async function loadFavorites(silent = false) {
    const showLoader = !silent && !favoritesLoaded.value
    if (showLoader) loadingFavorites.value = true
    try {
        const response = await fetch(`${apiUrl}/music/favorites`)
        if (!response.ok) throw new Error('Не удалось загрузить медиатеку')
        const result = (await response.json()) as {
            artists?: FavoriteArtist[]
            tracks?: FavoriteTrack[]
        }
        favoriteArtists.value = result.artists ?? []
        favoriteTracks.value = result.tracks ?? []
        favoritesLoaded.value = true
    } catch (reason) {
        error.value =
            reason instanceof Error ? reason.message : 'Ошибка загрузки'
    } finally {
        if (showLoader) loadingFavorites.value = false
    }
}

async function runSearch() {
    if (props.scope !== 'deezer') return
    const value = query.value.trim()
    const request = ++searchRequest
    if (!value) {
        deezerArtists.value = []
        deezerTracks.value = []
        searching.value = false
        return
    }
    searching.value = true
    error.value = ''
    try {
        const response = await fetch(
            `${apiUrl}/music/search?q=${encodeURIComponent(value)}`,
        )
        if (!response.ok) throw new Error('Не удалось выполнить поиск')
        const result = (await response.json()) as {
            artists?: DeezerArtist[]
            tracks?: DeezerTrack[]
        }
        if (request !== searchRequest) return
        deezerArtists.value = result.artists ?? []
        deezerTracks.value = result.tracks ?? []
    } catch (reason) {
        if (request !== searchRequest) return
        error.value = reason instanceof Error ? reason.message : 'Ошибка поиска'
    } finally {
        if (request === searchRequest) searching.value = false
    }
}

function scheduleSearch() {
    if (searchTimer) clearTimeout(searchTimer)
    if (props.scope !== 'deezer') return
    searchTimer = setTimeout(runSearch, 300)
}

function onQueryInput(value: string | number) {
    query.value = String(value)
    if (props.scope === 'deezer') scheduleSearch()
}

async function toggleFavoriteArtist(artist: DeezerArtist | FavoriteArtist) {
    const isFavoriteArtist = 'deezerId' in artist
    const id = isFavoriteArtist ? artist.deezerId : String(artist.id)
    if (isFavoriteArtist && !favoriteArtistIds.value.has(id)) return
    const isFavorite = favoriteArtistIds.value.has(id)
    const response = await fetch(
        `${apiUrl}/music/favorites/artists${isFavorite ? `/${id}` : ''}`,
        {
            method: isFavorite ? 'DELETE' : 'POST',
            headers: isFavorite
                ? undefined
                : { 'Content-Type': 'application/json' },
            body: isFavorite ? undefined : JSON.stringify(artist),
        },
    )
    if (!response.ok) return
    error.value = ''
    await loadFavorites(true)
    emit('favoritesChanged', 'artists')
}

async function toggleFavoriteTrack(track: DeezerTrack | FavoriteTrack) {
    const isFavoriteTrack = 'deezerId' in track
    const id = isFavoriteTrack ? track.deezerId : String(track.id)
    if (isFavoriteTrack && !favoriteTrackIds.value.has(id)) return
    const isFavorite = favoriteTrackIds.value.has(id)
    const response = await fetch(
        `${apiUrl}/music/favorites/tracks${isFavorite ? `/${id}` : ''}`,
        {
            method: isFavorite ? 'DELETE' : 'POST',
            headers: isFavorite
                ? undefined
                : { 'Content-Type': 'application/json' },
            body: isFavorite ? undefined : JSON.stringify(track),
        },
    )
    if (!response.ok) return
    error.value = ''
    await loadFavorites(true)
    emit('favoritesChanged', 'tracks')
}

function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') open.value = false
}

watch(open, (isOpen) => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    if (!isOpen) return
    error.value = ''
    void loadFavorites()
    if (props.scope === 'deezer' && query.value.trim()) void runSearch()
    void nextTick(() => {
        document
            .querySelector<HTMLInputElement>('input[data-music-search-input]')
            ?.focus()
    })
})

onMounted(() => {
    window.addEventListener('keydown', closeOnEscape)
    void loadFavorites()
})

onBeforeUnmount(() => {
    window.removeEventListener('keydown', closeOnEscape)
    if (searchTimer) clearTimeout(searchTimer)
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
                        <h2
                            class="mb-10 text-3xl font-bold leading-none text-zinc-100"
                        >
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
                        <p v-if="loading" class="text-zinc-400">
                            {{ searching ? 'Поиск…' : 'Загрузка…' }}
                        </p>
                        <p
                            v-if="error"
                            class="rounded-xl bg-red-950 px-4 py-3 text-red-200"
                        >
                            {{ error }}
                        </p>
                        <p
                            v-if="
                                !loading &&
                                !error &&
                                scope === 'deezer' &&
                                !hasQuery
                            "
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
                            {{
                                hasQuery
                                    ? 'Ничего не найдено.'
                                    : 'В медиатеке пока ничего нет.'
                            }}
                        </p>

                        <template
                            v-if="
                                !loading &&
                                !(scope === 'deezer' && !hasQuery)
                            "
                        >
                            <section v-if="artists.length">
                                <h2
                                    class="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-400"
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
                                            @click="
                                                toggleFavoriteArtist(artist.raw)
                                            "
                                            class="absolute right-0 top-0 cursor-pointer rounded-full border border-amber-400/30 bg-zinc-950/80 p-3 transition-colors hover:border-amber-400/60 hover:bg-zinc-950"
                                            :aria-label="
                                                artist.favorite
                                                    ? 'Удалить из избранного'
                                                    : 'Добавить в избранное'
                                            "
                                        >
                                            <Heart
                                                :class="
                                                    heartClass(artist.favorite)
                                                "
                                                class="size-6"
                                            />
                                        </button>
                                    </article>
                                </div>
                            </section>

                            <section v-if="tracks.length">
                                <h2
                                    class="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-400"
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
                                            @click="
                                                toggleFavoriteTrack(track.raw)
                                            "
                                            class="shrink-0 rounded-full p-2 transition-colors hover:bg-zinc-700"
                                            :aria-label="
                                                track.favorite
                                                    ? 'Удалить из избранного'
                                                    : 'Добавить в избранное'
                                            "
                                        >
                                            <Heart
                                                :class="
                                                    heartClass(track.favorite)
                                                "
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
