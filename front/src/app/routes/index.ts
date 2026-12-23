import { createRouter, createWebHistory } from 'vue-router'

const Home = () => import('@/pages/home').then((module) => module.Home)
const HomeLayout = () => import('@/pages/home').then((module) => module.HomeLayout)
const Music = () => import('@/pages/music').then((module) => module.Music)
const MusicLayout = () => import('@/pages/music').then((module) => module.MusicLayout)
const MusicTrack = () => import('@/pages/music').then((module) => module.MusicTrack)
const MediaTracksPage = () =>
    import('@/pages/music').then((module) => module.MediaTracksPage)
const MediaArtistsPage = () =>
    import('@/pages/music').then((module) => module.MediaArtistsPage)
const MediaArtistPage = () =>
    import('@/pages/music').then((module) => module.MediaArtistPage)
const MediaAlbumsPage = () =>
    import('@/pages/music').then((module) => module.MediaAlbumsPage)
const MediaAlbumPage = () =>
    import('@/pages/music').then((module) => module.MediaAlbumPage)
const MediaPlaylistsPage = () =>
    import('@/pages/music').then((module) => module.MediaPlaylistsPage)
const MediaPlaylistPage = () =>
    import('@/pages/music').then((module) => module.MediaPlaylistPage)
const MediaGenresPage = () =>
    import('@/pages/music').then((module) => module.MediaGenresPage)
const MediaGenrePage = () =>
    import('@/pages/music').then((module) => module.MediaGenrePage)
const Settings = () => import('@/pages/settings').then((module) => module.Settings)

export const router = createRouter({
    history: createWebHistory(),
    routes: [
        {
            path: '/',
            component: HomeLayout,
            children: [
                {
                    path: '',
                    component: Home,
                },
                {
                    path: 'tracks',
                    component: MediaTracksPage,
                    props: { source: 'home' },
                },
                {
                    path: 'artists',
                    component: MediaArtistsPage,
                    props: { source: 'home' },
                },
                {
                    path: 'artists/:id',
                    component: MediaArtistPage,
                    props: (route) => ({
                        source: 'home',
                        artistId: String(route.params.id),
                    }),
                },
                {
                    path: 'albums',
                    component: MediaAlbumsPage,
                    props: { source: 'home' },
                },
                {
                    path: 'albums/:id',
                    component: MediaAlbumPage,
                    props: (route) => ({
                        source: 'home',
                        albumId: String(route.params.id),
                    }),
                },
                {
                    path: 'charts',
                    component: MediaPlaylistsPage,
                    props: { source: 'home' },
                },
                {
                    path: 'charts/:id',
                    component: MediaPlaylistPage,
                    props: (route) => ({
                        source: 'home',
                        playlistId: String(route.params.id),
                    }),
                },
                {
                    path: 'genres',
                    component: MediaGenresPage,
                },
                {
                    path: 'genres/:id',
                    component: MediaGenrePage,
                    props: (route) => ({
                        genreId: String(route.params.id),
                    }),
                },
            ],
        },
        {
            path: '/music',
            component: MusicLayout,
            children: [
                {
                    path: '',
                    component: Music,
                },
                {
                    path: 'tracks',
                    component: MediaTracksPage,
                    props: { source: 'library' },
                },
                {
                    path: 'tracks/:deezerId',
                    component: MusicTrack,
                },
                {
                    path: 'artists',
                    component: MediaArtistsPage,
                    props: { source: 'library' },
                },
                {
                    path: 'artists/:id',
                    component: MediaArtistPage,
                    props: (route) => ({
                        source: 'library',
                        artistId: String(route.params.id),
                    }),
                },
                {
                    path: 'albums',
                    component: MediaAlbumsPage,
                    props: { source: 'library' },
                },
                {
                    path: 'albums/:albumId',
                    component: MediaAlbumPage,
                    props: (route) => ({
                        source: 'library',
                        albumId: String(route.params.albumId),
                    }),
                },
                {
                    path: 'playlists',
                    component: MediaPlaylistsPage,
                    props: { source: 'library' },
                },
                {
                    path: 'playlists/:deezerId',
                    component: MediaPlaylistPage,
                    props: (route) => ({
                        source: 'library',
                        playlistId: String(route.params.deezerId),
                    }),
                },
            ],
        },
        {
            path: '/settings',
            component: Settings,
        },
    ],
})
