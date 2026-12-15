<!-- The call editor (screen P2), a side panel over the planner: kind, day and times, a room or a place
     in words, the running order's units, the people named directly, own times and notes. Warnings show after
     saving and never stop it. A draft can be published or deleted; a published call cancelled with a note. -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'
import type { SeenCall } from '../../server/schedule-view'
import type { Schedule } from '../../server/schedules'
import type { Unit } from '../../server/units'
import type { StripPerson } from '../../shared/strip'

const props = defineProps<{
  productionId: string
  call: SeenCall | null
  day: string
  schedule: Schedule | null
  kinds: { id: string, label: string }[]
  people: { accountId: string, name: string }[]
  units: Unit[]
  /** Who is in a unit, and who is not free on a day of the week shown (F2), to say who called is away. */
  membersOf?: (unitId: string) => string[]
  away?: (day: string) => StripPerson[]
  /** A3: attendance is taken here. */
  attendance?: boolean
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [], made: [callId: string] }>()
const { t } = useT()
const formEl = useFormRef('formEl')
const editor = useCallEditor({
  productionId: () => props.productionId, call: () => props.call, day: () => props.day, schedule: () => props.schedule, kinds: () => props.kinds,
  saved: async () => emit('saved'),
})
const { form, refusal, warnings, confirming, busy } = editor
const cancelling = ref(false)
const cancelNote = ref('')

watch(open, (now) => {
  if (now) {
    editor.reset()
    cancelling.value = false
    cancelNote.value = ''
  }
}, { immediate: true })
// A new call that saved with warnings becomes that call, keeping the form and its warnings.
watch(() => props.call?.id, (_now, before) => {
  if (open.value && before) editor.reset()
})

const unitItems = computed(() => props.units.filter(u => u.state === 'active' || form.units.includes(u.id)).map(u => ({ value: u.id, label: [u.label, u.name].filter(Boolean).join(' ') })))
const awayOn = computed(() => props.away?.(form.day) ?? [])
const peopleItems = computed(() => props.people.map(p => ({ value: p.accountId, label: p.name, description: awayOn.value.some(a => a.accountId === p.accountId) ? t('rehearsals.planner.not-free') : undefined })))
const called = computed(() => [...new Set([...form.people, ...form.units.flatMap(u => props.membersOf?.(u) ?? [])])])
const nameOf = (accountId: string) => props.people.find(p => p.accountId === accountId)?.name ?? t('rehearsals.planner.someone')
const timeOf = (value: string) => {
  try { return value ? parseTime(value) : undefined }
  catch { return undefined }
}
const required = () => needs({
  kindTermId: form.kindTermId, day: form.day, from: form.from, until: form.until,
  ...(form.where === 'room' ? { bookableId: form.bookableId } : { place: form.place.trim() }),
})
const editable = computed(() => !props.call || props.call.state === 'draft' || props.call.state === 'published')
const title = computed(() => props.call ? t('rehearsals.planner.edit') : t('rehearsals.planner.new'))
const startedForManager = computed(() => !!props.call && (props.call.state === 'published' || props.call.state === 'done') && props.call.startsAt <= Date.now())
const afterStart = computed(() => !!props.attendance && startedForManager.value)

