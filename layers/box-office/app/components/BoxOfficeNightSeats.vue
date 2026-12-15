<!-- One night's own seats (performance set-up, "Where this night differs"): a number for each section,
     how many are taken and what the run sells, and a way back to the run's seats where they differ. -->
<script setup lang="ts">
interface Band { id: string, name: string, kind: string }

const props = defineProps<{
  bands: Band[]
  /** Seats taken in each section, by band. */
  taken: Record<string, number>
  /** The run's seats for each section; empty when the run has none of its own. */
  runSeats: Record<string, number>
  houseCapacity: number | null
  sectioned: boolean
  runUrl: string
}>()
const capacity = defineModel<Record<string, number>>({ required: true })
const { t } = useT()

const seating = computed(() => props.bands.filter(b => b.kind !== 'wheelchair'))
const runHasSeats = computed(() => Object.keys(props.runSeats).length > 0)
const differsFromRun = (bandId: string) => runHasSeats.value && (capacity.value[bandId] ?? 0) !== (props.runSeats[bandId] ?? 0)
function followRunSeats() {
  for (const b of seating.value) capacity.value[b.id] = props.runSeats[b.id] ?? 0
}
function seatsHelp(b: Band): string {
  const taken = t('box-office.setup.capacity.taken', { count: props.taken[b.id] ?? 0 })
  return runHasSeats.value && b.kind !== 'wheelchair' ? `${taken}. ${t('box-office.setup.own.run-sells', { count: props.runSeats[b.id] ?? 0 })}` : taken
}
const description = computed(() => {
  if (!props.sectioned) return props.houseCapacity ? t('box-office.setup.capacity.house-whole', { capacity: props.houseCapacity }) : t('box-office.setup.capacity.description-whole')
  const total = Object.values(capacity.value).reduce((sum, n) => sum + (n ?? 0), 0)
  return props.houseCapacity ? t('box-office.setup.capacity.house', { capacity: props.houseCapacity, total }) : t('box-office.setup.capacity.description')
})
</script>

<template>
  <FieldGroup
    :title="t('box-office.setup.capacity.title')"
    :description="description"
    first
  >
    <p
      v-if="!bands.length"
      class="text-sm text-muted"
    >
      {{ t('box-office.setup.own.no-run') }}
      <ULink :to="runUrl">
        {{ t('box-office.setup.run-link') }}
      </ULink>
    </p>
    <div
      v-else
      class="flex flex-wrap gap-x-6 gap-y-4"
    >
      <UFormField
        v-for="b in bands"
        :key="b.id"
        :label="sectioned ? b.name : t('box-office.setup.capacity.whole')"
        :help="seatsHelp(b)"
      >
        <FieldNumber
          v-model="capacity[b.id]"
          class="w-40"
          :min="0"
        />
      </UFormField>
    </div>
    <UButton
      v-if="seating.some(b => differsFromRun(b.id))"
      color="neutral"
      variant="link"
      class="px-0"
      icon="i-lucide-undo-2"
      :label="t('box-office.setup.own.follow-seats')"
      @click="followRunSeats"
    />
  </FieldGroup>
</template>
