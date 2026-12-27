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
    link?: string
}

export interface DeezerAlbum {
    id: number
    title: string
    cover?: string
    cover_medium?: string
    cover_big?: string
    link?: string
    nb_tracks?: number
    release_date?: string
    artist?: { id?: number; name?: string }
}

export interface DeezerGenre {
    id: number
    name: string
    picture?: string
    picture_medium?: string
    picture_big?: string
    picture_xl?: string
    type?: string
}

export interface DeezerGenreDetailResponse {
    genre: DeezerGenre
    tracks: DeezerTrack[]
    artists: DeezerArtist[]
}

export interface DeezerChartPlaylist {
    id: number
    title: string
    nb_tracks?: number
    picture?: string
    picture_medium?: string
    picture_big?: string
    link?: string
    user?: { id?: number; name?: string }
    creator?: { id?: number; name?: string }
}

export interface TrackArtist {
    deezerId?: string | null
    name: string
    picture?: string | null
}

export interface DeezerTrack {
    id: number
    title: string
    duration?: number
    link?: string
    preview?: string
    position?: number
    artist?: { id?: number; name?: string }
    album?: {
        id?: number
        title?: string
        cover?: string
        cover_small?: string
        cover_medium?: string
        cover_big?: string
    }
}

export interface HomeResponse {
    tracks: DeezerTrack[]
    albums: DeezerAlbum[]
    artists: DeezerArtist[]
    charts: DeezerChartPlaylist[]
    genres: DeezerGenre[]
}

export type HomeSectionKey = 'tracks' | 'albums' | 'artists' | 'charts' | 'genres'

export interface PagedResult<T> {
    items: T[]
    index: number
    limit: number
    hasMore: boolean
}

export interface LibraryAlbum {
    id: string
    title: string
    artistName?: string | null
    artistDeezerId?: string | null
    coverMedium?: string | null
    coverBig?: string | null
    trackCount: number
}

export interface FavoritePlaylist {
    id: string
    deezerId: string
    title: string
    nbTracks?: number | null
    picture?: string | null
    pictureSmall?: string | null
    pictureMedium?: string | null
    pictureBig?: string | null
    pictureXl?: string | null
    link?: string | null
}

export type AnalysisKind = 'genre' | 'text' | 'vector'
export type AnalysisAction = 'start' | 'stop' | 'reset'

export type TrackProcessingStatus =
    'QUEUED' | 'DOWNLOADING' | 'DOWNLOADED' | 'ANALYZING' | 'COMPLETED' | 'FAILED' | 'STOPPED'

export type TextAnalysisStatus =
    'NOT_STARTED' | 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'STOPPED'

export type VectorAnalysisStatus = TextAnalysisStatus

export interface VectorMapNeighbor {
    deezerId: string
    title: string
    similarity: number
}

export interface VectorMapPoint {
    deezerId: string
    title: string
    artistName?: string | null
    albumTitle?: string | null
    albumCoverMedium?: string | null
    albumCover?: string | null
    publicUrl?: string | null
    x: number
    y: number
    vectorAnalyzedAt?: string | null
    processingTimeMs?: number | null
    nearest: VectorMapNeighbor[]
}

export interface VectorMapResult {
    points: VectorMapPoint[]
    summary: {
        trackCount: number
        explainedVarianceRatio: [number, number]
    }
}

export interface GenreProbability {
    genre: string
    probability: number
}

export interface FavoriteTrackProgress {
    id: string
    deezerId: string
    title: string
    titleShort?: string | null
    link?: string | null
    preview?: string | null
    duration?: number | null
    rank?: number | null
    explicitLyrics?: boolean
    artistName?: string | null
    artistDeezerId?: string | null
    artistPicture?: string | null
    artists?: TrackArtist[] | null
    albumTitle?: string | null
    albumDeezerId?: string | null
    albumCoverMedium?: string | null
    albumCover?: string | null
    albumCoverSmall?: string | null
    albumCoverBig?: string | null
    albumCoverXl?: string | null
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
    textAnalysisProcessingTimeMs?: number | null
    textAnalyzedAt?: string | null
    vectorAnalysisStatus?: VectorAnalysisStatus
    vectorAnalysisProgress?: number
    vectorAnalysisStage?: string
    vectorAnalysisError?: string | null
    vectorAnalysisProcessingTimeMs?: number | null
    vectorAnalyzedAt?: string | null
    genres?: GenreProbability[] | null
    processingTimeMs?: number | null
    downloadedAt?: string | null
    analyzedAt?: string | null
    processingStartedAt?: string | null
    createdAt?: string | null
    updatedAt?: string | null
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
    remaining: number
}

