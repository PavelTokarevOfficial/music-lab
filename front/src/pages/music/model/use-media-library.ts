import { computed, ref } from 'vue'
import {
    fetchLibraryAlbums,
    fetchLibraryPlaylists,
    musicKeys,
    queryErrorMessage,
    useFavoriteArtistMutation,
    useFavoriteTrackMutation,
    useFavoritesQuery,
    type FavoriteArtist,
    type FavoritePlaylist,
    type FavoriteTrackProgress,
    type LibraryAlbum,
    type PagedResult,
} from '@/shared/api'
import type { ArtistGridItem } from '@/entities/artist'
import type { MediaGridItem } from '@/shared/ui/media-grid'
import { usePaginatedQuery } from '@/shared/lib/use-paginated-query'
import { usePlayerStore } from '@/widgets/player'
import { useTrackAnalysisActions } from './use-track-analysis-actions'

const TRACK_PREVIEW_LIMIT = 12
const SECTION_PREVIEW_LIMIT = 10

export function useMediaLibrary() {
    const player = usePlayerStore()
    const favoritesQuery = useFavoritesQuery()
    const albumsList = usePaginatedQuery<PagedResult<LibraryAlbum>>({
        queryKey: musicKeys.libraryAlbums(SECTION_PREVIEW_LIMIT),
        fetchPage: (offset) => fetchLibraryAlbums({ index: offset, limit: SECTION_PREVIEW_LIMIT }),
        errorMessage: 'Ошибка загрузки',
    })
    const playlistsList = usePaginatedQuery<PagedResult<FavoritePlaylist>>({
        queryKey: musicKeys.libraryPlaylists(SECTION_PREVIEW_LIMIT),
        fetchPage: (offset) =>
            fetchLibraryPlaylists({ index: offset, limit: SECTION_PREVIEW_LIMIT }),
        errorMessage: 'Ошибка загрузки',
    })
    const favoriteTrackMutation = useFavoriteTrackMutation()
    const favoriteArtistMutation = useFavoriteArtistMutation()
    const actionError = ref('')

    const favoritesLoading = computed(() => favoritesQuery.isPending.value)
    const error = computed(() => {
        if (actionError.value) return actionError.value
        if (favoritesQuery.error.value) {
            return queryErrorMessage(favoritesQuery.error.value, 'Ошибка загрузки')
        }
        if (albumsList.error.value) return albumsList.error.value
        if (playlistsList.error.value) return playlistsList.error.value
        return ''
    })
    const {
        pendingActionKey: pendingAnalysisKey,
        error: analysisError,
        startAnalysis,
        retryDownload,
        isAdmin,
        deletingKey,
        deleteTrackPermanently: deleteFromDb,
    } = useTrackAnalysisActions()

    const artists = computed<FavoriteArtist[]>(() => favoritesQuery.data.value?.artists ?? [])
    const tracks = computed<FavoriteTrackProgress[]>(() => favoritesQuery.data.value?.tracks ?? [])
    const albums = computed<LibraryAlbum[]>(() => albumsList.items.value)
    const playlists = computed<FavoritePlaylist[]>(() => playlistsList.items.value)

    const currentTrackId = computed(() => player.currentTrack?.deezerId ?? null)
    const isPlaying = computed(() => player.isPlaying)

    const previewTracks = computed(() => tracks.value.slice(0, TRACK_PREVIEW_LIMIT))

    const artistItems = computed<ArtistGridItem[]>(() =>
        artists.value.map((artist) => ({
            id: artist.deezerId,
            name: artist.name,
            image: artist.pictureBig || artist.pictureMedium || artist.picture || '',
            favorite: true,
        }))
    )
    const previewArtistItems = computed(() => artistItems.value.slice(0, SECTION_PREVIEW_LIMIT))

    const albumItems = computed<MediaGridItem[]>(() =>
        albums.value.slice(0, SECTION_PREVIEW_LIMIT).map((album) => ({
            id: album.id,
            title: album.title,
            subtitle: [album.artistName, `${album.trackCount} треков`].filter(Boolean).join(' · '),
            image: album.coverBig || album.coverMedium,
            to: `/music/albums/${album.id}`,
        }))
    )

    const playlistItems = computed<MediaGridItem[]>(() =>
        playlists.value.slice(0, SECTION_PREVIEW_LIMIT).map((playlist) => ({
            id: playlist.deezerId,
            title: playlist.title,
            subtitle: playlist.nbTracks ? `${playlist.nbTracks} треков` : 'Плейлист',
            image:
                playlist.pictureBig ||
                playlist.pictureMedium ||
                playlist.picture ||
                playlist.pictureSmall,
            to: `/music/playlists/${playlist.deezerId}`,
        }))
    )

    function onFavoritesChanged() {
        // Search mutations patch and invalidate the shared query cache directly.
    }

    function playTrack(track: FavoriteTrackProgress) {
        player.playFromQueue(tracks.value, track)
    }

    function pauseTrack() {
        if (player.isPlaying) player.toggle()
    }

    async function removeTrack(track: FavoriteTrackProgress) {
        actionError.value = ''
        try {
            await favoriteTrackMutation.mutateAsync({
                action: 'remove',
                deezerId: track.deezerId,
            })
        } catch (reason) {
            actionError.value = queryErrorMessage(reason, 'Не удалось удалить трек')
        }
    }

    async function deleteTrackPermanently(track: FavoriteTrackProgress) {
        await deleteFromDb(track)
    }

    async function removeArtist(artist: ArtistGridItem) {
        actionError.value = ''
        try {
            await favoriteArtistMutation.mutateAsync({
                action: 'remove',
                deezerId: artist.id,
            })
        } catch (reason) {
            actionError.value = queryErrorMessage(reason, 'Не удалось удалить артиста')
        }
    }

    return {
        artistItems: previewArtistItems,
        tracks: previewTracks,
        favoritesLoading,
        albumsLoading: albumsList.loading,
        playlistsLoading: playlistsList.loading,
        error,
        currentTrackId,
        isPlaying,
        albumItems,
        playlistItems,
        onFavoritesChanged,
        playTrack,
        pauseTrack,
        removeTrack,
        deleteTrackPermanently,
        removeArtist,
        isAdmin,
        deletingKey,
        pendingAnalysisKey,
        analysisError,
        startAnalysis,
        retryDownload,
    }
}
