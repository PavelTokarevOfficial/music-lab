import type { Router, RouterScrollBehavior } from 'vue-router'

interface ScrollPosition {
    left: number
    top: number
}

const RESTORE_TIMEOUT_MS = 4000

const rememberedPositions = new Map<string, ScrollPosition>()
let backNavigationPending = false
let cancelActiveRestore: (() => void) | null = null

function prefersReducedMotion(): boolean {
    return (
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
}

export function rememberRouteScroll(path: string) {
    rememberedPositions.set(path, { left: window.scrollX, top: window.scrollY })
}

export function cancelRouteScrollRestore() {
    cancelActiveRestore?.()
    cancelActiveRestore = null
}

function restoreRouteScroll(position: ScrollPosition) {
    cancelRouteScrollRestore()

    let finished = false
    let timeoutId = 0
    let frameId = 0
    let observer: ResizeObserver | null = null

    function finish() {
        if (finished) return
        finished = true
        window.clearTimeout(timeoutId)
        if (frameId) window.cancelAnimationFrame(frameId)
        observer?.disconnect()
        window.removeEventListener('wheel', onUserInteraction)
        window.removeEventListener('touchstart', onUserInteraction)
        window.removeEventListener('keydown', onUserInteraction)
        window.removeEventListener('pointerdown', onUserInteraction)
        if (cancelActiveRestore === finish) cancelActiveRestore = null
    }

    function apply() {
        if (finished) return
        window.scrollTo({
            left: position.left,
            top: position.top,
            behavior: 'auto',
        })
        const reachedLeft = Math.abs(window.scrollX - position.left) <= 1
        const reachedTop = Math.abs(window.scrollY - position.top) <= 1
        if (reachedLeft && reachedTop) finish()
    }

    function onUserInteraction() {
        finish()
    }

    cancelActiveRestore = finish
    if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(apply)
        observer.observe(document.documentElement)
        if (document.body) observer.observe(document.body)
    }
    window.addEventListener('wheel', onUserInteraction, { passive: true })
    window.addEventListener('touchstart', onUserInteraction, { passive: true })
    window.addEventListener('keydown', onUserInteraction)
    window.addEventListener('pointerdown', onUserInteraction)
    timeoutId = window.setTimeout(finish, RESTORE_TIMEOUT_MS)

    apply()
    frameId = window.requestAnimationFrame(apply)
}

export async function pushBackWithScrollRestore(router: Router, path: string) {
    backNavigationPending = true
    try {
        const failure = await router.push(path)
        if (failure) backNavigationPending = false
    } catch (error) {
        backNavigationPending = false
        throw error
    }
}

function consumeBackNavigation(): boolean {
    const pending = backNavigationPending
    backNavigationPending = false
    return pending
}

export const routeScrollBehavior: RouterScrollBehavior = (to, from, savedPosition) => {
    cancelRouteScrollRestore()
    const backRequested = consumeBackNavigation()
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'

    if (to.hash) {
        return { el: to.hash, behavior }
    }

    if (savedPosition) {
        restoreRouteScroll(savedPosition)
        return false
    }

    if (backRequested) {
        const saved = rememberedPositions.get(to.path)
        if (saved) {
            restoreRouteScroll(saved)
            return false
        }
        return { left: 0, top: 0 }
    }

    if (from.matched.length === 0) {
        return { left: 0, top: 0 }
    }

    return { left: 0, top: 0, behavior }
}
