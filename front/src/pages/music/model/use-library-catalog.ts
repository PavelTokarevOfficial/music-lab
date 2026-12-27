import { computed, ref } from 'vue'
import {
    fetchLibraryAlbums,
    fetchLibraryArtists,
    fetchLibraryPlaylists,
    fetchLibraryTracks,
    musicKeys,
    queryErrorMessage,
    useFavoriteArtistMutation,
    useFavoriteTrackMutation,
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

const TRACK_PAGE_LIMIT = 12
const SECTION_PAGE_LIMIT = 10

export function useLibraryTracksList(enabled: () => boolean = () => true) {
    const player = usePlayerStore()
    const list = usePaginatedQuery<PagedResult<FavoriteTrackProgress>>({
        queryKey: musicKeys.libraryTracks(TRACK_PAGE_LIMIT),
        fetchPage: (offset) => fetchLibraryTracks({ index: offset, limit: TRACK_PAGE_LIMIT }),
        errorMessage: 'Не удалось загрузить треки',
        enabled,
    })
    const favoriteTrackMutation = useFavoriteTrackMutation()
    const actionError = ref('')
    const {
        pendingActionKey: pendingAnalysisKey,
        error: analysisError,
        startAnalysis,
        retryDownload,
        isAdmin,
        deletingKey,
        deleteTrackPermanently: deleteFromDb,
    } = useTrackAnalysisActions()
    const currentTrackId = computed(() => player.currentTrack?.deezerId ?? null)
    const isPlaying = computed(() => player.isPlaying)

    function playTrack(track: FavoriteTrackProgress) {
        player.playFromQueue(list.items.value, track)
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

    return {
        ...list,
        actionError: computed(() => actionError.value || analysisError.value),
        currentTrackId,
        isPlaying,
        isAdmin,
        deletingKey,
        playTrack,
        pauseTrack,
        removeTrack,
        deleteTrackPermanently,
        pendingAnalysisKey,
        startAnalysis,
        retryDownload,
    }
}

export function useLibraryArtistsList(enabled: () => boolean = () => true) {
    const list = usePaginatedQuery<PagedResult<FavoriteArtist>>({
        queryKey: musicKeys.libraryArtists(SECTION_PAGE_LIMIT),
        fetchPage: (offset) => fetchLibraryArtists({ index: offset, limit: SECTION_PAGE_LIMIT }),
        errorMessage: 'Не удалось загрузить артистов',
        enabled,
    })
    const favoriteArtistMutation = useFavoriteArtistMutation()
    const actionError = ref('')

    const artists = computed<ArtistGridItem[]>(() =>
        list.items.value.map((artist) => ({
            id: artist.deezerId,
            name: artist.name,
            image: artist.pictureBig || artist.pictureMedium || artist.picture || '',
            favorite: true,
        }))
    )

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

    return { ...list, artists, actionError, removeArtist }
}

export function useLibraryAlbumsList(enabled: () => boolean = () => true) {
    const list = usePaginatedQuery<PagedResult<LibraryAlbum>>({
        queryKey: musicKeys.libraryAlbums(SECTION_PAGE_LIMIT),
        fetchPage: (offset) => fetchLibraryAlbums({ index: offset, limit: SECTION_PAGE_LIMIT }),
        errorMessage: 'Не удалось загрузить альбомы',
        enabled,
    })

    const albumItems = computed<MediaGridItem[]>(() =>
        list.items.value.map((album) => ({
            id: album.id,
            title: album.title,
            subtitle: [album.artistName, `${album.trackCount} треков`].filter(Boolean).join(' · '),
            image: album.coverBig || album.coverMedium,
            to: `/music/albums/${album.id}`,
        }))
    )

    return { ...list, albumItems }
}

export function useLibraryPlaylistsList(enabled: () => boolean = () => true) {
    const list = usePaginatedQuery<PagedResult<FavoritePlaylist>>({
        queryKey: musicKeys.libraryPlaylists(SECTION_PAGE_LIMIT),
        fetchPage: (offset) => fetchLibraryPlaylists({ index: offset, limit: SECTION_PAGE_LIMIT }),
        errorMessage: 'Не удалось загрузить плейлисты',
        enabled,
    })

    const playlistItems = computed<MediaGridItem[]>(() =>
        list.items.value.map((playlist) => ({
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

    return { ...list, playlistItems }
}
