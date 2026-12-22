import { computed, onMounted, ref } from 'vue'
import { Disc3, ListMusic } from '@lucide/vue'
import {
    fetchFavorites,
    removeFavoriteArtist,
    removeFavoriteTrack,
    useMusicRealtime,
    type FavoriteArtist,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/api'
import type { ArtistGridItem } from '@/entities/artist'
import { computeTrackQueueStats, type TrackQueueStatsData } from '@/entities/track'
import type { MediaGridItem } from '@/shared/ui/media-grid'
import { usePlayerStore } from '@/widgets/player'

const placeholderAlbums: MediaGridItem[] = Array.from({ length: 5 }, (_, index) => ({
    id: `album-${index}`,
    title: 'Название альбома',
    subtitle: 'Исполнитель',
    icon: Disc3,
}))

const placeholderPlaylists: MediaGridItem[] = Array.from({ length: 5 }, (_, index) => ({
    id: `playlist-${index}`,
    title: 'Название плейлиста',
    subtitle: 'Плейлист',
    icon: ListMusic,
}))

export function useMediaLibrary() {
    const player = usePlayerStore()
    const artists = ref<FavoriteArtist[]>([])
    const tracks = ref<FavoriteTrackProgress[]>([])
    const loading = ref(true)
    const error = ref('')

    const stats = computed<TrackQueueStatsData>(() => computeTrackQueueStats(tracks.value))

    const artistItems = computed<ArtistGridItem[]>(() =>
        artists.value.map((artist) => ({
            id: artist.deezerId,
            name: artist.name,
            image: artist.pictureBig || artist.pictureMedium || artist.picture || '',
            favorite: true,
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
            const result = await fetchFavorites()
            artists.value = result.artists ?? []
            tracks.value = result.tracks ?? []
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

    async function removeTrack(track: FavoriteTrackProgress) {
        try {
            await removeFavoriteTrack(track.deezerId)
            await load({ silent: true })
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Не удалось удалить трек'
        }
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
        artistItems,
        tracks,
        loading,
        error,
        stats,
        albumItems: placeholderAlbums,
        playlistItems: placeholderPlaylists,
        onFavoritesChanged,
        playTrack,
        removeTrack,
        removeArtist,
    }
}
