<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { LogIn } from '@lucide/vue'
import { useAuthStore } from '@/features/auth'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const email = ref('')
const password = ref('')

function redirectTarget(): string {
    const target = route.query.redirect
    if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//')) {
        return '/'
    }
    return target
}

async function onSubmit() {
    if (!email.value.trim() || !password.value) {
        auth.error = 'Укажите email и пароль'
        return
    }
    try {
        await auth.login(email.value.trim(), password.value)
        await router.replace(redirectTarget())
    } catch {
        // Error message is exposed through the auth store.
    }
}
</script>

<template>
    <main class="flex min-h-screen items-center justify-center bg-zinc-900 px-4 py-12 text-zinc-100">
        <section class="w-full max-w-sm rounded-2xl border border-white/10 bg-zinc-900/70 p-6">
            <h1 class="text-2xl font-bold">Вход в Music Lab</h1>
            <p class="mt-2 text-sm text-zinc-400">
                Войдите, чтобы открыть свою медиатеку.
            </p>

            <form
                class="mt-6 space-y-4"
                novalidate
                @submit.prevent="onSubmit"
            >
                <label class="block space-y-1.5">
                    <span class="text-sm font-medium text-zinc-300">Email</span>
                    <Input
                        v-model="email"
                        type="email"
                        autocomplete="username"
                        placeholder="user@gmail.com"
                        :disabled="auth.loading"
                    />
                </label>
                <label class="block space-y-1.5">
                    <span class="text-sm font-medium text-zinc-300">Пароль</span>
                    <Input
                        v-model="password"
                        type="password"
                        autocomplete="current-password"
                        placeholder="••••••"
                        :disabled="auth.loading"
                    />
                </label>

                <p
                    v-if="auth.error"
                    class="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                    role="alert"
                >
                    {{ auth.error }}
                </p>

                <Button
                    type="submit"
                    class="w-full"
                    :disabled="auth.loading"
                >
                    <LogIn :size="16" />
                    {{ auth.loading ? 'Вход…' : 'Войти' }}
                </Button>
            </form>
        </section>
    </main>
</template>
