const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'

export const FEATURE_FLAG_TYPES = ['string', 'number', 'boolean'] as const
export type FeatureFlagType = (typeof FEATURE_FLAG_TYPES)[number]

export interface FeatureFlag {
    key: string
    name: string
    description: string
    type: FeatureFlagType
    value: string
}

export type FeatureFlagInput = FeatureFlag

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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${apiUrl}${path}`, init)
    if (!response.ok) throw new Error(await failureMessage(response))
    if (response.status === 204) return undefined as T
    const text = await response.text()
    return text ? (JSON.parse(text) as T) : (undefined as T)
}

export function fetchFeatureFlags(): Promise<FeatureFlag[]> {
    return request<FeatureFlag[]>('/feature-flags')
}

export function createFeatureFlag(input: FeatureFlagInput): Promise<FeatureFlag> {
    return request<FeatureFlag>('/feature-flags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
    })
}

export function updateFeatureFlag(
    currentKey: string,
    input: Partial<FeatureFlagInput>,
): Promise<FeatureFlag> {
    return request<FeatureFlag>(
        `/feature-flags/${encodeURIComponent(currentKey)}`,
        {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
        },
    )
}

export function deleteFeatureFlag(key: string): Promise<{ success: true }> {
    return request<{ success: true }>(
        `/feature-flags/${encodeURIComponent(key)}`,
        { method: 'DELETE' },
    )
}
