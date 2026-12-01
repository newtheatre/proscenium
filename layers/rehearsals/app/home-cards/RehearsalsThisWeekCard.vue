<!-- The members' home card (M4): the person's next three calls in the coming seven days, each at their
     own time, with "See all". Absent while there are none (the count is zero). -->
<script setup lang="ts">
import type { MyCall } from '../../shared/mine'

const WEEK = 7 * 86_400_000 // not-policy: part 5's "this week", the next seven days
const SHOWN = 3 // not-policy: part 5's "next three calls"

const { t } = useT()
const { dayBrief, time } = useDates()
const { data } = await useAPI<{ calls: MyCall[] }>('/api/rehearsals/me/calls', { key: 'rehearsals:mine' })
const at = (c: MyCall) => c.fromAt ?? c.startsAt
const coming = computed(() => {
  const now = Date.now()
  return (data.value?.calls ?? []).filter(c => c.state === 'published' && c.endsAt > now && at(c) < now + WEEK)
})
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('rehearsals.week-card.title', { count: coming.length }) }}
    </p>
    <ul class="space-y-2">
      <li
        v-for="c in coming.slice(0, SHOWN)"
        :key="c.id"
      >
        <NuxtLink
          :to="`/account/rehearsals/${encodeURIComponent(c.id)}`"
          class="block rounded-md outline-primary hover:bg-elevated focus-visible:outline-2"
        >
          <span class="block text-sm font-medium">{{ t('rehearsals.mine.name', { call: c.title ?? c.kind, production: c.production }) }}</span>
          <span class="block text-xs text-muted">{{ t('rehearsals.week-card.when', { day: dayBrief(at(c)), from: time(at(c)), to: time(c.untilAt ?? c.endsAt), place: c.place }) }}</span>
        </NuxtLink>
      </li>
    </ul>
    <UButton
      to="/account/rehearsals"
      :label="t('rehearsals.week-card.all')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
