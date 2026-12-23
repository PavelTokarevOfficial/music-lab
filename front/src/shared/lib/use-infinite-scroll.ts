import { computed, onBeforeUnmount, watch, type Ref } from 'vue'

export function useInfiniteScroll(
    target: Ref<HTMLElement | null>,
    onIntersect: () => void,
    enabled: () => boolean
) {
    const active = computed(() => enabled())
    let observer: IntersectionObserver | null = null

    function disconnect() {
        observer?.disconnect()
        observer = null
    }

    watch(
        [target, active],
        ([element, isActive]) => {
            disconnect()
            if (!element || !isActive || typeof IntersectionObserver === 'undefined') return
            observer = new IntersectionObserver(
                (entries) => {
                    if (entries.some((entry) => entry.isIntersecting)) onIntersect()
                },
                { rootMargin: '300px' }
            )
            observer.observe(element)
        },
        { immediate: true }
    )

    onBeforeUnmount(disconnect)
}
