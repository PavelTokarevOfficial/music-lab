import { createApp } from 'vue'
import App from '@/app/App.vue'
import { router } from '@/app/routes'
import '@/app/styles/style.css'

export function createAppInstance() {
    const app = createApp(App)

    app.use(router)

    return app
}
