import { createRouter, createWebHistory } from 'vue-router'

const Home = () => import('@/pages/home').then((module) => module.Home)
const Music = () => import('@/pages/music').then((module) => module.Music)
const MusicArtist = () => import('@/pages/music').then((module) => module.MusicArtist)
const MusicTrack = () => import('@/pages/music').then((module) => module.MusicTrack)
const Settings = () => import('@/pages/settings').then((module) => module.Settings)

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
