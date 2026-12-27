export const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'

const ACCESS_TOKEN_KEY = 'music-lab.access-token'
const REFRESH_TOKEN_KEY = 'music-lab.refresh-token'

let refreshPromise: Promise<boolean> | null = null

type UnauthorizedHandler = () => void

let unauthorizedHandler: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
    unauthorizedHandler = handler
}

export function getAccessToken(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY)
}

export function setAuthTokens(accessToken: string, refreshToken: string): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
}

export function clearAuthTokens(): void {
    localStorage.removeItem(ACCESS_TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
}

export function hasAuthTokens(): boolean {
    return Boolean(getAccessToken() && getRefreshToken())
}

async function failureMessage(response: Response): Promise<string> {
    const details = await response.text().catch(() => '')
    let message = details || `HTTP ${response.status}`
    try {
        const parsed = JSON.parse(details) as { message?: string | string[] }
        if (parsed.message) {
            message = Array.isArray(parsed.message)
                ? parsed.message.join(', ')
                : parsed.message
        }
    } catch {
        // Keep raw response text.
    }
    return message
}

async function parseResponse<T>(response: Response): Promise<T> {
    if (!response.ok) throw new Error(await failureMessage(response))
    if (response.status === 204) return undefined as T
    const text = await response.text()
    return text ? (JSON.parse(text) as T) : (undefined as T)
}

async function refreshAccessToken(): Promise<boolean> {
    if (refreshPromise) return refreshPromise
    refreshPromise = (async () => {
        const refreshToken = getRefreshToken()
        if (!refreshToken) return false
        try {
            const response = await fetch(`${apiUrl}/auth/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refreshToken }),
            })
            if (!response.ok) return false
            const payload = (await response.json()) as {
                accessToken?: string
                refreshToken?: string
            }
            if (!payload.accessToken || !payload.refreshToken) return false
            setAuthTokens(payload.accessToken, payload.refreshToken)
            return true
        } catch {
            return false
        } finally {
            refreshPromise = null
        }
    })()
    return refreshPromise
}

async function fetchWithAuth(
    path: string,
    init: RequestInit | undefined,
    allowRefresh: boolean
): Promise<Response> {
    const headers = new Headers(init?.headers)
    const accessToken = getAccessToken()
    if (accessToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${accessToken}`)
    }
    const response = await fetch(`${apiUrl}${path}`, { ...init, headers })
    if (response.status !== 401 || !allowRefresh || !getRefreshToken()) {
        return response
    }

    const refreshed = await refreshAccessToken()
    if (refreshed) {
        const retryHeaders = new Headers(init?.headers)
        const nextToken = getAccessToken()
        if (nextToken) retryHeaders.set('Authorization', `Bearer ${nextToken}`)
        return fetch(`${apiUrl}${path}`, { ...init, headers: retryHeaders })
    }

    clearAuthTokens()
    unauthorizedHandler?.()
    return response
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetchWithAuth(path, init, true)
    return parseResponse<T>(response)
}

export async function publicRequest<T>(
    path: string,
    init?: RequestInit
): Promise<T> {
    const response = await fetch(`${apiUrl}${path}`, init)
    return parseResponse<T>(response)
}

export function jsonRequest<T>(
    path: string,
    method: string,
    body: unknown
): Promise<T> {
    return request<T>(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
}

export function publicJsonRequest<T>(
    path: string,
    method: string,
    body: unknown
): Promise<T> {
    return publicRequest<T>(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
}
