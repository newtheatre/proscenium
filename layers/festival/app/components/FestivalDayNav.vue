<!-- The day tabs of a festival's timetable, sticky at the top: each day's label, or its weekday and
     date. The current one is marked for screen readers as well as by look. -->
<script setup lang="ts">
import type { FestivalDay } from '../../shared/festival'

const props = defineProps<{ slug: string, days: FestivalDay[], current?: string, dayLink?: (day: string) => string }>()
const link = (day: string) => props.dayLink?.(day) ?? `/festival/${props.slug}/${day}`
const { t } = useT()
const { dayBrief } = useDates()
</script>

<template>
  <nav
    :aria-label="t('festival.public.days')"
    class="sticky top-0 z-10 -mx-4 mb-4 overflow-x-auto bg-default px-4 py-2"
  >
    <ul class="flex gap-2">
      <li
        v-for="d in days"
        :key="d.operatingDay"
      >
        <UButton
          :to="link(d.operatingDay)"
          :label="d.label ?? dayBrief(d.operatingDay)"
          :aria-current="d.operatingDay === current ? 'page' : undefined"
          :variant="d.operatingDay === current ? 'solid' : 'outline'"
          color="neutral"
          size="sm"
        />
      </li>
    </ul>
  </nav>
</template>
