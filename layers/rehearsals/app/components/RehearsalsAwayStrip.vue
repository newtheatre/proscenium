<!-- One day of the planner's unavailable strip (P1; rule F2): each person busy over the usual call
     time by initials and a word against it, "late 19:30" or "leaves 21:00"; the full name on hover or
     focus, never the reason. -->
<script setup lang="ts">
import type { StripPerson } from '../../shared/strip'

defineProps<{ people: StripPerson[] }>()
const { t } = useT()
const { time } = useDates()
const wordOf = (p: StripPerson) => t(`rehearsals.strip.${p.word}`, { from: p.from ? time(p.from) : '', until: p.until ? time(p.until) : '' })
</script>

<template>
  <ul
    v-if="people.length"
    class="mb-1 flex flex-wrap gap-1"
    :aria-label="t('rehearsals.strip.label')"
  >
    <li
      v-for="p in people"
      :key="p.accountId"
    >
      <UTooltip :text="p.name">
        <span
          tabindex="0"
          class="inline-flex items-center gap-1 rounded border border-default px-1 text-xs"
        >
          <span
            class="font-semibold"
            aria-hidden="true"
          >{{ rehearsalsInitials(p.name) }}</span>
          <span class="sr-only">{{ p.name }}</span>
          <span class="text-muted">{{ wordOf(p) }}</span>
        </span>
      </UTooltip>
    </li>
  </ul>
</template>
