import { computed, onBeforeUnmount, ref } from 'vue'
import {
    addFavoriteArtist,
    addFavoriteTrack,
    fetchFavorites,
    removeFavoriteArtist,
    removeFavoriteTrack,
    searchMusic,
    type DeezerArtist,
    type DeezerTrack,
    type FavoriteArtist,
    type FavoriteTrackProgress,
} from '@/shared/api'

export type MusicSearchScope = 'deezer' | 'library'
export type FavoriteKind = 'artists' | 'tracks'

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
    raw: DeezerTrack | FavoriteTrackProgress
}

export interface MusicSearchOptions {
    scope: () => MusicSearchScope
    onFavoritesChanged?: (kind: FavoriteKind) => void
}

export function useMusicSearch(options: MusicSearchOptions) {
    const query = ref('')
    const searching = ref(false)
    const loadingFavorites = ref(false)
    const favoritesLoaded = ref(false)
    const error = ref('')
    const deezerArtists = ref<DeezerArtist[]>([])
    const deezerTracks = ref<DeezerTrack[]>([])
    const favoriteArtists = ref<FavoriteArtist[]>([])
    const favoriteTracks = ref<FavoriteTrackProgress[]>([])
    let searchTimer: ReturnType<typeof setTimeout> | undefined
    let searchRequest = 0

    const title = computed(() =>
        options.scope() === 'deezer' ? 'Глобальный поиск' : 'Поиск по медиатеке'
    )

    const placeholder = computed(() =>
        options.scope() === 'deezer' ? 'Исполнители и треки Deezer' : 'Поиск в медиатеке'
    )

    const loading = computed(() => searching.value || loadingFavorites.value)
    const normalizedQuery = computed(() => query.value.trim().toLowerCase())
    const hasQuery = computed(() => normalizedQuery.value.length > 0)

    const favoriteArtistIds = computed(
        () => new Set(favoriteArtists.value.map((artist) => artist.deezerId))
    )
    const favoriteTrackIds = computed(
        () => new Set(favoriteTracks.value.map((track) => track.deezerId))
    )

    const libraryArtists = computed(() => {
        if (!normalizedQuery.value) return favoriteArtists.value
        return favoriteArtists.value.filter((artist) =>
            artist.name.toLowerCase().includes(normalizedQuery.value)
        )
    })

    const libraryTracks = computed(() => {
        if (!normalizedQuery.value) return favoriteTracks.value
        return favoriteTracks.value.filter((track) =>
            [track.title, track.artistName, track.albumTitle].some((value) =>
                value?.toLowerCase().includes(normalizedQuery.value)
            )
        )
    })

    const artists = computed<ArtistItem[]>(() => {
        if (options.scope() === 'deezer') {
            return deezerArtists.value.map((artist) => ({
                id: String(artist.id),
                name: artist.name,
                image: artist.picture_big || artist.picture_medium || artist.picture || '',
                favorite: favoriteArtistIds.value.has(String(artist.id)),
                raw: artist,
            }))
        }
        return libraryArtists.value.map((artist) => ({
            id: artist.deezerId,
            name: artist.name,
            image: artist.pictureBig || artist.pictureMedium || artist.picture || '',
            favorite: true,
            raw: artist,
        }))
    })

    const tracks = computed<TrackItem[]>(() => {
        if (options.scope() === 'deezer') {
            return deezerTracks.value.map((track) => ({
                id: String(track.id),
                title: track.title,
                artistName: track.artist?.name ?? '',
                artistId: track.artist?.id != null ? String(track.artist.id) : undefined,
                image: track.album?.cover_medium || track.album?.cover || '',
                favorite: favoriteTrackIds.value.has(String(track.id)),
                raw: track,
            }))
        }
        return libraryTracks.value.map((track) => ({
            id: track.deezerId,
            title: track.title,
            artistName: track.artistName ?? '',
            artistId: track.artistDeezerId ? String(track.artistDeezerId) : undefined,
            image: track.albumCoverMedium || track.albumCover || '',
            favorite: true,
            raw: track,
        }))
    })

    async function loadFavorites(silent = false) {
        const showLoader = !silent && !favoritesLoaded.value
        if (showLoader) loadingFavorites.value = true
        try {
            const result = await fetchFavorites()
            favoriteArtists.value = result.artists ?? []
            favoriteTracks.value = result.tracks ?? []
            favoritesLoaded.value = true
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Ошибка загрузки'
        } finally {
            if (showLoader) loadingFavorites.value = false
        }
    }

    async function runSearch() {
        if (options.scope() !== 'deezer') return
        const value = query.value.trim()
        const requestId = ++searchRequest
        if (!value) {
            deezerArtists.value = []
            deezerTracks.value = []
            searching.value = false
            return
        }
        searching.value = true
        error.value = ''
        try {
            const result = await searchMusic(value)
            if (requestId !== searchRequest) return
            deezerArtists.value = result.artists ?? []
            deezerTracks.value = result.tracks ?? []
        } catch (reason) {
            if (requestId !== searchRequest) return
            error.value = reason instanceof Error ? reason.message : 'Ошибка поиска'
        } finally {
            if (requestId === searchRequest) searching.value = false
        }
    }

    function scheduleSearch() {
        if (searchTimer) clearTimeout(searchTimer)
        if (options.scope() !== 'deezer') return
        searchTimer = setTimeout(runSearch, 300)
    }

    function onQueryInput(value: string | number) {
        query.value = String(value)
        if (options.scope() === 'deezer') scheduleSearch()
    }

    async function toggleFavoriteArtist(artist: DeezerArtist | FavoriteArtist) {
        const isFavoriteArtist = 'deezerId' in artist
        const id = isFavoriteArtist ? artist.deezerId : String(artist.id)
        if (isFavoriteArtist && !favoriteArtistIds.value.has(id)) return
        const isFavorite = favoriteArtistIds.value.has(id)
        try {
            if (isFavorite) {
                await removeFavoriteArtist(id)
            } else {
                await addFavoriteArtist(artist)
            }
            error.value = ''
            await loadFavorites(true)
            options.onFavoritesChanged?.('artists')
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Не удалось изменить избранное'
        }
    }

    async function toggleFavoriteTrack(track: DeezerTrack | FavoriteTrackProgress) {
        const isFavoriteTrack = 'deezerId' in track
        const id = isFavoriteTrack ? track.deezerId : String(track.id)
        if (isFavoriteTrack && !favoriteTrackIds.value.has(id)) return
        const isFavorite = favoriteTrackIds.value.has(id)
        try {
            if (isFavorite) {
                await removeFavoriteTrack(id)
            } else {
                await addFavoriteTrack(track)
            }
            error.value = ''
            await loadFavorites(true)
            options.onFavoritesChanged?.('tracks')
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Не удалось изменить избранное'
        }
    }

    function prepareOpen() {
        error.value = ''
        void loadFavorites()
        if (options.scope() === 'deezer' && query.value.trim()) {
            void runSearch()
        }
    }

    onBeforeUnmount(() => {
        if (searchTimer) clearTimeout(searchTimer)
    })

    return {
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
    }
}
