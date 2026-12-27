import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin } from '@tanstack/vue-query'
import App from '@/app/App.vue'
import { router } from '@/app/routes'
import { queryClient, setUnauthorizedHandler } from '@/shared/api'
import { useAuthStore } from '@/features/auth'
import '@/app/styles/style.css'

export function createAppInstance() {
    const app = createApp(App)

    const pinia = createPinia()
    app.use(pinia)
    app.use(VueQueryPlugin, { queryClient })

    setUnauthorizedHandler(() => {
        useAuthStore(pinia).clearSession()
        if (router.currentRoute.value.path !== '/login') {
            void router.replace({
                path: '/login',
                query: { redirect: router.currentRoute.value.fullPath },
            })
        }
    })

    app.use(router)

    return app
}
