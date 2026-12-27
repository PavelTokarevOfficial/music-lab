import type { QueryClient } from '@tanstack/vue-query'
import { musicKeys } from './query-keys'
import type {
    ArtistDetailResponse,
    FavoriteArtist,
    FavoritePlaylist,
    FavoriteTrackProgress,
    FavoritesResponse,
    LibraryAlbumDetailResponse,
    MusicSnapshot,
} from './music'

type UnknownPage = {
    items: unknown[]
    hasMore: boolean
    [key: string]: unknown
}

type UnknownInfiniteData = {
    pages: UnknownPage[]
    pageParams: unknown[]
}

function mergeIfChanged<T extends object>(current: T, patch: Partial<T>): T {
    for (const key of Object.keys(patch) as Array<keyof T>) {
        if (!Object.is(current[key], patch[key])) {
            return { ...current, ...patch }
        }
    }
    return current
}

function updateInfinitePages<T>(
    queryClient: QueryClient,
    queryKey: readonly unknown[],
    updater: (items: T[]) => T[]
): void {
    queryClient.setQueriesData<UnknownInfiniteData>({ queryKey }, (data) => {
        if (!data) return data
        let changed = false
        const pages = data.pages.map((page) => {
            const current = page.items as T[]
            const next = updater(current)
            if (next === current) return page
            changed = true
            return { ...page, items: next }
        })
        return changed ? { ...data, pages } : data
    })
}

function removeInactiveQuery(queryClient: QueryClient, queryKey: readonly unknown[]): void {
    const query = queryClient.getQueryCache().find({ queryKey, exact: true })
    if (query && query.getObserversCount() === 0) {
        queryClient.removeQueries({ queryKey, exact: true })
    }
}

function invalidateOrRemoveInactiveQueries(
    queryClient: QueryClient,
    queryKey: readonly unknown[]
): void {
    for (const query of queryClient.getQueryCache().findAll({ queryKey })) {
        if (query.getObserversCount() === 0) {
            queryClient.removeQueries({ queryKey: query.queryKey, exact: true })
        }
    }
    void queryClient.invalidateQueries({ queryKey })
}

function filterAndUpdateTracks(
    tracks: FavoriteTrackProgress[],
    byId: Map<string, FavoriteTrackProgress>
): FavoriteTrackProgress[] {
    let changed = false
    const next: FavoriteTrackProgress[] = []
    for (const track of tracks) {
        const updated = byId.get(track.deezerId)
        if (!updated) {
            changed = true
            continue
        }
        const merged = mergeIfChanged(track, updated)
        if (merged !== track) changed = true
        next.push(merged)
    }
    return changed ? next : tracks
}

function updateExistingTracks(
    tracks: FavoriteTrackProgress[],
    byId: Map<string, FavoriteTrackProgress>
): FavoriteTrackProgress[] {
    let changed = false
    const next = tracks.map((track) => {
        const updated = byId.get(track.deezerId)
        if (!updated) return track
        const merged = mergeIfChanged(track, updated)
        if (merged !== track) changed = true
        return merged
    })
    return changed ? next : tracks
}

function filterTracks(tracks: FavoriteTrackProgress[], deezerId: string): FavoriteTrackProgress[] {
    if (!tracks.some((track) => track.deezerId === deezerId)) return tracks
    return tracks.filter((track) => track.deezerId !== deezerId)
}

function updateFavoritesTrackCollection(
    queryClient: QueryClient,
    updater: (tracks: FavoriteTrackProgress[]) => FavoriteTrackProgress[]
): void {
    queryClient.setQueryData<FavoritesResponse>(musicKeys.favorites(), (current) => {
        if (!current) return current
        const currentTracks = current.tracks ?? []
        const tracks = updater(currentTracks)
        if (tracks === currentTracks) return current
        return { ...current, tracks }
    })
}

function mergeEntities<T extends { deezerId: string }>(items: T[], byId: Map<string, T>): T[] {
    let changed = false
    const next: T[] = []
    for (const item of items) {
        const updated = byId.get(item.deezerId)
        if (!updated) {
            changed = true
            continue
        }
        const merged = mergeIfChanged(item, updated)
        if (merged !== item) changed = true
        next.push(merged)
    }
    return changed ? next : items
}

function updateDetailTracks(
    queryClient: QueryClient,
    updater: (tracks: FavoriteTrackProgress[]) => FavoriteTrackProgress[]
): void {
    queryClient.setQueriesData<ArtistDetailResponse>(
        { queryKey: musicKeys.artistDetailPrefix() },
        (data) => {
            if (!data?.tracks) return data
            const tracks = updater(data.tracks)
            if (tracks === data.tracks) return data
            return { ...data, tracks }
        }
    )
    queryClient.setQueriesData<LibraryAlbumDetailResponse>(
        { queryKey: musicKeys.libraryAlbumPrefix() },
        (data) => {
            if (!data?.tracks) return data
            const tracks = updater(data.tracks)
            if (tracks === data.tracks) return data
            return { ...data, tracks }
        }
    )
}

