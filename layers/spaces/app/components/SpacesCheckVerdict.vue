<!-- What the live check says would happen to a booking (SP-15 to SP-17), as Book a room and the move
     dialog show it: the outcome, the nearest free time to take instead, and what is in the way. -->
<script setup lang="ts">
export interface BookingCheck {
  outcome: 'confirm' | 'request' | 'refused'
  rule: string | null
  reason: string | null
  remedy: string | null
  external: boolean
  blockers: { kind: string, startsAt: number, endsAt: number, label?: string }[]
  nearest: { startsAt: number, endsAt: number } | null
  overridden: string[]
  bumps: boolean
}
export interface Verdict { color: 'success' | 'warning' | 'error', icon: string, title: string, description?: string }

defineProps<{ verdict: Verdict | null, check: BookingCheck | null, checking: boolean }>()
const emit = defineEmits<{ take: [nearest: { startsAt: number, endsAt: number }] }>()
const { t } = useT()
const dates = useDates()
</script>

<template>
  <div aria-live="polite">
    <UAlert
      v-if="verdict"
      :color="verdict.color"
      variant="subtle"
      :icon="checking ? 'i-lucide-loader-circle' : verdict.icon"
      :title="verdict.title"
      :description="verdict.description"
    >
      <template
        v-if="check?.nearest"
        #actions
      >
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          :label="t('spaces.book.take-nearest', { when: dates.range(check.nearest.startsAt, check.nearest.endsAt, 'dateTime') })"
          @click="emit('take', check.nearest)"
        />
      </template>
    </UAlert>
    <ul
      v-if="verdict && check?.blockers.length"
      class="mt-2 space-y-1 text-sm text-muted"
    >
      <li
        v-for="(b, i) in check.blockers"
        :key="i"
      >
        {{ t(`spaces.book.blocker.${b.kind}`, { what: b.label ?? t('spaces.calendar.booked'), from: dates.time(b.startsAt), to: dates.time(b.endsAt) }) }}
      </li>
    </ul>
  </div>
</template>