async function save() {
  const made = !props.call
  const callId = await editor.save(confirming.value)
  if (!callId || !made) return
  if (warnings.value.length) emit('made', callId)
  else open.value = false
}
async function publish() {
  if (await editor.publish()) open.value = false
}
async function remove() {
  if (await editor.remove()) open.value = false
}
async function cancel() {
  if (await editor.cancel(cancelNote.value.trim())) open.value = false
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title"
    :description="call ? t(`rehearsals.planner.state.${call.state}`) : undefined"
  >
    <template #body>
      <RehearsalsAttendance
        v-if="afterStart && call"
        class="mb-4"
        :call="call"
        :name-of="nameOf"
        @marked="emit('saved')"
      />
      <RehearsalsReport
        v-if="startedForManager && call"
        class="mb-4"
        :call-id="call.id"
      />
      <UForm
        id="rehearsals-call"
        ref="formEl"
        :state="form"
        :validate="required"
        :disabled="!editable"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="confirming ? null : refusal" />
        <UAlert
          v-if="confirming"
          color="warning"
          variant="subtle"
          icon="i-lucide-user-minus"
          :title="t('rehearsals.planner.confirm-removal')"
          :description="t('rehearsals.planner.confirm-removal-help')"
        />
        <RehearsalsCallWarnings
          :warnings="warnings"
          :name-of="nameOf"
        />
        <UFormField
          name="kindTermId"
          :label="t('rehearsals.planner.kind')"
          required
        >
          <USelect
            v-model="form.kindTermId"
            :items="kinds.map(k => ({ value: k.id, label: k.label }))"
          />
        </UFormField>
        <UFormField
          name="title"
          :label="t('rehearsals.planner.title')"
          :hint="t('core.form.optional')"
          :help="t('rehearsals.planner.title-help')"
        >
          <UInput
            v-model="form.title"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          name="day"
          :label="t('rehearsals.planner.day')"
          required
        >
          <FieldDate v-model="form.day" />
        </UFormField>
        <div class="flex flex-wrap gap-4">
          <UFormField
            name="from"
            :label="t('rehearsals.planner.from')"
            required
          >
            <UInputTime
              :model-value="timeOf(form.from)"
              class="w-32"
              @update:model-value="form.from = $event ? $event.toString().slice(0, 5) : ''"
            />
          </UFormField>
          <UFormField
            name="until"
            :label="t('rehearsals.planner.until')"
            required
          >
            <UInputTime
              :model-value="timeOf(form.until)"
              class="w-32"
              @update:model-value="form.until = $event ? $event.toString().slice(0, 5) : ''"
            />
          </UFormField>
        </div>
        <RehearsalsCallWhere v-model="form" />
        <RehearsalsRoomCheck
          v-model="form"
          :production-id="productionId"
          :call-id="call?.id ?? null"
        />
        <UFormField
          name="units"
          :label="t('rehearsals.planner.units')"
          :help="t('rehearsals.planner.units-help')"
        >
          <USelectMenu
            v-model="form.units"
            :items="unitItems"
            value-key="value"
            multiple
          />
        </UFormField>
        <UFormField
          name="people"
          :label="t('rehearsals.planner.people')"
          :help="t('rehearsals.planner.people-help')"
        >
          <USelectMenu
            v-model="form.people"
            :items="peopleItems"
            value-key="value"
            multiple
          />
        </UFormField>
        <RehearsalsCalledAway
          :day="form.day"
          :away="awayOn"
          :called="called"
        />
        <RehearsalsCallTimes
          v-model="form"
          :call="call"
          :name-of="nameOf"
        />
        <UFormField
          name="notes"
          :label="t('rehearsals.planner.notes')"
          :hint="t('core.form.optional')"
          :help="t('rehearsals.planner.notes-help')"
        >
          <UTextarea
            v-model="form.notes"
            :rows="3"
            maxlength="2000"
          />
        </UFormField>
        <UFormField
          name="privateNotes"
          :label="t('rehearsals.planner.private-notes')"
          :hint="t('core.form.optional')"
          :help="t('rehearsals.planner.private-notes-help')"
        >
          <UTextarea
            v-model="form.privateNotes"
            :rows="2"
            maxlength="2000"
          />
        </UFormField>
        <UFormField
          v-if="cancelling"
          name="cancelNote"
          :label="t('rehearsals.planner.cancel-note')"
          :help="t('rehearsals.planner.cancel-note-help')"
          required
        >
          <UTextarea
            v-model="cancelNote"
            :rows="2"
            maxlength="300"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <RehearsalsCallActions
        v-model:cancelling="cancelling"
        :state="call?.state ?? null"
        :busy="busy"
        :confirming="confirming"
        :note-given="!!cancelNote.trim()"
        @publish="publish"
        @remove="remove"
        @cancel="cancel"
      />
    </template>
  </USlideover>
</template>
