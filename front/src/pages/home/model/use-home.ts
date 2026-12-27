import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import {
    fetchHome,
    musicKeys,
    queryErrorMessage,
    useFavoriteTrackMutation,
    useFavoritesQuery,
    useRetryTrackMutation,
    useTrackAnalysisMutation,
    type AnalysisKind,
    type DeezerTrack,
    type FavoriteTrackProgress,
} from '@/shared/api'
import type { ArtistGridItem } from '@/entities/artist'
import type { MediaGridItem } from '@/shared/ui/media-grid'
import { usePlayerStore, type PlayerTrack } from '@/widgets/player'

export function useHome() {
    const player = usePlayerStore()
    const queryClient = useQueryClient()
    const homeQuery = useQuery({
        queryKey: musicKeys.home(),
        queryFn: fetchHome,
    })
    const favoritesQuery = useFavoritesQuery()
    const favoriteMutation = useFavoriteTrackMutation()
    const analysisMutation = useTrackAnalysisMutation()
    const retryMutation = useRetryTrackMutation()
    const pendingFavoriteIds = ref<string[]>([])
    const toggleError = ref('')
    const pendingAnalysisKey = ref<string | null>(null)
    const analysisError = ref('')

    const tracks = computed(() => (homeQuery.data.value?.tracks ?? []).slice(0, 12))
    const albums = computed(() => (homeQuery.data.value?.albums ?? []).slice(0, 10))
    const artists = computed(() => (homeQuery.data.value?.artists ?? []).slice(0, 10))
    const charts = computed(() => (homeQuery.data.value?.charts ?? []).slice(0, 10))
    const genres = computed(() => (homeQuery.data.value?.genres ?? []).slice(0, 10))
    const favoriteTracks = computed<FavoriteTrackProgress[]>(
        () => favoritesQuery.data.value?.tracks ?? []
    )
    const loading = computed(() => homeQuery.isPending.value || favoritesQuery.isPending.value)
    const error = computed(() => {
        if (homeQuery.error.value) {
            return queryErrorMessage(homeQuery.error.value, 'Не удалось загрузить главную')
        }
        if (favoritesQuery.error.value) {
            return queryErrorMessage(favoritesQuery.error.value, 'Не удалось загрузить главную')
        }
        return ''
    })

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

    async function load() {
        await Promise.all([
            queryClient.resetQueries({ queryKey: musicKeys.home() }),
            queryClient.resetQueries({ queryKey: musicKeys.favorites() }),
        ])
    }

    function toPlayerTrack(track: DeezerTrack): PlayerTrack {
        const id = String(track.id)
        const favorite = favoriteTracks.value.find((item) => item.deezerId === id)
        if (favorite?.publicUrl) {
            return {
                deezerId: favorite.deezerId,
                title: favorite.title,
                artistName: favorite.artistName,
                artists: favorite.artists,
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
                await favoriteMutation.mutateAsync({ action: 'remove', deezerId: id })
            } else {
                await favoriteMutation.mutateAsync({ action: 'add', track })
            }
        } catch (reason) {
            toggleError.value = queryErrorMessage(reason, 'Не удалось изменить избранное')
        } finally {
            pendingFavoriteIds.value = pendingFavoriteIds.value.filter((item) => item !== id)
        }
    }

    async function startAnalysis(track: FavoriteTrackProgress, kind: AnalysisKind) {
        if (pendingAnalysisKey.value) return
        pendingAnalysisKey.value = `${track.deezerId}:${kind}`
        analysisError.value = ''
        try {
            await analysisMutation.mutateAsync({
                deezerId: track.deezerId,
                kind,
                action: 'start',
            })
        } catch (reason) {
            analysisError.value = queryErrorMessage(reason, 'Не удалось запустить анализ')
        } finally {
            pendingAnalysisKey.value = null
        }
    }

    async function retryDownload(track: FavoriteTrackProgress) {
        if (pendingAnalysisKey.value) return
        pendingAnalysisKey.value = `${track.deezerId}:download`
        analysisError.value = ''
        try {
            await retryMutation.mutateAsync(track.deezerId)
        } catch (reason) {
            analysisError.value = queryErrorMessage(reason, 'Не удалось повторить скачивание')
        } finally {
            pendingAnalysisKey.value = null
        }
    }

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
