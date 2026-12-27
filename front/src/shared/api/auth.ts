import {
    getRefreshToken,
    jsonRequest,
    publicJsonRequest,
    request,
} from './client'

export type UserRole = 'ADMIN' | 'USER'

export interface AuthUser {
    id: string
    email: string
    role: UserRole
}

export interface AuthTokensResponse {
    accessToken: string
    refreshToken: string
    expiresIn: number
    tokenType: 'Bearer'
    user: AuthUser
}

export function loginRequest(
    email: string,
    password: string
): Promise<AuthTokensResponse> {
    return publicJsonRequest<AuthTokensResponse>('/auth/login', 'POST', {
        email,
        password,
    })
}

export function fetchCurrentUser(): Promise<AuthUser> {
    return request<AuthUser>('/auth/me')
}

export function logoutRequest(): Promise<void> {
    const refreshToken = getRefreshToken()
    return request<void>('/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
    })
}

export function refreshTokenRequest(
    refreshToken: string
): Promise<AuthTokensResponse> {
    return publicJsonRequest<AuthTokensResponse>('/auth/refresh', 'POST', {
        refreshToken,
    })
}

export function revokeRefreshTokenRequest(
    refreshToken: string
): Promise<void> {
    return jsonRequest<void>('/auth/logout', 'POST', { refreshToken })
}
