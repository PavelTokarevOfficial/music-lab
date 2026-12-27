import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
    clearAuthTokens,
    fetchCurrentUser,
    hasAuthTokens,
    loginRequest,
    logoutRequest,
    resetQueryCache,
    setAuthTokens,
    type AuthUser,
} from '@/shared/api'

export const useAuthStore = defineStore('auth', () => {
    const user = ref<AuthUser | null>(null)
    const loading = ref(false)
    const initialized = ref(false)
    const error = ref('')
    let restorePromise: Promise<void> | null = null

    const isAuthenticated = computed(() => Boolean(user.value))
    const isAdmin = computed(() => user.value?.role === 'ADMIN')

    async function login(email: string, password: string): Promise<void> {
        loading.value = true
        error.value = ''
        try {
            const tokens = await loginRequest(email, password)
            resetQueryCache()
            setAuthTokens(tokens.accessToken, tokens.refreshToken)
            user.value = tokens.user
            initialized.value = true
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Не удалось войти'
            throw reason
        } finally {
            loading.value = false
        }
    }

    async function logout(): Promise<void> {
        try {
            if (hasAuthTokens()) await logoutRequest()
        } catch {
            // Local sign-out must still succeed when the API is unreachable.
        } finally {
            clearAuthTokens()
            user.value = null
            initialized.value = true
            resetQueryCache()
        }
    }

    async function ensureLoaded(): Promise<void> {
        if (initialized.value) return
        if (!hasAuthTokens()) {
            user.value = null
            initialized.value = true
            return
        }
        if (restorePromise) return restorePromise
        restorePromise = (async () => {
            try {
                user.value = await fetchCurrentUser()
            } catch {
                clearAuthTokens()
                user.value = null
                resetQueryCache()
            } finally {
                initialized.value = true
                restorePromise = null
            }
        })()
        return restorePromise
    }

    function clearSession(): void {
        clearAuthTokens()
        user.value = null
        initialized.value = true
        resetQueryCache()
    }

    return {
        user,
        loading,
        initialized,
        error,
        isAuthenticated,
        isAdmin,
        login,
        logout,
        ensureLoaded,
        clearSession,
    }
})
