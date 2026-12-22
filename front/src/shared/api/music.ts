import { jsonRequest, request } from './client'

export interface FavoriteArtist {
    deezerId: string
    name: string
    pictureMedium?: string | null
    pictureBig?: string | null
    picture?: string | null
}

export interface DeezerArtist {
    id: number
    name: string
    picture_medium?: string
    picture_big?: string
    picture?: string
}

export interface DeezerTrack {
    id: number
    title: string
    artist?: { id?: number; name?: string }
    album?: { title?: string; cover_medium?: string; cover?: string }
}

export type AnalysisKind = 'genre' | 'text'
export type AnalysisAction = 'start' | 'stop' | 'reset'

export type TrackProcessingStatus =
    'QUEUED' | 'DOWNLOADING' | 'DOWNLOADED' | 'ANALYZING' | 'COMPLETED' | 'FAILED' | 'STOPPED'

export type TextAnalysisStatus =
    'NOT_STARTED' | 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'STOPPED'

export interface GenreProbability {
    genre: string
    probability: number
}

export interface FavoriteTrackProgress {
    id: string
    deezerId: string
    title: string
    artistName?: string | null
    artistDeezerId?: string | null
    albumTitle?: string | null
    albumCoverMedium?: string | null
    albumCover?: string | null
    s3Key?: string | null
    publicUrl?: string | null
    status: TrackProcessingStatus
    downloadProgress: number
    downloadError?: string | null
    analysisProgress: number
    analysisStage: string
    analysisError?: string | null
    textAnalysisStatus?: TextAnalysisStatus
    textAnalysisProgress?: number
    textAnalysisStage?: string
    textAnalysisError?: string | null
    publicTextAnalysisUrl?: string | null
    genres?: GenreProbability[] | null
    processingTimeMs?: number | null
    downloadedAt?: string | null
    analyzedAt?: string | null
}

export interface QueueStats {
    total: number
    queued: number
    downloading: number
    downloaded: number
    analyzing: number
    completed: number
    failed: number
    stopped?: number
}

export interface FavoritesResponse {
    artists: FavoriteArtist[]
    tracks: FavoriteTrackProgress[]
    queue: QueueStats
}

export interface ArtistDetailResponse {
    artist: FavoriteArtist
    tracks: FavoriteTrackProgress[]
    topTracks?: Array<Record<string, unknown>>
    queue?: QueueStats
}

export interface MusicSearchResponse {
    artists?: DeezerArtist[]
    tracks?: DeezerTrack[]
}

export interface MusicSnapshot {
    artists: Array<Record<string, unknown>>
    tracks: FavoriteTrackProgress[]
    queue: QueueStats
}

export function fetchFavorites(): Promise<FavoritesResponse> {
    return request<FavoritesResponse>('/music/favorites')
}

export function fetchArtistDetail(deezerId: string): Promise<ArtistDetailResponse> {
    return request<ArtistDetailResponse>(`/music/artists/${encodeURIComponent(deezerId)}`)
}

export function searchMusic(query: string): Promise<MusicSearchResponse> {
    return request<MusicSearchResponse>(`/music/search?q=${encodeURIComponent(query)}`)
}

export function addFavoriteArtist(artist: DeezerArtist | FavoriteArtist): Promise<unknown> {
    return jsonRequest<unknown>('/music/favorites/artists', 'POST', artist)
}

export function removeFavoriteArtist(deezerId: string): Promise<unknown> {
    return request<unknown>(`/music/favorites/artists/${encodeURIComponent(deezerId)}`, {
        method: 'DELETE',
    })
}

export function addFavoriteTrack(track: DeezerTrack | FavoriteTrackProgress): Promise<unknown> {
    return jsonRequest<unknown>('/music/favorites/tracks', 'POST', track)
}

export function removeFavoriteTrack(deezerId: string): Promise<unknown> {
    return request<unknown>(`/music/favorites/tracks/${encodeURIComponent(deezerId)}`, {
        method: 'DELETE',
    })
}
