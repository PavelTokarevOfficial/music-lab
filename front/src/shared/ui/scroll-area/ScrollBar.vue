<script setup lang="ts">
import type { ScrollAreaScrollbarProps } from "reka-ui"
import type { HTMLAttributes } from "vue"
import { reactiveOmit } from "@vueuse/core"
import { cn } from "cn"
import { ScrollAreaScrollbar, ScrollAreaThumb } from "reka-ui"

const props = withDefaults(defineProps<ScrollAreaScrollbarProps & { class?: HTMLAttributes["class"] }>(), {
  orientation: "vertical",
})

const delegatedProps = reactiveOmit(props, "class")
</script>

<template>
  <ScrollAreaScrollbar
    data-slot="scroll-area-scrollbar"
    v-bind="delegatedProps"
    :class="
      cn('flex touch-none select-none',
         orientation === 'vertical'
           && 'h-full w-2 p-0.5',
         orientation === 'horizontal'
           && 'h-2 flex-col p-0.5',
         props.class)"
  >
    <ScrollAreaThumb
      data-slot="scroll-area-thumb"
      class="relative flex-1 rounded-full bg-zinc-300/25 transition-colors duration-200 hover:bg-zinc-300/45"
    />
  </ScrollAreaScrollbar>
</template>
