<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowUp } from '@lucide/vue'
import { Button } from '@/shared/ui/button'

const props = defineProps<{
    container?: HTMLElement | null
}>()

const visible = ref(false)
let boundContainer: HTMLElement | null = null
let mounted = false

function scrollTop() {
    return props.container ? props.container.scrollTop : window.scrollY
}

function viewportHeight() {
    return props.container ? props.container.clientHeight : window.innerHeight
}

function updateVisibility() {
    const height = viewportHeight()
    visible.value = height > 0 && scrollTop() >= height
}

function scrollToTop() {
    const reduceMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const options: ScrollToOptions = {
        top: 0,
        left: 0,
        behavior: reduceMotion ? 'auto' : 'smooth',
    }
    if (props.container) {
        props.container.scrollTo(options)
    } else {
        window.scrollTo(options)
    }
}

function unbind() {
    boundContainer?.removeEventListener('scroll', updateVisibility)
    boundContainer = null
    window.removeEventListener('scroll', updateVisibility)
    window.removeEventListener('resize', updateVisibility)
}

function bind() {
    unbind()
    window.addEventListener('resize', updateVisibility)
    if (props.container) {
        boundContainer = props.container
        boundContainer.addEventListener('scroll', updateVisibility, { passive: true })
    } else {
        window.addEventListener('scroll', updateVisibility, { passive: true })
    }
    updateVisibility()
}

onMounted(() => {
    mounted = true
    bind()
})

watch(
    () => props.container,
    () => {
        if (mounted) bind()
    }
)

onBeforeUnmount(() => {
    mounted = false
    unbind()
})
</script>

<template>
    <Transition name="scroll-top">
        <Button
            v-if="visible"
            variant="outline"
            size="icon"
            aria-label="Наверх"
            title="Наверх"
            class="fixed right-4 bottom-24 z-30 size-9 rounded-full border-white/10 bg-zinc-900/60 text-zinc-400 backdrop-blur-sm transition-colors hover:border-white/15 hover:bg-zinc-800/80 hover:text-zinc-200 focus-visible:border-white/20 focus-visible:ring-white/15 dark:border-white/10 dark:bg-zinc-900/60 dark:hover:border-white/15 dark:hover:bg-zinc-800/80 sm:right-6"
            @click="scrollToTop"
        >
            <ArrowUp :size="18" />
        </Button>
    </Transition>
</template>

<style scoped>
.scroll-top-enter-active,
.scroll-top-leave-active {
    transition:
        opacity 180ms ease,
        transform 180ms ease;
}

.scroll-top-enter-from,
.scroll-top-leave-to {
    opacity: 0;
    transform: translateY(4px);
}

@media (prefers-reduced-motion: reduce) {
    .scroll-top-enter-active,
    .scroll-top-leave-active {
        transition: none;
    }
}
</style>
