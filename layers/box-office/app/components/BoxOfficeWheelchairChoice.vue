<!-- Where wheelchair spaces come from (Matt 2026-11-17, 21:58): handed on (a run to each space's
     usual layout, a performance to its run), a seating layout, or numbers typed in. Used on a
     production's Tickets tab and on a performance's set-up; the parent saves what is chosen. With
     `nested` it has no button of its own: the page's one Save reads `pending` and saves it. -->
<script setup lang="ts">
import type { z } from 'zod'
import type { wheelchairChoice } from '../../server/input'

type Choice = z.input<typeof wheelchairChoice>
interface Layout { id: string, name: string, usual: boolean, spaceName?: string | null }

const props = defineProps<{ layouts: Layout[], sections: { id: string, name: string }[], current: Choice, inheritLabel: string, inheritDescription: string, nested?: boolean }>()
const emit = defineEmits<{ save: [choice: Choice] }>()
const { t } = useT()

const state = reactive({ use: 'inherit' as Choice['use'], layoutId: undefined as string | undefined, wheelchairSpaces: 2, seatsPerSpace: 2, seatsBandId: undefined as string | undefined })
// Reset only when the saved choice itself changes: a parent's reload hands over an equal new
// object, which must not undo a choice being made.
watch(() => JSON.stringify(props.current), () => {
  const c = props.current
  state.use = c.use
  state.layoutId = c.use === 'layout' ? c.layoutId : undefined
  if (c.use === 'numbers') Object.assign(state, { wheelchairSpaces: c.wheelchairSpaces, seatsPerSpace: c.seatsPerSpace, seatsBandId: c.seatsBandId ?? undefined })
}, { immediate: true })

const ways = computed(() => [
  { value: 'inherit', label: props.inheritLabel, description: props.inheritDescription },
  ...(props.layouts.length ? [{ value: 'layout', label: t('box-office.layouts.choice.layout') }] : []),
  { value: 'numbers', label: t('box-office.layouts.choice.numbers') },
])
const items = computed(() => props.layouts.map((l) => {
  const name = l.usual ? t('box-office.layouts.usual-name', { name: l.name }) : l.name
  return { value: l.id, label: l.spaceName ? `${name}, ${l.spaceName}` : name }
}))

function chosen(): Choice | null {
  if (state.use === 'inherit') return { use: 'inherit' }
  if (state.use === 'layout') return state.layoutId ? { use: 'layout', layoutId: state.layoutId } : null
  const from = props.sections.length > 1 && state.seatsBandId && state.seatsBandId !== props.sections[0]!.id ? { seatsBandId: state.seatsBandId } : {}
  return { use: 'numbers', wheelchairSpaces: state.wheelchairSpaces, seatsPerSpace: state.seatsPerSpace, ...from }
}
const sectionItems = computed(() => props.sections.map(s => ({ value: s.id, label: s.name })))
const unchanged = computed(() => JSON.stringify(chosen()) === JSON.stringify(props.current))
function submit() {
  const choice = chosen()
  if (choice) emit('save', choice)
}
// What a Save elsewhere would save: null while nothing has changed or a layout is still to be chosen.
defineExpose({ pending: computed(() => unchanged.value ? null : chosen()) })
</script>

<template>
  <UForm
    :state="state"
    class="space-y-4"
    :nested="nested"
    :validate="nested ? undefined : () => needs({ layoutId: state.use === 'layout' ? state.layoutId : true })"
    novalidate
    @submit="submit"
  >
    <UFormField
      :label="t('box-office.layouts.choice.legend')"
      name="use"
    >
      <URadioGroup
        v-model="state.use"
        :items="ways"
      />
    </UFormField>
    <UFormField
      v-if="state.use === 'layout'"
      :label="t('box-office.layouts.performance.layout')"
      name="layoutId"
      required
    >
      <USelectMenu
        v-model="state.layoutId"
        value-key="value"
        :items="items"
        :placeholder="t('box-office.layouts.performance.placeholder')"
      />
    </UFormField>
    <div
      v-if="state.use === 'numbers'"
      class="grid gap-4 sm:grid-cols-2"
    >
      <UFormField
        :label="t('box-office.layouts.spaces-label')"
        name="wheelchairSpaces"
        required
      >
        <FieldNumber
          v-model="state.wheelchairSpaces"
          :min="0"
          :max="500"
        />
      </UFormField>
      <UFormField
        :label="t('box-office.layouts.each-label')"
        name="seatsPerSpace"
        :help="t('box-office.layouts.each-help')"
        required
      >
        <FieldNumber
          v-model="state.seatsPerSpace"
          :min="0"
          :max="20"
        />
      </UFormField>
      <UFormField
        v-if="sections.length > 1 && state.seatsPerSpace"
        :label="t('box-office.layouts.section-label')"
        name="seatsBandId"
      >
        <USelect
          :model-value="state.seatsBandId ?? sections[0]!.id"
          :items="sectionItems"
          @update:model-value="state.seatsBandId = $event"
        />
      </UFormField>
    </div>
    <UButton
      v-if="!nested"
      type="submit"
      color="neutral"
      variant="outline"
      :label="t('box-office.layouts.choice.save')"
      :disabled="unchanged"
    />
  </UForm>
</template>
