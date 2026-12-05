<!-- The members' home card (S4): the requests still waiting for the person's answer, each one tap from
     the grid where they answer it. Absent while there are none (the count is zero). -->
<script setup lang="ts">
import type { AskedRequest } from '../composables/useMyAvailability'

const SHOWN = 3 // not-policy: as the other members' home cards
const { t } = useT()
const { range, dayBrief } = useDates()
const { data } = await useAPI<{ requests: AskedRequest[] }>('/api/availability/requests', { key: 'availability:asked' })
const waiting = computed(() => (data.value?.requests ?? []).filter(r => r.open && r.state === 'asked'))
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('availability.asked-card.title', { count: waiting.length }) }}
    </p>
    <ul class="space-y-2">
      <li
        v-for="r in waiting.slice(0, SHOWN)"
        :key="r.id"
      >
        <NuxtLink
          :to="`/members/availability/requests/${encodeURIComponent(r.id)}`"
          class="block rounded-md outline-primary hover:bg-elevated focus-visible:outline-2"
        >
          <span class="block text-sm font-medium">{{ r.title }}</span>
          <span class="block text-xs text-muted">{{ t('availability.asked-card.line', { period: range(r.from, r.to), due: dayBrief(r.dueOn) }) }}</span>
        </NuxtLink>
      </li>
    </ul>
    <UButton
      to="/members/availability/requests"
      :label="t('availability.asked-card.all')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
