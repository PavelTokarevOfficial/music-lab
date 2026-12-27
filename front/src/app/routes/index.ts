import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/features/auth'
import { rememberRouteScroll, routeScrollBehavior } from '@/shared/lib/route-scroll'

declare module 'vue-router' {
    interface RouteMeta {
        backTo?: string
        backHistory?: boolean
        public?: boolean
        hideHeader?: boolean
        roles?: Array<'ADMIN' | 'USER'>
    }
}

const Home = () => import('@/pages/home').then((module) => module.Home)
const HomeLayout = () => import('@/pages/home').then((module) => module.HomeLayout)
const Music = () => import('@/pages/music').then((module) => module.Music)
const MusicLayout = () => import('@/pages/music').then((module) => module.MusicLayout)
const MusicTrack = () => import('@/pages/music').then((module) => module.MusicTrack)
const MediaTracksPage = () => import('@/pages/music').then((module) => module.MediaTracksPage)
const MediaArtistsPage = () => import('@/pages/music').then((module) => module.MediaArtistsPage)
const MediaArtistPage = () => import('@/pages/music').then((module) => module.MediaArtistPage)
const MediaAlbumsPage = () => import('@/pages/music').then((module) => module.MediaAlbumsPage)
const MediaAlbumPage = () => import('@/pages/music').then((module) => module.MediaAlbumPage)
const MediaPlaylistsPage = () => import('@/pages/music').then((module) => module.MediaPlaylistsPage)
const MediaPlaylistPage = () => import('@/pages/music').then((module) => module.MediaPlaylistPage)
const MediaGenresPage = () => import('@/pages/music').then((module) => module.MediaGenresPage)
const MediaGenrePage = () => import('@/pages/music').then((module) => module.MediaGenrePage)
const SettingsLayout = () => import('@/pages/settings').then((module) => module.SettingsLayout)
const SettingsFeatureFlagsPage = () =>
    import('@/pages/settings').then((module) => module.SettingsFeatureFlagsPage)
const SettingsAllTracksPage = () =>
    import('@/pages/settings').then((module) => module.SettingsAllTracksPage)
const ProfilePage = () => import('@/pages/profile').then((module) => module.ProfilePage)
const LoginPage = () => import('@/pages/login').then((module) => module.LoginPage)

export const router = createRouter({
    history: createWebHistory(),
    scrollBehavior: routeScrollBehavior,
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
                    meta: { backTo: '/' },
                },
                {
                    path: 'artists',
                    component: MediaArtistsPage,
                    props: { source: 'home' },
                    meta: { backTo: '/' },
                },
                {
                    path: 'artists/:id',
                    component: MediaArtistPage,
                    props: (route) => ({
                        source: 'home',
                        artistId: String(route.params.id),
                    }),
                    meta: { backTo: '/' },
                },
                {
                    path: 'albums',
                    component: MediaAlbumsPage,
                    props: { source: 'home' },
                    meta: { backTo: '/' },
                },
                {
                    path: 'albums/:id',
                    component: MediaAlbumPage,
                    props: (route) => ({
                        source: 'home',
                        albumId: String(route.params.id),
                    }),
                    meta: { backTo: '/' },
                },
                {
                    path: 'charts',
                    component: MediaPlaylistsPage,
                    props: { source: 'home' },
                    meta: { backTo: '/' },
                },
                {
                    path: 'charts/:id',
                    component: MediaPlaylistPage,
                    props: (route) => ({
                        source: 'home',
                        playlistId: String(route.params.id),
                    }),
                    meta: { backTo: '/charts' },
                },
                {
                    path: 'genres',
                    component: MediaGenresPage,
                    meta: { backTo: '/' },
                },
                {
                    path: 'genres/:id',
                    component: MediaGenrePage,
                    props: (route) => ({
                        genreId: String(route.params.id),
                    }),
                    meta: { backTo: '/genres' },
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
                    meta: { backTo: '/music' },
                },
                {
                    path: 'tracks/:deezerId',
                    component: MusicTrack,
                    meta: { backTo: '/music', backHistory: true },
                },
                {
                    path: 'artists',
                    component: MediaArtistsPage,
                    props: { source: 'library' },
                    meta: { backTo: '/music' },
                },
                {
                    path: 'artists/:id',
                    component: MediaArtistPage,
                    props: (route) => ({
                        source: 'library',
                        artistId: String(route.params.id),
                    }),
                    meta: { backTo: '/music' },
                },
                {
                    path: 'albums',
                    component: MediaAlbumsPage,
                    props: { source: 'library' },
                    meta: { backTo: '/music' },
                },
                {
                    path: 'albums/:albumId',
                    component: MediaAlbumPage,
                    props: (route) => ({
                        source: 'library',
                        albumId: String(route.params.albumId),
                    }),
                    meta: { backTo: '/music' },
                },
                {
                    path: 'playlists',
                    component: MediaPlaylistsPage,
                    props: { source: 'library' },
                    meta: { backTo: '/music' },
                },
                {
                    path: 'playlists/:deezerId',
                    component: MediaPlaylistPage,
                    props: (route) => ({
                        source: 'library',
                        playlistId: String(route.params.deezerId),
                    }),
                    meta: { backTo: '/music/playlists' },
                },
            ],
        },
        {
            path: '/login',
            component: LoginPage,
            meta: { public: true, hideHeader: true },
        },
        {
            path: '/profile',
            component: ProfilePage,
            meta: { backTo: '/' },
        },
        {
            path: '/settings',
            component: SettingsLayout,
            meta: { roles: ['ADMIN'] },
            children: [
                {
                    path: '',
                    redirect: '/settings/tracks',
                },
                {
                    path: 'feature-flags',
                    component: SettingsFeatureFlagsPage,
                },
                {
                    path: 'tracks',
                    component: SettingsAllTracksPage,
                },
                {
                    path: 'tracks/:deezerId',
                    component: MusicTrack,
                    props: { context: 'admin' },
                    meta: { backTo: '/settings/tracks', backHistory: true },
                },
            ],
        },
    ],
})

router.beforeEach((_to, from) => {
    if (from.matched.length > 0) rememberRouteScroll(from.path)
})

router.beforeEach(async (to) => {
    const auth = useAuthStore()
    await auth.ensureLoaded()

    if (to.meta.public) {
        if (auth.isAuthenticated && to.path === '/login') return '/'
        return true
    }

    if (!auth.isAuthenticated) {
        return {
            path: '/login',
            query: to.fullPath !== '/' ? { redirect: to.fullPath } : undefined,
        }
    }

    if (to.meta.roles?.length) {
        const role = auth.user?.role
        if (!role || !to.meta.roles.includes(role)) return '/'
    }

    return true
})
