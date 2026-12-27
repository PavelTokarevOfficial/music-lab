import { computed } from 'vue'
import {
    fetchHomeSection,
    musicKeys,
    type DeezerAlbum,
    type DeezerArtist,
    type DeezerChartPlaylist,
    type DeezerGenre,
    type DeezerTrack,
    type HomeSectionKey,
    type PagedResult,
} from '@/shared/api'
import type { ArtistGridItem } from '@/entities/artist'
import type { MediaGridItem } from '@/shared/ui/media-grid'
import { usePaginatedQuery } from '@/shared/lib/use-paginated-query'
import { useDeezerTrackActions } from './use-deezer-track-actions'

const HOME_TRACK_PAGE_LIMIT = 12
const HOME_SECTION_PAGE_LIMIT = 10

function useHomeSectionList<T>(section: HomeSectionKey, limit: number, enabled: () => boolean) {
    return usePaginatedQuery<PagedResult<T>>({
        queryKey: musicKeys.homeSection(section, limit),
        fetchPage: (offset) => fetchHomeSection<T>(section, { index: offset, limit }),
        errorMessage: 'Не удалось загрузить данные Deezer',
        enabled,
    })
}

export function useHomeTracksList(enabled: () => boolean = () => true) {
    const list = useHomeSectionList<DeezerTrack>('tracks', HOME_TRACK_PAGE_LIMIT, enabled)
    const actions = useDeezerTrackActions({ enabled })

    function playTrack(track: DeezerTrack) {
        actions.playTrack(track, list.items.value)
    }

    return { ...list, ...actions, playTrack }
}

export function useHomeArtistsList(enabled: () => boolean = () => true) {
    const list = useHomeSectionList<DeezerArtist>('artists', HOME_SECTION_PAGE_LIMIT, enabled)
    const artists = computed<ArtistGridItem[]>(() =>
        list.items.value.map((artist) => ({
            id: String(artist.id),
            name: artist.name,
            image: artist.picture_big || artist.picture_medium || artist.picture || '',
        }))
    )
    return { ...list, artists }
}

export function useHomeAlbumsList(enabled: () => boolean = () => true) {
    const list = useHomeSectionList<DeezerAlbum>('albums', HOME_SECTION_PAGE_LIMIT, enabled)
    const albumItems = computed<MediaGridItem[]>(() =>
        list.items.value.map((album) => ({
            id: `album-${album.id}`,
            title: album.title,
            subtitle: album.artist?.name,
            image: album.cover_big || album.cover_medium || album.cover || '',
            to: `/albums/${album.id}`,
        }))
    )
    return { ...list, albumItems }
}

export function useHomeChartsList(enabled: () => boolean = () => true) {
    const list = useHomeSectionList<DeezerChartPlaylist>('charts', HOME_SECTION_PAGE_LIMIT, enabled)
    const chartItems = computed<MediaGridItem[]>(() =>
        list.items.value.map((chart) => ({
            id: `chart-${chart.id}`,
            title: chart.title,
            subtitle: chart.nb_tracks ? `${chart.nb_tracks} треков` : 'Чарт',
            image: chart.picture_big || chart.picture_medium || chart.picture || '',
            to: `/charts/${chart.id}`,
        }))
    )
    return { ...list, chartItems }
}

export function useHomeGenresList(enabled: () => boolean = () => true) {
    const list = useHomeSectionList<DeezerGenre>('genres', HOME_SECTION_PAGE_LIMIT, enabled)
    const genreItems = computed<MediaGridItem[]>(() =>
        list.items.value.map((genre) => ({
            id: `genre-${genre.id}`,
            title: genre.name,
            subtitle: 'Жанр',
            image: genre.picture_big || genre.picture_medium || genre.picture || '',
            to: `/genres/${genre.id}`,
        }))
    )
    return { ...list, genreItems }
}