function updateLibraryTrackLists(
    queryClient: QueryClient,
    updater: (tracks: FavoriteTrackProgress[]) => FavoriteTrackProgress[]
): void {
    updateInfinitePages<FavoriteTrackProgress>(
        queryClient,
        musicKeys.libraryTracksPrefix(),
        updater
    )
}

function updateAdminTrackDetails(
    queryClient: QueryClient,
    byId: Map<string, FavoriteTrackProgress>
): void {
    queryClient.setQueriesData<FavoriteTrackProgress>(
        { queryKey: musicKeys.adminTrackPrefix() },
        (track) => {
            if (!track) return track
            const updated = byId.get(track.deezerId)
            if (!updated) return track
            return mergeIfChanged(track, updated)
        }
    )
}

export function applyMusicSnapshot(queryClient: QueryClient, snapshot: MusicSnapshot): void {
    const artists = snapshot.artists as unknown as FavoriteArtist[]
    const tracks = snapshot.tracks ?? []
    const byId = new Map(tracks.map((track) => [track.deezerId, track]))

    queryClient.setQueryData<FavoritesResponse>(musicKeys.favorites(), {
        artists,
        tracks,
        playlists: snapshot.playlists ?? [],
        queue: snapshot.queue,
    })

    updateLibraryTrackLists(queryClient, (items) => filterAndUpdateTracks(items, byId))
    updateDetailTracks(queryClient, (items) => updateExistingTracks(items, byId))
    updateInfinitePages<FavoriteTrackProgress>(
        queryClient,
        musicKeys.adminTracksPrefix(),
        (items) => updateExistingTracks(items, byId)
    )
    updateAdminTrackDetails(queryClient, byId)

    const artistsById = new Map(artists.map((artist) => [artist.deezerId, artist]))
    updateInfinitePages<FavoriteArtist>(queryClient, musicKeys.libraryArtistsPrefix(), (items) =>
        mergeEntities(items, artistsById)
    )

    if (snapshot.playlists) {
        const playlistsById = new Map(
            snapshot.playlists.map((playlist) => [playlist.deezerId, playlist])
        )
        updateInfinitePages<FavoritePlaylist>(
            queryClient,
            musicKeys.libraryPlaylistsPrefix(),
            (items) => mergeEntities(items, playlistsById)
        )
    }
}

export function applyMusicTrack(queryClient: QueryClient, track: FavoriteTrackProgress): void {
    queryClient.setQueryData<FavoritesResponse>(musicKeys.favorites(), (current) => {
        if (!current) return current
        const tracks = current.tracks ?? []
        const index = tracks.findIndex((item) => item.deezerId === track.deezerId)
        if (index < 0) {
            return { ...current, tracks: [track, ...tracks] }
        }
        const next = [...tracks]
        next[index] = { ...tracks[index], ...track }
        return { ...current, tracks: next }
    })

    const byId = new Map([[track.deezerId, track]])
    updateLibraryTrackLists(queryClient, (items) => updateExistingTracks(items, byId))
    updateDetailTracks(queryClient, (items) => updateExistingTracks(items, byId))
    updateInfinitePages<FavoriteTrackProgress>(
        queryClient,
        musicKeys.adminTracksPrefix(),
        (items) => updateExistingTracks(items, byId)
    )
    updateAdminTrackDetails(queryClient, byId)
}

export function applyAdminTrackUpdate(
    queryClient: QueryClient,
    track: FavoriteTrackProgress
): void {
    const byId = new Map([[track.deezerId, track]])

    updateInfinitePages<FavoriteTrackProgress>(
        queryClient,
        musicKeys.adminTracksPrefix(),
        (items) => updateExistingTracks(items, byId)
    )
    updateAdminTrackDetails(queryClient, byId)
    updateFavoritesTrackCollection(queryClient, (items) => updateExistingTracks(items, byId))
    updateLibraryTrackLists(queryClient, (items) => updateExistingTracks(items, byId))
    updateDetailTracks(queryClient, (items) => updateExistingTracks(items, byId))
}

export function applyFavoriteTrackAdded(
    queryClient: QueryClient,
    track: FavoriteTrackProgress
): void {
    let patched = false
    queryClient.setQueryData<FavoritesResponse>(musicKeys.favorites(), (current) => {
        if (!current) return current
        patched = true
        const tracks = current.tracks ?? []
        const index = tracks.findIndex((item) => item.deezerId === track.deezerId)
        if (index < 0) {
            return { ...current, tracks: [track, ...tracks] }
        }
        const next = [...tracks]
        next[index] = { ...tracks[index], ...track }
        return { ...current, tracks: next }
    })

    if (!patched) void queryClient.invalidateQueries({ queryKey: musicKeys.favorites() })
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.libraryTracksPrefix())
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.libraryAlbumsPrefix())
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.libraryAlbumPrefix())
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.artistDetailPrefix())
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.adminTracksPrefix())
}

