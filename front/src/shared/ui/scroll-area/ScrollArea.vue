<script setup lang="ts">
import type { ScrollAreaRootProps } from "reka-ui"
import type { HTMLAttributes } from "vue"
import { reactiveOmit } from "@vueuse/core"
import { cn } from "cn"
import { ScrollAreaCorner, ScrollAreaRoot, ScrollAreaViewport } from "reka-ui"
import { ref } from "vue"
import ScrollBar from "./ScrollBar.vue"

const props = defineProps<
  ScrollAreaRootProps & {
    class?: HTMLAttributes["class"]
    viewportClass?: HTMLAttributes["class"]
  }
>()

const delegatedProps = reactiveOmit(props, "class", "viewportClass")
const viewportComponent = ref<InstanceType<typeof ScrollAreaViewport> | null>(null)

defineExpose({
  getViewport: () =>
    (viewportComponent.value as { viewportElement?: HTMLElement | null } | null)
      ?.viewportElement ?? null,
})
</script>

<template>
  <ScrollAreaRoot
    data-slot="scroll-area"
    v-bind="delegatedProps"
    :class="cn('relative', props.class)"
  >
    <ScrollAreaViewport
      ref="viewportComponent"
      data-slot="scroll-area-viewport"
      :class="
        cn(
          'focus-visible:ring-ring/50 size-full rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-3 focus-visible:outline-1',
          props.viewportClass,
        )
      "
    >
      <slot />
    </ScrollAreaViewport>
    <ScrollBar />
    <ScrollAreaCorner />
  </ScrollAreaRoot>
</template>
