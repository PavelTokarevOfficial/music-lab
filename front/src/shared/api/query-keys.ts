export const musicKeys = {
    all: () => ['music'] as const,
    home: () => [...musicKeys.all(), 'home'] as const,
    homeSectionPrefix: () => [...musicKeys.all(), 'home-section'] as const,
    homeSection: (section: string, limit: number) =>
        [...musicKeys.homeSectionPrefix(), section, limit] as const,
    favorites: () => [...musicKeys.all(), 'favorites'] as const,
    vectorMap: () => [...musicKeys.all(), 'vector-map'] as const,
    search: (query: string) => [...musicKeys.all(), 'search', query] as const,
    artistDetailPrefix: () => [...musicKeys.all(), 'artist-detail'] as const,
    artistDetail: (deezerId: string) => [...musicKeys.artistDetailPrefix(), deezerId] as const,
    deezerAlbum: (deezerId: string) => [...musicKeys.all(), 'deezer-album', deezerId] as const,
    deezerPlaylist: (deezerId: string) =>
        [...musicKeys.all(), 'deezer-playlist', deezerId] as const,
    deezerGenre: (deezerId: string) => [...musicKeys.all(), 'deezer-genre', deezerId] as const,
    libraryTracksPrefix: () => [...musicKeys.all(), 'library-tracks'] as const,
    libraryTracks: (limit: number) => [...musicKeys.libraryTracksPrefix(), limit] as const,
    libraryArtistsPrefix: () => [...musicKeys.all(), 'library-artists'] as const,
    libraryArtists: (limit: number) => [...musicKeys.libraryArtistsPrefix(), limit] as const,
    libraryAlbumsPrefix: () => [...musicKeys.all(), 'library-albums'] as const,
    libraryAlbums: (limit: number) => [...musicKeys.libraryAlbumsPrefix(), limit] as const,
    libraryPlaylistsPrefix: () => [...musicKeys.all(), 'library-playlists'] as const,
    libraryPlaylists: (limit: number) => [...musicKeys.libraryPlaylistsPrefix(), limit] as const,
    libraryAlbumPrefix: () => [...musicKeys.all(), 'library-album'] as const,
    libraryAlbum: (albumId: string) => [...musicKeys.libraryAlbumPrefix(), albumId] as const,
    libraryPlaylist: (deezerId: string) =>
        [...musicKeys.all(), 'library-playlist', deezerId] as const,
    adminTracksPrefix: () => [...musicKeys.all(), 'admin-tracks'] as const,
    adminTracks: (limit: number, query: string) =>
        [...musicKeys.adminTracksPrefix(), limit, query] as const,
    adminTrackPrefix: () => [...musicKeys.all(), 'admin-track'] as const,
    adminTrack: (deezerId: string) => [...musicKeys.adminTrackPrefix(), deezerId] as const,
}
