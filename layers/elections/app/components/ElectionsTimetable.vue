<!-- An election's timetable as a stepper (screens 2 and 14): each stage with its time in the
     theatre's zone, the one it is at now, and a line on what happens next and when. -->
<script setup lang="ts">
const props = defineProps<{ election: TimetableTimes & { cancelledReason?: string | null }, audience?: 'console' | 'public' }>()

const { t, te } = useT()
const { dateTime } = useDates()
const steps = computed(() => timetableSteps(props.election))
const current = computed(() => currentStep(props.election, steps.value))
const items = computed(() => steps.value.map((s, i) => ({
  value: i,
  title: t(`elections.timetable.steps.${s.id}`),
  description: s.at ? dateTime(s.at) : undefined,
  icon: i < current.value ? 'i-lucide-check' : undefined,
  disabled: true,
})))
// When the next stage falls: the time of the step the election is at now.
const next = computed(() => {
  const e = props.election
  if (e.state === 'cancelled') return t('elections.timetable.next.cancelled', { reason: e.cancelledReason ?? '' })
  const key = props.audience === 'public' && te(`elections.timetable.public.${e.state}`) ? `elections.timetable.public.${e.state}` : `elections.timetable.next.${e.state}`
  const at = steps.value[current.value]?.at
  return t(e.state === 'scheduled' && e.nominationsOpenAt === null ? 'elections.timetable.next.scheduled-no-nominations' : key, { when: at ? dateTime(at) : '' })
})
</script>

<template>
  <div class="space-y-4">
    <p
      class="text-sm font-medium"
      role="status"
    >
      {{ next }}
    </p>
    <UStepper
      :model-value="current"
      :items="items"
      orientation="vertical"
      size="sm"
      disabled
    />
  </div>
</template>