export interface AdminTracksResponse extends PagedResult<FavoriteTrackProgress> {
    queue: QueueStats
}

export interface AdminRetryFailedResponse {
    retried: number
}

export interface FavoritesResponse {
    artists: FavoriteArtist[]
    tracks: FavoriteTrackProgress[]
    playlists?: FavoritePlaylist[]
    queue: QueueStats
}

export interface ArtistDetailResponse {
    artist: FavoriteArtist
    tracks: FavoriteTrackProgress[]
    topTracks?: DeezerTrack[]
    albums?: DeezerAlbum[]
    queue?: QueueStats
}

export interface DeezerAlbumDetailResponse {
    album: DeezerAlbum
    tracks: DeezerTrack[]
}

export interface DeezerPlaylistDetailResponse {
    playlist: DeezerChartPlaylist
    tracks: DeezerTrack[]
}

export interface LibraryAlbumDetailResponse {
    album: LibraryAlbum
    tracks: FavoriteTrackProgress[]
}

export interface LibraryPlaylistDetailResponse {
    playlist: FavoritePlaylist
    tracks: DeezerTrack[]
}

export interface MusicSearchResponse {
    artists?: DeezerArtist[]
    tracks?: DeezerTrack[]
}

export interface MusicSnapshot {
    artists: Array<Record<string, unknown>>
    tracks: FavoriteTrackProgress[]
    playlists?: FavoritePlaylist[]
    queue: QueueStats
}

export function fetchHome(): Promise<HomeResponse> {
    return request<HomeResponse>('/music/home')
}

export function fetchHomeSection<T>(
    section: HomeSectionKey,
    params: { index?: number; limit?: number } = {}
): Promise<PagedResult<T>> {
    const search = new URLSearchParams()
    if (params.index !== undefined) search.set('index', String(params.index))
    if (params.limit !== undefined) search.set('limit', String(params.limit))
    const query = search.toString()
    return request<PagedResult<T>>(`/music/home/${section}${query ? `?${query}` : ''}`)
}

export function fetchFavorites(): Promise<FavoritesResponse> {
    return request<FavoritesResponse>('/music/favorites')
}

export function fetchArtistDetail(deezerId: string): Promise<ArtistDetailResponse> {
    return request<ArtistDetailResponse>(`/music/artists/${encodeURIComponent(deezerId)}`)
}

export function fetchDeezerAlbum(deezerId: string): Promise<DeezerAlbumDetailResponse> {
    return request<DeezerAlbumDetailResponse>(
        `/music/deezer/albums/${encodeURIComponent(deezerId)}`
    )
}

export function fetchDeezerPlaylist(deezerId: string): Promise<DeezerPlaylistDetailResponse> {
    return request<DeezerPlaylistDetailResponse>(
        `/music/deezer/playlists/${encodeURIComponent(deezerId)}`
    )
}

export function fetchDeezerGenre(deezerId: string): Promise<DeezerGenreDetailResponse> {
    return request<DeezerGenreDetailResponse>(
        `/music/deezer/genres/${encodeURIComponent(deezerId)}`
    )
}

export function fetchLibraryTracks(params: {
    index?: number
    limit?: number
}): Promise<PagedResult<FavoriteTrackProgress>> {
    return requestPaged('/music/library/tracks', params)
}

export function fetchAdminTracks(params: {
    index?: number
    limit?: number
    q?: string
}): Promise<AdminTracksResponse> {
    const search = new URLSearchParams()
    if (params.index !== undefined) search.set('index', String(params.index))
    if (params.limit !== undefined) search.set('limit', String(params.limit))
    if (params.q) search.set('q', params.q)
    const query = search.toString()
    return request<AdminTracksResponse>(`/music/admin/tracks${query ? `?${query}` : ''}`)
}

export function fetchAdminTrack(deezerId: string): Promise<FavoriteTrackProgress> {
    return request<FavoriteTrackProgress>(`/music/admin/tracks/${encodeURIComponent(deezerId)}`)
}

export function retryFailedAdminTrackDownloads(): Promise<AdminRetryFailedResponse> {
    return request<AdminRetryFailedResponse>('/music/admin/tracks/retry-failed-downloads', {
        method: 'POST',
    })
}

export function fetchLibraryArtists(params: {
    index?: number
    limit?: number
}): Promise<PagedResult<FavoriteArtist>> {
    return requestPaged('/music/library/artists', params)
}

