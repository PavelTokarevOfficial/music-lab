import { createApp } from 'vue'
import App from '@/app/ui/App.vue'
import { router } from '@/app/providers/router/index'
import '@/app/styles/style.css'

export function createAppInstance() {
    const app = createApp(App)

    app.use(router)

    return app
}
