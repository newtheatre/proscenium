<!-- The few records a home card names (the three soonest, say), each a link to where it is dealt with.
     The card's own sentence carries the count, so the list stops at `shown` without saying so. -->
<script setup lang="ts">
export interface HomeCardItem { id: string, title: string, detail?: string, to: string }

const props = withDefaults(defineProps<{ items: HomeCardItem[], shown?: number }>(), { shown: 3 }) // not-policy: a card's "three soonest"
const listed = computed(() => props.items.slice(0, props.shown))
</script>

<template>
  <ul
    v-if="listed.length"
    class="space-y-2"
  >
    <li
      v-for="item in listed"
      :key="item.id"
    >
      <NuxtLink
        :to="item.to"
        class="block rounded-md outline-primary hover:bg-elevated focus-visible:outline-2"
      >
        <span class="block text-sm font-medium">{{ item.title }}</span>
        <span
          v-if="item.detail"
          class="block text-xs text-muted"
        >{{ item.detail }}</span>
      </NuxtLink>
    </li>
  </ul>
</template>
