import { computed, ref } from 'vue'
import {
    fetchLibraryAlbums,
    fetchLibraryArtists,
    fetchLibraryPlaylists,
    fetchLibraryTracks,
    removeFavoriteArtist,
    removeFavoriteTrack,
    useMusicRealtime,
    type FavoriteArtist,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/api'
import type { ArtistGridItem } from '@/entities/artist'
import type { MediaGridItem } from '@/shared/ui/media-grid'
import { usePaginatedList } from '@/shared/lib/use-paginated-list'
import { usePlayerStore } from '@/widgets/player'
import { useTrackAnalysisActions } from './use-track-analysis-actions'

const TRACK_PAGE_LIMIT = 12
const SECTION_PAGE_LIMIT = 10

export function useLibraryTracksList(enabled: () => boolean = () => true) {
    const player = usePlayerStore()
    const list = usePaginatedList<FavoriteTrackProgress>(
        (offset) => fetchLibraryTracks({ index: offset, limit: TRACK_PAGE_LIMIT }),
        { errorMessage: 'Не удалось загрузить треки', enabled }
    )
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

    useMusicRealtime({
        onSnapshot(snapshot: MusicSnapshot) {
            const byId = new Map(snapshot.tracks.map((track) => [track.deezerId, track]))
            list.items.value = list.items.value
                .filter((track) => byId.has(track.deezerId))
                .map((track) => byId.get(track.deezerId) ?? track)
        },
        onTrack(track: FavoriteTrackProgress) {
            list.items.value = list.items.value.map((item) =>
                item.deezerId === track.deezerId ? { ...item, ...track } : item
            )
        },
    })

    function playTrack(track: FavoriteTrackProgress) {
        player.playFromQueue(list.items.value, track)
    }

    function pauseTrack() {
        if (player.isPlaying) player.toggle()
    }

    async function removeTrack(track: FavoriteTrackProgress) {
        actionError.value = ''
        try {
            await removeFavoriteTrack(track.deezerId)
            list.items.value = list.items.value.filter((item) => item.deezerId !== track.deezerId)
        } catch (reason) {
            actionError.value =
                reason instanceof Error ? reason.message : 'Не удалось удалить трек'
        }
    }

    async function deleteTrackPermanently(track: FavoriteTrackProgress) {
        if (!(await deleteFromDb(track))) return
        list.items.value = list.items.value.filter((item) => item.deezerId !== track.deezerId)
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
    const list = usePaginatedList<FavoriteArtist>(
        (offset) => fetchLibraryArtists({ index: offset, limit: SECTION_PAGE_LIMIT }),
        { errorMessage: 'Не удалось загрузить артистов', enabled }
    )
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
            await removeFavoriteArtist(artist.id)
            list.items.value = list.items.value.filter((item) => item.deezerId !== artist.id)
        } catch (reason) {
            actionError.value =
                reason instanceof Error ? reason.message : 'Не удалось удалить артиста'
        }
    }

    return { ...list, artists, actionError, removeArtist }
}

export function useLibraryAlbumsList(enabled: () => boolean = () => true) {
    const list = usePaginatedList(
        (offset) => fetchLibraryAlbums({ index: offset, limit: SECTION_PAGE_LIMIT }),
        { errorMessage: 'Не удалось загрузить альбомы', enabled }
    )

    const albumItems = computed<MediaGridItem[]>(() =>
        list.items.value.map((album) => ({
            id: album.id,
            title: album.title,
            subtitle: [album.artistName, `${album.trackCount} треков`]
                .filter(Boolean)
                .join(' · '),
            image: album.coverBig || album.coverMedium,
            to: `/music/albums/${album.id}`,
        }))
    )

    return { ...list, albumItems }
}

export function useLibraryPlaylistsList(enabled: () => boolean = () => true) {
    const list = usePaginatedList(
        (offset) => fetchLibraryPlaylists({ index: offset, limit: SECTION_PAGE_LIMIT }),
        { errorMessage: 'Не удалось загрузить плейлисты', enabled }
    )

    const playlistItems = computed<MediaGridItem[]>(() =>
        list.items.value.map((playlist) => ({
            id: playlist.deezerId,
            title: playlist.title,
            subtitle: playlist.nbTracks ? `${playlist.nbTracks} треков` : 'Плейлист',
            image:
                playlist.pictureBig || playlist.pictureMedium || playlist.picture || playlist.pictureSmall,
            to: `/music/playlists/${playlist.deezerId}`,
        }))
    )

    return { ...list, playlistItems }
}
