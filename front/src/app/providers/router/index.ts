import { createRouter, createWebHistory } from 'vue-router'

const Home = () => import('@/pages/home/ui/Home.vue')
const Music = () => import('@/pages/music/ui/Music.vue')
const MusicArtists = () => import('@/pages/music/ui/MusicArtists.vue')
const MusicTracks = () => import('@/pages/music/ui/MusicTracks.vue')
const MusicArtist = () => import('@/pages/music/ui/MusicArtist.vue')
const Settings = () => import('@/pages/settings/ui/Settings.vue')

export const router = createRouter({
    history: createWebHistory(),
    routes: [
        {
            path: '/',
            component: Home,
        },
        {
            path: '/settings',
            component: Settings,
        },
        {
            path: '/music',
            component: Music,
            children: [
                {
                    path: '',
                    redirect: '/music/artists',
                },
                {
                    path: 'artists',
                    component: MusicArtists,
                },
                {
                    path: 'tracks',
                    component: MusicTracks,
                },
                {
                    path: 'artists/:id',
                    component: MusicArtist,
                    meta: { fullPage: true },
                },
            ],
        },
    ],
})
