<!-- Setting a production's rehearsal period and usual call (RH-05): the first and last day, and the
     start, length and room or place a new call takes unless it says otherwise. -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'
import type { Schedule } from '../../server/schedules'

const props = defineProps<{ productionId: string, schedule: Schedule | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()
const { toRefusal, fieldErrors } = useRefusal()
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const form = reactive({ period: { start: '', end: '' }, defaultStart: '', defaultLengthMinutes: null as number | null, defaultBookableId: undefined as string | undefined, defaultPlace: '' })
const rooms = await useUsualRooms()

watch(open, (now) => {
  if (!now) return
  refusal.value = null
  const s = props.schedule
  Object.assign(form, { period: { start: s?.firstDate ?? '', end: s?.lastDate ?? '' }, defaultStart: s?.defaultStart ?? '', defaultLengthMinutes: s?.defaultLengthMinutes ?? null, defaultBookableId: s?.defaultBookableId ?? undefined, defaultPlace: s?.defaultPlace ?? '' })
})

function timeOf(value: string) {
  try { return value ? parseTime(value) : undefined }
  catch { return undefined }
}

const required = () => needs({ period: form.period.start && form.period.end ? 'set' : '' })

async function save() {
  refusal.value = null
  try {
    await $api(`/api/rehearsals/productions/${encodeURIComponent(props.productionId)}/schedule`, {
      method: 'PUT',
      body: {
        firstDate: form.period.start, lastDate: form.period.end, defaultStart: form.defaultStart || null, defaultLengthMinutes: form.defaultLengthMinutes,
        defaultPlace: form.defaultPlace || null, defaultBookableId: form.defaultBookableId || null, teamSees: props.schedule?.teamSees ?? null,
      },
    })
    toast.add({ title: t('rehearsals.schedule.saved'), color: 'success' })
    emit('saved')
    open.value = false
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="schedule ? t('rehearsals.schedule.change') : t('rehearsals.schedule.set')"
  >
    <template #body>
      <UForm
        id="rehearsals-schedule"
        ref="formEl"
        :state="form"
        :validate="required"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="period"
          :label="t('rehearsals.schedule.period')"
          :help="t('rehearsals.schedule.period-help')"
          required
        >
          <FieldDateRange v-model="form.period" />
        </UFormField>
        <UFormField
          name="defaultStart"
          :label="t('rehearsals.schedule.usual-start')"
          :help="t('rehearsals.schedule.usual-start-help')"
        >
          <UInputTime
            :model-value="timeOf(form.defaultStart)"
            class="w-32"
            @update:model-value="form.defaultStart = $event ? $event.toString().slice(0, 5) : ''"
          />
        </UFormField>
        <UFormField
          name="defaultLengthMinutes"
          :label="t('rehearsals.schedule.usual-length')"
        >
          <MinutesInput v-model="form.defaultLengthMinutes" />
        </UFormField>
        <UFormField
          name="defaultBookableId"
          :label="t('rehearsals.schedule.usual-room')"
          :help="t('rehearsals.schedule.usual-room-help')"
        >
          <USelectMenu
            v-model="form.defaultBookableId"
            :items="rooms.items.value"
            value-key="value"
            :placeholder="t('rehearsals.schedule.no-usual-room')"
            clear
          />
        </UFormField>
        <UFormField
          name="defaultPlace"
          :label="t('rehearsals.schedule.usual-place')"
          :help="t('rehearsals.schedule.usual-place-help')"
        >
          <UInput
            v-model="form.defaultPlace"
            maxlength="200"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="rehearsals-schedule"
        :label="t('rehearsals.schedule.save')"
      />
    </template>
  </USlideover>
</template>
