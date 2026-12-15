<!-- Who of the people called is not free on the call's day (rule F2, as the planner's strip reads it):
     each by name with a word against the usual call time, never the reason. Nothing shows when all are free. -->
<script setup lang="ts">
import type { StripPerson } from '../../shared/strip'

const props = defineProps<{ day: string, away: StripPerson[], called: string[] }>()
const { t } = useT()
const { time, dayNamed } = useDates()
const shown = computed(() => props.away.filter(p => props.called.includes(p.accountId)))
const wordOf = (p: StripPerson) => t(`rehearsals.strip.${p.word}`, { from: p.from ? time(p.from) : '', until: p.until ? time(p.until) : '' })
</script>

<template>
  <UAlert
    v-if="shown.length"
    color="warning"
    variant="subtle"
    icon="i-lucide-user-x"
    :title="t('rehearsals.planner.called-away', { day: dayNamed(day) })"
    :description="t('rehearsals.planner.called-away-help')"
  >
    <template #actions>
      <ul class="space-y-0.5 text-sm">
        <li
          v-for="p in shown"
          :key="p.accountId"
        >
          {{ t('rehearsals.planner.called-away-line', { name: p.name, word: wordOf(p) }) }}
        </li>
      </ul>
    </template>
  </UAlert>
</template>
