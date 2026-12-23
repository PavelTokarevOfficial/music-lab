import type { Component } from 'vue'

export interface MediaGridItem {
    id: string
    title: string
    subtitle?: string
    image?: string | null
    icon?: Component
    href?: string | null
    to?: string | null
}
