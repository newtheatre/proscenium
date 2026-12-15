<!-- A titled part of a page: its heading, an optional line of explanation, actions beside the
     heading, the content, and an optional footer for the section's own buttons. Every page divides
     itself with this, so headings are one size and one level everywhere. Content that renders nothing
     (a list behind a v-if) leaves no empty band between the heading and the footer, and a list that is
     all the content is flush without saying so: the card is its frame (core-kit proposal 2). A `bare`
     section is the heading over content that draws its own cards, with no card around it (UI-46). -->
<script setup lang="ts">
import { Comment, Fragment, Text, type VNode } from 'vue'

defineProps<{ title: string, description?: string, bare?: boolean }>()
const slots = defineSlots<{ default?: () => VNode[], actions?: () => unknown, footer?: () => unknown }>()
const id = useId()
// The lone list meets the card's edges, as a flush one does; anything beside it keeps the list framed.
const LONE_LIST = 'space-y-4 [&>[data-record-list]:only-child]:-m-4 sm:[&>[data-record-list]:only-child]:-m-6 [&>[data-record-list]:only-child]:rounded-none [&>[data-record-list]:only-child]:border-0'
const BARE = { root: 'overflow-visible rounded-none bg-transparent ring-0 divide-y-0', header: 'p-0 pb-3 sm:px-0', body: 'p-0 sm:p-0 space-y-4', footer: 'p-0 pt-3 sm:px-0' }
function filled(nodes: VNode[]): boolean {
  return nodes.some(n => n.type === Comment
    ? false
    : n.type === Fragment
      ? Array.isArray(n.children) && filled(n.children as VNode[])
      : n.type !== Text || !!String(n.children).trim())
}
</script>

<template>
  <UCard
    as="section"
    :aria-labelledby="id"
    :ui="bare ? BARE : { body: LONE_LIST }"
  >
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div
          class="min-w-0 flex-1"
          :class="description ? 'basis-44' : 'basis-24'"
        >
          <h2
            :id="id"
            class="font-semibold text-highlighted"
          >
            {{ title }}
          </h2>
          <p
            v-if="description"
            class="text-sm text-muted"
          >
            {{ description }}
          </p>
        </div>
        <slot name="actions" />
      </div>
    </template>
    <template
      v-if="slots.default && filled(slots.default())"
      #default
    >
      <slot />
    </template>
    <template
      v-if="$slots.footer"
      #footer
    >
      <div class="flex flex-wrap items-center justify-end gap-3">
        <slot name="footer" />
      </div>
    </template>
  </UCard>
</template>
