import { computed, onBeforeUnmount, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { formatTrackArtists } from '@/entities/track'
import {
    musicKeys,
    queryErrorMessage,
    searchMusic,
    useFavoriteArtistMutation,
    useFavoriteTrackMutation,
    useFavoritesQuery,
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
    const displayQuery = ref('')
    const actionError = ref('')
    const favoritesQuery = useFavoritesQuery()
    const favoriteArtistMutation = useFavoriteArtistMutation()
    const favoriteTrackMutation = useFavoriteTrackMutation()
    let searchTimer: ReturnType<typeof setTimeout> | undefined

    const searchEnabled = computed(
        () => options.scope() === 'deezer' && displayQuery.value.length > 0
    )
    const searchQuery = useQuery({
        queryKey: computed(() => musicKeys.search(displayQuery.value)),
        queryFn: () => searchMusic(displayQuery.value),
        enabled: searchEnabled,
    })

    const title = computed(() =>
        options.scope() === 'deezer' ? 'Глобальный поиск' : 'Поиск по медиатеке'
    )

    const placeholder = computed(() =>
        options.scope() === 'deezer' ? 'Исполнители и треки Deezer' : 'Поиск в медиатеке'
    )

    const searching = computed(
        () => searchEnabled.value && (searchQuery.isPending.value || searchQuery.isFetching.value)
    )
    const loadingFavorites = computed(
        () =>
            !favoritesQuery.data.value &&
            (favoritesQuery.isPending.value || favoritesQuery.isFetching.value)
    )
    const loading = computed(() => searching.value || loadingFavorites.value)
    const error = computed(() => {
        if (actionError.value) return actionError.value
        if (searchEnabled.value && searchQuery.error.value) {
            return queryErrorMessage(searchQuery.error.value, 'Ошибка поиска')
        }
        if (!searchEnabled.value && favoritesQuery.error.value) {
            return queryErrorMessage(favoritesQuery.error.value, 'Ошибка загрузки')
        }
        return ''
    })
    const normalizedQuery = computed(() => query.value.trim().toLowerCase())
    const hasQuery = computed(() => normalizedQuery.value.length > 0)

    const favoriteArtists = computed<FavoriteArtist[]>(
        () => favoritesQuery.data.value?.artists ?? []
    )
    const favoriteTracks = computed<FavoriteTrackProgress[]>(
        () => favoritesQuery.data.value?.tracks ?? []
    )
    const deezerArtists = computed<DeezerArtist[]>(() =>
        searchEnabled.value ? (searchQuery.data.value?.artists ?? []) : []
    )
    const deezerTracks = computed<DeezerTrack[]>(() =>
        searchEnabled.value ? (searchQuery.data.value?.tracks ?? []) : []
    )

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
        return favoriteTracks.value.filter((track) => {
            const artistNames = track.artists?.map((artist) => artist.name) ?? []
            return [
                track.title,
                track.artistName,
                ...artistNames,
                track.albumTitle,
            ].some((value) => value?.toLowerCase().includes(normalizedQuery.value))
        })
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
            artistName: formatTrackArtists(track) || (track.artistName ?? ''),
            artistId:
                track.artistDeezerId ??
                track.artists?.find((artist) => artist.deezerId)?.deezerId ??
                undefined,
            image: track.albumCoverMedium || track.albumCover || '',
            favorite: true,
            raw: track,
        }))
    })

    async function loadFavorites(_silent = false) {
        if (!favoritesQuery.data.value) {
            if (!favoritesQuery.isFetching.value) await favoritesQuery.refetch()
            return
        }
        if (favoritesQuery.isStale.value && !favoritesQuery.isFetching.value) {
            await favoritesQuery.refetch()
        }
    }

    async function runSearch() {
        if (options.scope() !== 'deezer') return
        const value = query.value.trim()
        actionError.value = ''
        if (displayQuery.value === value) {
            if (value && (searchQuery.isError.value || searchQuery.isStale.value)) {
                await searchQuery.refetch()
            }
            return
        }
        displayQuery.value = value
    }

    function scheduleSearch() {
        if (searchTimer) clearTimeout(searchTimer)
        if (options.scope() !== 'deezer') return
        searchTimer = setTimeout(() => {
            searchTimer = undefined
            void runSearch()
        }, 300)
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
                await favoriteArtistMutation.mutateAsync({
                    action: 'remove',
                    deezerId: id,
                })
            } else {
                await favoriteArtistMutation.mutateAsync({
                    action: 'add',
                    artist,
                })
            }
            actionError.value = ''
            options.onFavoritesChanged?.('artists')
        } catch (reason) {
            actionError.value = queryErrorMessage(reason, 'Не удалось изменить избранное')
        }
    }

    async function toggleFavoriteTrack(track: DeezerTrack | FavoriteTrackProgress) {
        const isFavoriteTrack = 'deezerId' in track
        const id = isFavoriteTrack ? track.deezerId : String(track.id)
        if (isFavoriteTrack && !favoriteTrackIds.value.has(id)) return
        const isFavorite = favoriteTrackIds.value.has(id)
        try {
            if (isFavorite) {
                await favoriteTrackMutation.mutateAsync({
                    action: 'remove',
                    deezerId: id,
                })
            } else {
                await favoriteTrackMutation.mutateAsync({
                    action: 'add',
                    track,
                })
            }
            actionError.value = ''
            options.onFavoritesChanged?.('tracks')
        } catch (reason) {
            actionError.value = queryErrorMessage(reason, 'Не удалось изменить избранное')
        }
    }

    function prepareOpen() {
        actionError.value = ''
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
