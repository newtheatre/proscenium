<!-- Screen 8: an offered slot, new or edited. Its start times can start from one of core's run presets;
     the count of performances it gives updates as the days and times change. -->
<script setup lang="ts">
import { SLOT_LIMITS, slotTimes } from '../../shared/slots'
import type { OfferedSlot } from '../../shared/slots'
import type { BoardSpace } from '../../shared/board'

interface Preset { id: string, name: string, slots: RunSlot[] }
const props = defineProps<{ planId: string, version: number, from: string, to: string, spaces: Pick<BoardSpace, 'id' | 'name' | 'venue'>[], presets: Preset[], usualPreset: string | null, editing: OfferedSlot | null }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const open = defineModel<boolean>('open', { required: true })
const { formEl, refusal, submit } = usePlanDialog(open, () => emit('saved'))
const { $api } = useNuxtApp()
const NONE = '-'

// A new slot starts as the plan's first week, so the usual evenings already give performances.
const weekOn = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10) // not-policy: a week, as days after the first
const blank = () => ({ label: '', spaceId: props.spaces[0]?.id ?? '', dates: { start: props.from, end: [weekOn(props.from), props.to].sort()[0]! }, presetId: NONE, rows: [{ time: '19:30', days: ['4', '5', '6'] }] as SlotRow[], takes: 1 })
const form = ref(blank())
watch(open, (v) => {
  if (!v) return
  const s = props.editing
  form.value = s
    ? { label: s.label, spaceId: s.spaceId, dates: { start: s.firstDay, end: s.lastDay }, presetId: NONE, rows: slotRows(s.pattern), takes: s.takes }
    : blank()
  if (!s && props.usualPreset) usePreset(props.usualPreset)
  refusal.value = null
})

const spaceItems = computed(() => props.spaces.map(s => ({ value: s.id, label: `${s.venue}, ${s.name}` })))
const presetItems = computed(() => [{ value: NONE, label: t('programme-planning.slot.no-preset') }, ...props.presets.map(p => ({ value: p.id, label: p.name }))])
function usePreset(id: string) {
  form.value.presetId = id
  const preset = props.presets.find(p => p.id === id)
  if (preset) form.value.rows = slotRows(preset.slots)
}
const pattern = computed(() => rowSlots(form.value.rows))
const count = computed(() => slotTimes(form.value.dates.start, form.value.dates.end, pattern.value).length)

function save() {
  const body = { label: form.value.label.trim(), spaceId: form.value.spaceId, firstDay: form.value.dates.start, lastDay: form.value.dates.end, pattern: pattern.value, takes: form.value.takes, version: props.version }
  const at = props.editing ? `/api/programme-planning/plans/${props.planId}/slots/${props.editing.id}` : `/api/programme-planning/plans/${props.planId}/slots`
  return submit(() => $api(at as string, { method: props.editing ? 'PATCH' : 'POST', body }), t(props.editing ? 'programme-planning.slot.changed' : 'programme-planning.slot.added', { label: body.label }))
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(editing ? 'programme-planning.slot.edit-title' : 'programme-planning.slot.add-title')"
    :description="t('programme-planning.slot.description')"
  >
    <template #body>
      <UForm
        id="programme-planning-slot"
        ref="formEl"
        :state="form"
        :validate="() => needs({ label: form.label.trim(), spaceId: form.spaceId, pattern: pattern.length ? 'set' : '' })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="label"
          :label="t('programme-planning.slot.label')"
          :help="t('programme-planning.slot.label-help')"
        >
          <UInput
            v-model="form.label"
            :maxlength="SLOT_LIMITS.label"
            autofocus
          />
        </UFormField>
        <UFormField
          name="spaceId"
          :label="t('programme-planning.slot.space')"
        >
          <USelectMenu
            v-model="form.spaceId"
            :items="spaceItems"
            value-key="value"
          />
        </UFormField>
        <UFormField
          name="lastDay"
          :label="t('programme-planning.slot.days')"
        >
          <FieldDateRange
            v-model="form.dates"
            :min="from"
            :max="to"
          />
        </UFormField>
        <UFormField
          v-if="presets.length"
          name="presetId"
          :label="t('programme-planning.slot.preset')"
        >
          <USelect
            :model-value="form.presetId"
            :items="presetItems"
            @update:model-value="usePreset(String($event))"
          />
        </UFormField>
        <UFormField
          name="pattern"
          :label="t('programme-planning.slot.times')"
          :help="t('programme-planning.slot.performances', { count })"
        >
          <RunSlotsField v-model="form.rows" />
        </UFormField>
        <UFormField
          name="takes"
          :label="t('programme-planning.slot.takes')"
          :help="t('programme-planning.slot.takes-help')"
        >
          <FieldNumber
            v-model="form.takes"
            :min="Math.max(1, editing?.taken ?? 0)"
            :max="SLOT_LIMITS.takes"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="programme-planning-slot"
        class="ms-auto"
        :loading="formEl?.loading"
        :label="t(editing ? 'programme-planning.slot.save' : 'programme-planning.slot.add')"
      />
    </template>
  </UModal>
</template>
