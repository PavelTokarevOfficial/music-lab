const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'

export interface FeatureFlag {
    key: string
    name: string
    description: string
    value: string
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

export async function fetchFeatureFlags(): Promise<FeatureFlag[]> {
    const response = await fetch(`${apiUrl}/feature-flags`)
    if (!response.ok) throw new Error(await failureMessage(response))
    return (await response.json()) as FeatureFlag[]
}

export async function updateFeatureFlag(
    key: string,
    value: string,
): Promise<FeatureFlag> {
    const response = await fetch(
        `${apiUrl}/feature-flags/${encodeURIComponent(key)}`,
        {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ value }),
        },
    )
    if (!response.ok) throw new Error(await failureMessage(response))
    return (await response.json()) as FeatureFlag
}
