import { createRouter, createWebHistory } from 'vue-router'

const Home = () => import('@/pages/home/ui/Home.vue')

export const router = createRouter({
    history: createWebHistory(),
    routes: [
        {
            path: '/',
            component: Home,
        },
    ],
})
