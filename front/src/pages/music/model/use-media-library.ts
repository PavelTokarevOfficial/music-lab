import { computed, onMounted, ref } from 'vue'
import {
    fetchFavorites,
    fetchLibraryAlbums,
    fetchLibraryPlaylists,
    removeFavoriteArtist,
    removeFavoriteTrack,
    useMusicRealtime,
    type FavoriteArtist,
    type FavoritePlaylist,
    type FavoriteTrackProgress,
    type LibraryAlbum,
    type MusicSnapshot,
} from '@/shared/api'
import type { ArtistGridItem } from '@/entities/artist'
import { computeTrackQueueStats, type TrackQueueStatsData } from '@/entities/track'
import type { MediaGridItem } from '@/shared/ui/media-grid'
import { usePlayerStore } from '@/widgets/player'
import { useTrackAnalysisActions } from './use-track-analysis-actions'

const TRACK_PREVIEW_LIMIT = 12
const SECTION_PREVIEW_LIMIT = 10

export function useMediaLibrary() {
    const player = usePlayerStore()
    const artists = ref<FavoriteArtist[]>([])
    const tracks = ref<FavoriteTrackProgress[]>([])
    const albums = ref<LibraryAlbum[]>([])
    const playlists = ref<FavoritePlaylist[]>([])
    const loading = ref(true)
    const error = ref('')
    const {
        pendingActionKey: pendingAnalysisKey,
        error: analysisError,
        startAnalysis,
        retryDownload,
        isAdmin,
        deletingKey,
        deleteTrackPermanently: deleteFromDb,
    } = useTrackAnalysisActions()

    const stats = computed<TrackQueueStatsData>(() => computeTrackQueueStats(tracks.value))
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
            subtitle: [album.artistName, `${album.trackCount} треков`]
                .filter(Boolean)
                .join(' · '),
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

    function applySnapshot(snapshot: MusicSnapshot) {
        tracks.value = snapshot.tracks
    }

    function applyTrack(track: FavoriteTrackProgress) {
        const index = tracks.value.findIndex((item) => item.deezerId === track.deezerId)
        if (index >= 0) {
            tracks.value[index] = { ...tracks.value[index], ...track }
        } else {
            tracks.value.unshift(track)
        }
    }

    useMusicRealtime({
        onSnapshot: applySnapshot,
        onTrack: applyTrack,
    })

    async function load(options: { silent?: boolean } = {}) {
        if (!options.silent) loading.value = true
        error.value = ''
        try {
            const [result, albumsResult, playlistsResult] = await Promise.all([
                fetchFavorites(),
                fetchLibraryAlbums({ index: 0, limit: SECTION_PREVIEW_LIMIT }),
                fetchLibraryPlaylists({ index: 0, limit: SECTION_PREVIEW_LIMIT }),
            ])
            artists.value = result.artists ?? []
            tracks.value = result.tracks ?? []
            albums.value = albumsResult.items
            playlists.value = playlistsResult.items
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Ошибка загрузки'
        } finally {
            if (!options.silent) loading.value = false
        }
    }

    function onFavoritesChanged() {
        void load({ silent: true })
    }

    function playTrack(track: FavoriteTrackProgress) {
        player.playFromQueue(tracks.value, track)
    }

    function pauseTrack() {
        if (player.isPlaying) player.toggle()
    }

    async function removeTrack(track: FavoriteTrackProgress) {
        try {
            await removeFavoriteTrack(track.deezerId)
            await load({ silent: true })
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Не удалось удалить трек'
        }
    }

    async function deleteTrackPermanently(track: FavoriteTrackProgress) {
        if (!(await deleteFromDb(track))) return
        tracks.value = tracks.value.filter((item) => item.deezerId !== track.deezerId)
        await load({ silent: true })
    }

    async function removeArtist(artist: ArtistGridItem) {
        try {
            await removeFavoriteArtist(artist.id)
            await load({ silent: true })
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Не удалось удалить артиста'
        }
    }

    onMounted(() => {
        void load()
    })

    return {
        artistItems: previewArtistItems,
        tracks: previewTracks,
        loading,
        error,
        stats,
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
