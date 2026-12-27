import { jsonRequest, request } from '@/shared/api'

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

export const featureFlagKeys = {
    all: () => ['feature-flags'] as const,
}

export function fetchFeatureFlags(): Promise<FeatureFlag[]> {
    return request<FeatureFlag[]>('/feature-flags')
}

export function createFeatureFlag(input: FeatureFlagInput): Promise<FeatureFlag> {
    return jsonRequest<FeatureFlag>('/feature-flags', 'POST', input)
}

export function updateFeatureFlag(
    currentKey: string,
    input: Partial<FeatureFlagInput>
): Promise<FeatureFlag> {
    return jsonRequest<FeatureFlag>(
        `/feature-flags/${encodeURIComponent(currentKey)}`,
        'PATCH',
        input
    )
}

export function deleteFeatureFlag(key: string): Promise<{ success: true }> {
    return request<{ success: true }>(`/feature-flags/${encodeURIComponent(key)}`, {
        method: 'DELETE',
    })
}
