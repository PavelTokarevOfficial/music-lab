import { computed, onMounted, ref } from 'vue'
import {
    addFavoriteTrack,
    fetchFavorites,
    fetchHome,
    removeFavoriteTrack,
    retryTrack,
    setTrackAnalysis,
    useMusicRealtime,
    type AnalysisKind,
    type DeezerAlbum,
    type DeezerArtist,
    type DeezerChartPlaylist,
    type DeezerGenre,
    type DeezerTrack,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/api'
import type { ArtistGridItem } from '@/entities/artist'
import type { MediaGridItem } from '@/shared/ui/media-grid'
import { usePlayerStore, type PlayerTrack } from '@/widgets/player'

export function useHome() {
    const player = usePlayerStore()
    const tracks = ref<DeezerTrack[]>([])
    const albums = ref<DeezerAlbum[]>([])
    const artists = ref<DeezerArtist[]>([])
    const charts = ref<DeezerChartPlaylist[]>([])
    const genres = ref<DeezerGenre[]>([])
    const favoriteTracks = ref<FavoriteTrackProgress[]>([])
    const pendingFavoriteIds = ref<string[]>([])
    const loading = ref(true)
    const error = ref('')
    const toggleError = ref('')
    const pendingAnalysisKey = ref<string | null>(null)
    const analysisError = ref('')

    const artistItems = computed<ArtistGridItem[]>(() =>
        artists.value.map((artist) => ({
            id: String(artist.id),
            name: artist.name,
            image: artist.picture_big || artist.picture_medium || artist.picture || '',
        }))
    )

    const albumItems = computed<MediaGridItem[]>(() =>
        albums.value.map((album) => ({
            id: `album-${album.id}`,
            title: album.title,
            subtitle: album.artist?.name,
            image: album.cover_big || album.cover_medium || album.cover || '',
            to: `/albums/${album.id}`,
        }))
    )

    const chartItems = computed<MediaGridItem[]>(() =>
        charts.value.map((chart) => ({
            id: `chart-${chart.id}`,
            title: chart.title,
            subtitle: chart.nb_tracks ? `${chart.nb_tracks} треков` : 'Чарт',
            image: chart.picture_big || chart.picture_medium || chart.picture || '',
            to: `/charts/${chart.id}`,
        }))
    )

    const genreItems = computed<MediaGridItem[]>(() =>
        genres.value.map((genre) => ({
            id: `genre-${genre.id}`,
            title: genre.name,
            subtitle: 'Жанр',
            image: genre.picture_big || genre.picture_medium || genre.picture || '',
            to: `/genres/${genre.id}`,
        }))
    )

    const favoriteIds = computed(() => favoriteTracks.value.map((track) => track.deezerId))
    const actionError = computed(() => toggleError.value || analysisError.value)
    const currentTrackId = computed(() => player.currentTrack?.deezerId ?? null)
    const isPlaying = computed(() => player.isPlaying)

    function applySnapshot(snapshot: MusicSnapshot) {
        favoriteTracks.value = snapshot.tracks
    }

    function applyTrack(updated: FavoriteTrackProgress) {
        const index = favoriteTracks.value.findIndex((item) => item.deezerId === updated.deezerId)
        if (index >= 0) {
            favoriteTracks.value[index] = { ...favoriteTracks.value[index], ...updated }
        } else {
            favoriteTracks.value.unshift(updated)
        }
    }

    useMusicRealtime({
        onSnapshot: applySnapshot,
        onTrack: applyTrack,
    })

    async function load() {
        loading.value = true
        error.value = ''
        try {
            const [home, favorites] = await Promise.all([fetchHome(), fetchFavorites()])
            tracks.value = (home.tracks ?? []).slice(0, 12)
            albums.value = (home.albums ?? []).slice(0, 10)
            artists.value = (home.artists ?? []).slice(0, 10)
            charts.value = (home.charts ?? []).slice(0, 10)
            genres.value = (home.genres ?? []).slice(0, 10)
            favoriteTracks.value = favorites.tracks ?? []
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Не удалось загрузить главную'
        } finally {
            loading.value = false
        }
    }

    function toPlayerTrack(track: DeezerTrack): PlayerTrack {
        const id = String(track.id)
        const favorite = favoriteTracks.value.find((item) => item.deezerId === id)
        if (favorite?.publicUrl) {
            return {
                deezerId: favorite.deezerId,
                title: favorite.title,
                artistName: favorite.artistName,
                albumCoverMedium: favorite.albumCoverMedium,
                albumCover: favorite.albumCover,
                publicUrl: favorite.publicUrl,
            }
        }
        return {
            deezerId: id,
            title: track.title,
            artistName: track.artist?.name,
            albumCoverMedium: track.album?.cover_medium,
            albumCover: track.album?.cover,
            publicUrl: track.preview ?? null,
            isPreview: true,
        }
    }

    function playTrack(track: DeezerTrack) {
        player.playFromQueue(tracks.value.map(toPlayerTrack), toPlayerTrack(track))
    }

    function pauseTrack() {
        if (player.isPlaying) player.toggle()
    }

    async function toggleFavorite(track: DeezerTrack) {
        const id = String(track.id)
        if (pendingFavoriteIds.value.includes(id)) return
        pendingFavoriteIds.value = [...pendingFavoriteIds.value, id]
        toggleError.value = ''
        try {
            if (favoriteIds.value.includes(id)) {
                await removeFavoriteTrack(id)
            } else {
                await addFavoriteTrack(track)
            }
            const favorites = await fetchFavorites()
            favoriteTracks.value = favorites.tracks ?? []
        } catch (reason) {
            toggleError.value =
                reason instanceof Error ? reason.message : 'Не удалось изменить избранное'
        } finally {
            pendingFavoriteIds.value = pendingFavoriteIds.value.filter((item) => item !== id)
        }
    }

    async function startAnalysis(track: FavoriteTrackProgress, kind: AnalysisKind) {
        if (pendingAnalysisKey.value) return
        pendingAnalysisKey.value = `${track.deezerId}:${kind}`
        analysisError.value = ''
        try {
            await setTrackAnalysis(track.deezerId, kind, 'start')
        } catch (reason) {
            analysisError.value =
                reason instanceof Error ? reason.message : 'Не удалось запустить анализ'
        } finally {
            pendingAnalysisKey.value = null
        }
    }

    async function retryDownload(track: FavoriteTrackProgress) {
        if (pendingAnalysisKey.value) return
        pendingAnalysisKey.value = `${track.deezerId}:download`
        analysisError.value = ''
        try {
            await retryTrack(track.deezerId)
        } catch (reason) {
            analysisError.value =
                reason instanceof Error ? reason.message : 'Не удалось повторить скачивание'
        } finally {
            pendingAnalysisKey.value = null
        }
    }

    onMounted(() => {
        void load()
    })

    return {
        tracks,
        artistItems,
        albumItems,
        chartItems,
        genreItems,
        favoriteTracks,
        pendingFavoriteIds,
        pendingAnalysisKey,
        currentTrackId,
        isPlaying,
        loading,
        error,
        actionError,
        load,
        playTrack,
        pauseTrack,
        toggleFavorite,
        startAnalysis,
        retryDownload,
    }
}
