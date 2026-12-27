<script setup lang="ts">
import { LogOut, UserRound } from '@lucide/vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/features/auth'
import { Button } from '@/shared/ui/button'

const router = useRouter()
const auth = useAuthStore()

async function onLogout() {
    await auth.logout()
    await router.replace('/login')
}
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-2xl">
            <h1 class="text-3xl font-bold">Профиль</h1>
            <p class="mt-2 text-sm text-zinc-400">Данные учётной записи</p>

            <section
                v-if="auth.user"
                class="mt-8 rounded-2xl border border-zinc-700/70 bg-zinc-800 p-6"
            >
                <div class="flex items-center gap-4">
                    <div
                        class="flex size-16 shrink-0 items-center justify-center rounded-full border border-white/10 bg-zinc-900 text-amber-400"
                    >
                        <UserRound :size="28" />
                    </div>
                    <div class="min-w-0">
                        <p class="truncate text-lg font-semibold">{{ auth.user.email }}</p>
                        <p class="mt-1 text-sm text-zinc-400">
                            {{ auth.user.role === 'ADMIN' ? 'Администратор' : 'Пользователь' }}
                        </p>
                    </div>
                </div>

                <div class="mt-6 border-t border-white/10 pt-6">
                    <Button
                        variant="destructive"
                        type="button"
                        @click="onLogout"
                    >
                        <LogOut :size="16" />
                        Выйти
                    </Button>
                </div>
            </section>
        </div>
    </main>
</template>
