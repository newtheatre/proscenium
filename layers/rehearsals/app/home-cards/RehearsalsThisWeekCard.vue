<!-- The members' home card (M4): the person's next three calls in the coming seven days, each at their
     own time, with "See all". Absent while there are none (the count is zero). -->
<script setup lang="ts">
import type { MyCall } from '../../shared/mine'

const WEEK = 7 * 86_400_000 // not-policy: part 5's "this week", the next seven days

const { t } = useT()
const { dayBrief, time } = useDates()
const { data } = await useAPI<{ calls: MyCall[] }>('/api/rehearsals/me/calls', { key: 'rehearsals:mine' })
const at = (c: MyCall) => c.fromAt ?? c.startsAt
const coming = computed(() => {
  const now = Date.now()
  return (data.value?.calls ?? []).filter(c => c.state === 'published' && c.endsAt > now && at(c) < now + WEEK)
})
const items = computed(() => coming.value.map(c => ({
  id: c.id,
  title: t('rehearsals.mine.name', { call: c.title ?? c.kind, production: c.production }),
  detail: t('rehearsals.week-card.when', { day: dayBrief(at(c)), from: time(at(c)), to: time(c.untilAt ?? c.endsAt), place: c.place }),
  to: `/account/rehearsals/${encodeURIComponent(c.id)}`,
})))
</script>

<template>
  <HomeCardLink
    :text="t('rehearsals.week-card.title', { count: coming.length })"
    to="/account/rehearsals"
    :action="t('rehearsals.week-card.all')"
  >
    <HomeCardList :items="items" />
  </HomeCardLink>
</template>
