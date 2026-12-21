import { createRouter, createWebHistory } from 'vue-router'

const Home = () => import('@/pages/home/ui/Home.vue')
const Music = () => import('@/pages/music/ui/Music.vue')
const MusicArtist = () => import('@/pages/music/ui/MusicArtist.vue')
const MusicTrack = () => import('@/pages/music/ui/MusicTrack.vue')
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
        },
        {
            path: '/music/artists',
            redirect: '/music',
        },
        {
            path: '/music/tracks',
            redirect: '/music',
        },
        {
            path: '/music/artists/:id',
            component: MusicArtist,
        },
        {
            path: '/music/tracks/:deezerId',
            component: MusicTrack,
        },
    ],
})
