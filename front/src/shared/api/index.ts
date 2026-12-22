export { apiUrl, jsonRequest, request } from './client'
export {
    addFavoriteArtist,
    addFavoriteTrack,
    fetchArtistDetail,
    fetchFavorites,
    removeFavoriteArtist,
    removeFavoriteTrack,
    searchMusic,
} from './music'
export type {
    AnalysisAction,
    AnalysisKind,
    ArtistDetailResponse,
    DeezerArtist,
    DeezerTrack,
    FavoriteArtist,
    FavoriteTrackProgress,
    FavoritesResponse,
    GenreProbability,
    MusicSearchResponse,
    MusicSnapshot,
    QueueStats,
    TextAnalysisStatus,
    TrackProcessingStatus,
} from './music'
export { useMusicRealtime } from './music-realtime'
export type { MusicRealtimeHandlers } from './music-realtime'
