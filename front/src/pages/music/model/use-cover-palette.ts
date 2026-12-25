import { ref, watch } from 'vue'
import { getSwatches, type Color } from 'colorthief'

const DEFAULT_THEME: Record<string, string> = {
    '--track-accent': '#71717a',
    '--track-accent-contrast': '#fafafa',
    '--track-accent-soft': 'rgb(113 113 122 / 0.18)',
    '--track-accent-glow': 'rgb(113 113 122 / 0.24)',
    '--track-glow-a': 'rgb(113 113 122 / 0.2)',
    '--track-glow-b': 'rgb(63 63 70 / 0.18)',
    '--track-hero-from': 'rgb(82 82 91 / 0.22)',
    '--track-hero-to': 'rgb(39 39 42 / 0.22)',
    '--track-border': 'rgb(113 113 122 / 0.28)',
}

function cssColor(color: Color, alpha = 1): string {
    const { r, g, b } = color.rgb()
    if (alpha >= 1) return `rgb(${r} ${g} ${b})`
    return `rgb(${r} ${g} ${b} / ${alpha})`
}

function buildTheme(
    accent: Color,
    ambient: Color,
    secondary: Color
): Record<string, string> {
    return {
        '--track-accent': accent.hex(),
        '--track-accent-contrast': accent.textColor,
        '--track-accent-soft': cssColor(accent, 0.18),
        '--track-accent-glow': cssColor(accent, 0.42),
        '--track-glow-a': cssColor(ambient, 0.55),
        '--track-glow-b': cssColor(secondary, 0.32),
        '--track-hero-from': cssColor(accent, 0.3),
        '--track-hero-to': cssColor(ambient, 0.24),
        '--track-border': cssColor(accent, 0.32),
    }
}

export function useCoverPalette(imageUrl: () => string | null | undefined) {
    const themeStyle = ref<Record<string, string>>({ ...DEFAULT_THEME })
    const ready = ref(false)
    let requestId = 0

    watch(
        imageUrl,
        (url) => {
            const current = ++requestId
            themeStyle.value = { ...DEFAULT_THEME }
            ready.value = false
            if (!url) return

            const image = new Image()
            image.crossOrigin = 'anonymous'
            image.onload = () => {
                void (async () => {
                    try {
                        const swatches = await getSwatches(image, {
                            colorCount: 8,
                            quality: 10,
                        })
                        if (current !== requestId) return
                        const accent =
                            swatches.Vibrant?.color ??
                            swatches.LightVibrant?.color ??
                            swatches.Muted?.color ??
                            swatches.DarkVibrant?.color ??
                            swatches.DarkMuted?.color
                        if (!accent) return
                        const ambient =
                            swatches.DarkVibrant?.color ??
                            swatches.DarkMuted?.color ??
                            swatches.Muted?.color ??
                            accent
                        const secondary =
                            swatches.LightVibrant?.color ??
                            swatches.LightMuted?.color ??
                            swatches.Vibrant?.color ??
                            ambient
                        themeStyle.value = buildTheme(accent, ambient, secondary)
                        ready.value = true
                    } catch {
                        // Keep the neutral zinc theme when pixels cannot be read.
                    }
                })()
            }
            image.src = url
        },
        { immediate: true }
    )

    return { themeStyle, ready }
}
