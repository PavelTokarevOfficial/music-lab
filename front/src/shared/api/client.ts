export const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'

async function failureMessage(response: Response): Promise<string> {
    const details = await response.text().catch(() => '')
    let message = details || `HTTP ${response.status}`
    try {
        const parsed = JSON.parse(details) as { message?: string | string[] }
        if (parsed.message) {
            message = Array.isArray(parsed.message) ? parsed.message.join(', ') : parsed.message
        }
    } catch {
        // Keep raw response text.
    }
    return message
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${apiUrl}${path}`, init)
    if (!response.ok) throw new Error(await failureMessage(response))
    if (response.status === 204) return undefined as T
    const text = await response.text()
    return text ? (JSON.parse(text) as T) : (undefined as T)
}

export function jsonRequest<T>(path: string, method: string, body: unknown): Promise<T> {
    return request<T>(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
}