export function fetchLibraryAlbums(params: {
    index?: number
    limit?: number
}): Promise<PagedResult<LibraryAlbum>> {
    return requestPaged('/music/library/albums', params)
}

export function fetchLibraryAlbum(albumId: string): Promise<LibraryAlbumDetailResponse> {
    return request<LibraryAlbumDetailResponse>(
        `/music/library/albums/${encodeURIComponent(albumId)}`
    )
}

export function fetchLibraryPlaylists(params: {
    index?: number
    limit?: number
}): Promise<PagedResult<FavoritePlaylist>> {
    return requestPaged('/music/library/playlists', params)
}

export function fetchLibraryPlaylist(deezerId: string): Promise<LibraryPlaylistDetailResponse> {
    return request<LibraryPlaylistDetailResponse>(
        `/music/library/playlists/${encodeURIComponent(deezerId)}`
    )
}

function requestPaged<T>(
    path: string,
    params: { index?: number; limit?: number }
): Promise<PagedResult<T>> {
    const search = new URLSearchParams()
    if (params.index !== undefined) search.set('index', String(params.index))
    if (params.limit !== undefined) search.set('limit', String(params.limit))
    const query = search.toString()
    return request<PagedResult<T>>(`${path}${query ? `?${query}` : ''}`)
}

export function searchMusic(query: string): Promise<MusicSearchResponse> {
    return request<MusicSearchResponse>(`/music/search?q=${encodeURIComponent(query)}`)
}

export function addFavoriteArtist(artist: DeezerArtist | FavoriteArtist): Promise<FavoriteArtist> {
    return jsonRequest<FavoriteArtist>('/music/favorites/artists', 'POST', artist)
}

export function removeFavoriteArtist(deezerId: string): Promise<unknown> {
    return request<unknown>(`/music/favorites/artists/${encodeURIComponent(deezerId)}`, {
        method: 'DELETE',
    })
}

export function addFavoritePlaylist(
    playlist: DeezerChartPlaylist | FavoritePlaylist
): Promise<FavoritePlaylist> {
    return jsonRequest<FavoritePlaylist>('/music/favorites/playlists', 'POST', playlist)
}

export function removeFavoritePlaylist(deezerId: string): Promise<unknown> {
    return request<unknown>(`/music/favorites/playlists/${encodeURIComponent(deezerId)}`, {
        method: 'DELETE',
    })
}

export function addFavoriteTrack(
    track: DeezerTrack | FavoriteTrackProgress
): Promise<FavoriteTrackProgress> {
    return jsonRequest<FavoriteTrackProgress>('/music/favorites/tracks', 'POST', track)
}

export function removeFavoriteTrack(deezerId: string): Promise<unknown> {
    return request<unknown>(`/music/favorites/tracks/${encodeURIComponent(deezerId)}`, {
        method: 'DELETE',
    })
}

export function setTrackAnalysis(
    deezerId: string,
    kind: AnalysisKind,
    action: AnalysisAction
): Promise<FavoriteTrackProgress> {
    return request<FavoriteTrackProgress>(
        `/music/favorites/tracks/${encodeURIComponent(deezerId)}/analysis/${kind}/${action}`,
        { method: 'POST' }
    )
}

export function retryTrack(deezerId: string): Promise<FavoriteTrackProgress> {
    return request<FavoriteTrackProgress>(
        `/music/favorites/tracks/${encodeURIComponent(deezerId)}/retry`,
        { method: 'POST' }
    )
}

export function setAdminTrackAnalysis(
    deezerId: string,
    kind: AnalysisKind,
    action: AnalysisAction
): Promise<FavoriteTrackProgress> {
    return request<FavoriteTrackProgress>(
        `/music/admin/tracks/${encodeURIComponent(deezerId)}/analysis/${kind}/${action}`,
        { method: 'POST' }
    )
}

export function retryAdminTrack(deezerId: string): Promise<FavoriteTrackProgress> {
    return request<FavoriteTrackProgress>(
        `/music/admin/tracks/${encodeURIComponent(deezerId)}/retry`,
        { method: 'POST' }
    )
}

export async function deleteTrackCompletely(deezerId: string): Promise<unknown> {
    return request<unknown>(`/music/tracks/${encodeURIComponent(deezerId)}`, {
        method: 'DELETE',
    })
}

export function fetchVectorMap(): Promise<VectorMapResult> {
    return request<VectorMapResult>('/music/vector-map')
}
