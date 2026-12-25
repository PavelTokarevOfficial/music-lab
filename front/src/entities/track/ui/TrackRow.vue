<script setup lang="ts">
import { Pause, Play, Heart } from '@lucide/vue'
import { Badge } from '@/shared/ui/badge'

const props = withDefaults(
    defineProps<{
        title: string
        subtitle?: string | null
        cover?: string | null
        size?: 'sm' | 'md'
        position?: number | string | null
        duration?: string | null
        active?: boolean
        playing?: boolean
        playDisabled?: boolean
        playTitle?: string
        playAriaLabel?: string
        preview?: boolean
        titleTo?: string
        titleHref?: string
        favorite?: boolean
        favoritePending?: boolean
        showFavorite?: boolean
    }>(),
    {
        subtitle: '',
        cover: null,
        size: 'md',
        position: null,
        duration: '',
        active: false,
        playing: false,
        playDisabled: false,
        playTitle: '',
        playAriaLabel: '',
        preview: false,
        titleTo: '',
        titleHref: '',
        favorite: false,
        favoritePending: false,
        showFavorite: false,
    }
)

const emit = defineEmits<{
    play: []
    pause: []
    toggleFavorite: []
}>()

function onPlayClick() {
    if (props.playing) {
        emit('pause')
        return
    }
    if (props.playDisabled) return
    emit('play')
}

function onFavoriteClick() {
    if (props.favoritePending) return
    emit('toggleFavorite')
}
</script>

<template>
    <article
        class="flex items-center gap-3 rounded-xl ring-1 ring-inset transition-all duration-300"
        :class="[
            active ? 'bg-amber-500/15 ring-amber-400/45' : 'bg-zinc-800 ring-transparent',
            size === 'sm' ? 'p-2 pr-4' : 'p-1.5 pr-4',
        ]"
    >
        <span
            v-if="position != null"
            class="w-6 shrink-0 text-center text-sm font-semibold transition-colors"
            :class="active ? 'text-amber-300' : 'text-zinc-500'"
        >
            {{ position }}
        </span>
        <div
            class="group relative shrink-0 overflow-hidden rounded-lg bg-zinc-700"
            :class="size === 'sm' ? 'h-14 w-14' : 'h-16 w-16'"
        >
            <img
                v-if="cover"
                :src="cover"
                :alt="title"
                class="h-full w-full object-cover"
            />
            <button
                type="button"
                @click="onPlayClick"
                :disabled="playDisabled && !playing"
                :title="playTitle"
                :aria-label="playAriaLabel"
                class="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100 disabled:cursor-not-allowed disabled:group-hover:opacity-60"
            >
                <Pause
                    v-if="playing"
                    :size="size === 'sm' ? 22 : 24"
                    fill="currentColor"
                    class="text-white"
                />
                <Play
                    v-else
                    :size="size === 'sm' ? 22 : 24"
                    fill="currentColor"
                    class="translate-x-0.5 text-white"
                />
            </button>
        </div>
        <div class="min-w-0 flex-1">
            <div class="flex min-w-0 items-center gap-2">
                <RouterLink
                    v-if="titleTo"
                    :to="titleTo"
                    class="min-w-0 truncate font-semibold hover:underline"
                    :class="active ? 'text-amber-100' : ''"
                >
                    {{ title }}
                </RouterLink>
                <a
                    v-else-if="titleHref"
                    :href="titleHref"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="min-w-0 truncate font-semibold hover:underline"
                    :class="active ? 'text-amber-100' : ''"
                >
                    {{ title }}
                </a>
                <div
                    v-else
                    class="min-w-0 truncate font-semibold"
                    :class="active ? 'text-amber-100' : ''"
                >
                    {{ title }}
                </div>
                <Badge
                    v-if="preview"
                    variant="outline"
                    class="shrink-0 border-zinc-600/60 bg-zinc-900/40 px-1.5 py-0 text-[10px] leading-4 font-medium text-zinc-400"
                    :class="active ? 'border-amber-400/30 text-amber-200/80' : ''"
                >
                    Предпросмотр
                </Badge>
            </div>
            <div
                v-if="subtitle"
                class="truncate text-sm"
                :class="active ? 'text-amber-200/75' : 'text-zinc-400'"
            >
                {{ subtitle }}
            </div>
        </div>
        <slot name="status" />
        <span
            v-if="duration"
            class="shrink-0 text-sm tabular-nums transition-colors"
            :class="active ? 'text-amber-200/80' : 'text-zinc-500'"
        >
            {{ duration }}
        </span>
        <slot name="actions" />
        <button
            v-if="showFavorite"
            type="button"
            @click="onFavoriteClick"
            :disabled="favoritePending"
            :aria-label="favorite ? 'Удалить из избранного' : 'Добавить в избранное'"
            :title="favorite ? 'Удалить из избранного' : 'Добавить в избранное'"
            class="shrink-0 rounded-full p-2 transition-colors hover:bg-zinc-700 disabled:cursor-wait disabled:opacity-50"
        >
            <Heart
                :class="favorite ? 'fill-amber-500 text-amber-500' : 'text-zinc-300'"
                class="size-5"
            />
        </button>
    </article>
</template>