export function applyFavoriteTrackRemoved(queryClient: QueryClient, deezerId: string): void {
    updateFavoritesTrackCollection(queryClient, (tracks) => filterTracks(tracks, deezerId))
    updateLibraryTrackLists(queryClient, (tracks) => filterTracks(tracks, deezerId))
    updateDetailTracks(queryClient, (tracks) => filterTracks(tracks, deezerId))
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.libraryAlbumsPrefix())
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.libraryAlbumPrefix())
}

export function applyFavoriteArtistAdded(queryClient: QueryClient, artist: FavoriteArtist): void {
    let patched = false
    queryClient.setQueryData<FavoritesResponse>(musicKeys.favorites(), (current) => {
        if (!current) return current
        patched = true
        const artists = current.artists ?? []
        const index = artists.findIndex((item) => item.deezerId === artist.deezerId)
        if (index < 0) return { ...current, artists: [artist, ...artists] }
        const next = [...artists]
        next[index] = { ...artists[index], ...artist }
        return { ...current, artists: next }
    })
    if (!patched) void queryClient.invalidateQueries({ queryKey: musicKeys.favorites() })
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.libraryArtistsPrefix())
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.artistDetailPrefix())
}

export function applyFavoriteArtistRemoved(queryClient: QueryClient, deezerId: string): void {
    queryClient.setQueryData<FavoritesResponse>(musicKeys.favorites(), (current) => {
        if (!current) return current
        const artists = current.artists ?? []
        if (!artists.some((artist) => artist.deezerId === deezerId)) return current
        return {
            ...current,
            artists: artists.filter((artist) => artist.deezerId !== deezerId),
        }
    })
    updateInfinitePages<FavoriteArtist>(queryClient, musicKeys.libraryArtistsPrefix(), (items) => {
        if (!items.some((artist) => artist.deezerId === deezerId)) return items
        return items.filter((artist) => artist.deezerId !== deezerId)
    })
}

export function applyFavoritePlaylistAdded(
    queryClient: QueryClient,
    playlist: FavoritePlaylist
): void {
    let patched = false
    queryClient.setQueryData<FavoritesResponse>(musicKeys.favorites(), (current) => {
        if (!current) return current
        patched = true
        const playlists = current.playlists ?? []
        const index = playlists.findIndex((item) => item.deezerId === playlist.deezerId)
        if (index < 0) return { ...current, playlists: [playlist, ...playlists] }
        const next = [...playlists]
        next[index] = { ...playlists[index], ...playlist }
        return { ...current, playlists: next }
    })
    if (!patched) void queryClient.invalidateQueries({ queryKey: musicKeys.favorites() })
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.libraryPlaylistsPrefix())
    removeInactiveQuery(queryClient, musicKeys.libraryPlaylist(playlist.deezerId))
}

export function applyFavoritePlaylistRemoved(queryClient: QueryClient, deezerId: string): void {
    queryClient.setQueryData<FavoritesResponse>(musicKeys.favorites(), (current) => {
        if (!current) return current
        const playlists = current.playlists ?? []
        if (!playlists.some((playlist) => playlist.deezerId === deezerId)) return current
        return {
            ...current,
            playlists: playlists.filter((playlist) => playlist.deezerId !== deezerId),
        }
    })
    updateInfinitePages<FavoritePlaylist>(
        queryClient,
        musicKeys.libraryPlaylistsPrefix(),
        (items) => {
            if (!items.some((playlist) => playlist.deezerId === deezerId)) return items
            return items.filter((playlist) => playlist.deezerId !== deezerId)
        }
    )
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.libraryPlaylistsPrefix())
    removeInactiveQuery(queryClient, musicKeys.libraryPlaylist(deezerId))
}

export function applyPermanentTrackDelete(queryClient: QueryClient, deezerId: string): void {
    updateFavoritesTrackCollection(queryClient, (tracks) => filterTracks(tracks, deezerId))
    updateLibraryTrackLists(queryClient, (tracks) => filterTracks(tracks, deezerId))
    updateDetailTracks(queryClient, (tracks) => filterTracks(tracks, deezerId))
    updateInfinitePages<FavoriteTrackProgress>(
        queryClient,
        musicKeys.adminTracksPrefix(),
        (items) => filterTracks(items, deezerId)
    )
    queryClient.removeQueries({ queryKey: musicKeys.adminTrack(deezerId), exact: true })
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.libraryAlbumsPrefix())
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.libraryAlbumPrefix())
    invalidateOrRemoveInactiveQueries(queryClient, musicKeys.vectorMap())
}
