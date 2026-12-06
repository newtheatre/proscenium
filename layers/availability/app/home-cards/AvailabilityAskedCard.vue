<!-- The members' home card (S4): the requests still waiting for the person's answer, each one tap from
     the grid where they answer it. Absent while there are none (the count is zero). -->
<script setup lang="ts">
import type { AskedRequest } from '../composables/useMyAvailability'

const { t } = useT()
const { range, dayBrief } = useDates()
const { data } = await useAPI<{ requests: AskedRequest[] }>('/api/availability/requests', { key: 'availability:asked' })
const waiting = computed(() => (data.value?.requests ?? []).filter(r => r.open && r.state === 'asked'))
const items = computed(() => waiting.value.map(r => ({
  id: r.id,
  title: r.title,
  detail: t('availability.asked-card.line', { period: range(r.from, r.to), due: dayBrief(r.dueOn) }),
  to: `/members/availability/requests/${encodeURIComponent(r.id)}`,
})))
</script>

<template>
  <HomeCardLink
    :text="t('availability.asked-card.title', { count: waiting.length })"
    to="/members/availability/requests"
    :action="t('availability.asked-card.all')"
  >
    <HomeCardList :items="items" />
  </HomeCardLink>
</template>
