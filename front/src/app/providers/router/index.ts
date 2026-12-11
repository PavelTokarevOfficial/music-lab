import { createRouter, createWebHistory } from 'vue-router'

const Home = () => import('@/pages/home/ui/Home.vue')
const Models = () => import('@/pages/models/ui/Models.vue')

export const router = createRouter({
    history: createWebHistory(),
    routes: [
        {
            path: '/',
            component: Home,
        },
        {
            path: '/models',
            component: Models,
        },
    ],
})
