<!-- The bordered list used wherever a page lists a record's parts (a venue's spaces, a vocabulary's
     terms, search results). Rows are RecordListItem. A flush list reaches the card's sides, and its
     top or bottom only where it is the first or last thing in the card, so words above it keep their gap. -->
<script setup lang="ts">
defineProps<{
  label?: string
  /** The id of the heading that names it, in place of `label` (RecordListGroup). */
  labelledBy?: string
  /** No frame of its own, for a list that fills a PageSection: the card is the frame. */
  flush?: boolean
}>()
</script>

<template>
  <ul
    class="divide-y divide-default"
    :class="flush ? '-mx-4 first:-mt-4 last:-mb-4 sm:-mx-6 sm:first:-mt-6 sm:last:-mb-6' : 'overflow-hidden rounded-lg border border-default bg-default'"
    :aria-label="label"
    :aria-labelledby="labelledBy"
  >
    <slot />
  </ul>
</template>
