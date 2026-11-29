<!-- A schedule made from a report, or one changed from the Schedules list (REP-14): cadence, day,
     time, dates and who it goes to. Only a manager sends to others; anyone else sends to themselves. -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'
import { SCHEDULE_CADENCES, SCHEDULE_PERIODS, type ScheduleListed, type SchedulesAnswer } from '../../shared/schedules'

const props = defineProps<{ report?: { id: string, scope: string | null, scoped: boolean }, schedule?: ScheduleListed | null }>()
const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()
const { toRefusal, fieldErrors } = useRefusal()
const { dayItems } = useScheduleWords()
const { data: context } = await useAPI<SchedulesAnswer>('/api/reports/schedules', { key: 'reports:schedules' })

interface Form { cadence: ScheduleListed['cadence'], onDay: number | null, sendAt: string, periodRule: ScheduleListed['periodRule'], recipients: { accountId: string, name: string }[] }
const form = reactive<Form>({ cadence: 'weekly', onDay: 1, sendAt: '07:00', periodRule: 'last-week', recipients: [] })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const formEl = useTemplateRef<{ setErrors: (e: { name: string, message: string }[]) => void }>('formEl')
const picking = ref<string | undefined>()
const saving = ref(false)
const managing = computed(() => !!context.value?.mayManageAll)
const scoped = computed(() => props.schedule ? !!props.schedule.scope : !!props.report?.scoped)

watch(open, (now) => {
  if (!now) return
  refusal.value = null
  const s = props.schedule
  Object.assign(form, s
    ? { cadence: s.cadence, onDay: s.onDay, sendAt: s.sendAt, periodRule: s.periodRule, recipients: [...s.recipients] }
    : { cadence: 'weekly', onDay: 1, sendAt: context.value?.sendAt ?? '07:00', periodRule: scoped.value ? 'scope' : 'last-week', recipients: context.value ? [{ accountId: context.value.me, name: t('reports.schedules.you') }] : [] })
}, { immediate: true })
watch(() => form.cadence, (c) => {
  const days = dayItems(c)
  if (!days.length) form.onDay = null
  else if (!days.some(d => d.value === form.onDay)) form.onDay = 1
})

const cadences = computed(() => SCHEDULE_CADENCES.map(c => ({ value: c, label: t(`reports.schedules.cadences.${c}`) })))
const periods = computed(() => SCHEDULE_PERIODS.filter(p => p !== 'scope' || scoped.value).map(p => ({ value: p, label: t(`reports.periods.${p}`) })))
const time = computed({
  get: () => {
    try {
      return parseTime(form.sendAt)
    }
    catch {
      return undefined
    }
  },
  set: (v) => { if (v) form.sendAt = v.toString().slice(0, 5) },
})
function add(person?: { id: string, label: string }) {
  if (person && !form.recipients.some(r => r.accountId === person.id)) form.recipients.push({ accountId: person.id, name: person.label })
  picking.value = undefined
}
const validate = () => [
  ...(form.recipients.length ? [] : [{ name: 'recipients', message: t('reports.schedules.need-someone') }]),
  ...(dayItems(form.cadence).length && !form.onDay ? [{ name: 'onDay', message: t('reports.schedules.need-day') }] : []),
]

async function save() {
  saving.value = true
  refusal.value = null
  const body = { cadence: form.cadence, onDay: form.onDay, sendAt: form.sendAt, periodRule: form.periodRule, recipients: form.recipients.map(r => r.accountId) }
  try {
    if (props.schedule) await $api(`/api/reports/schedules/${props.schedule.id}`, { method: 'PATCH', body: { ...body, scope: props.schedule.scope } })
    else await $api('/api/reports/schedules', { method: 'POST', body: { ...body, report: props.report!.id, scope: props.report!.scope } })
    toast.add({ title: t(props.schedule ? 'reports.schedules.changed' : 'reports.schedules.made'), color: 'success', actions: props.schedule ? undefined : [{ label: t('reports.navigation.schedules.label'), to: '/console/reports/schedules' }] })
    await refreshNuxtData('reports:schedules')
    open.value = false
    emit('saved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(schedule ? 'reports.schedules.change-title' : 'reports.schedules.new-title')"
  >
    <template #body>
      <UForm
        id="reports-schedule"
        ref="formEl"
        :attach="false"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('reports.schedules.cadence')"
            name="cadence"
          >
            <USelect
              v-model="form.cadence"
              :items="cadences"
            />
          </UFormField>
          <UFormField
            v-if="dayItems(form.cadence).length"
            :label="t('reports.schedules.day')"
            name="onDay"
          >
            <USelect
              :model-value="form.onDay ?? undefined"
              :items="dayItems(form.cadence)"
              @update:model-value="(v: number) => form.onDay = v"
            />
          </UFormField>
          <UFormField
            :label="t('reports.schedules.time')"
            name="sendAt"
          >
            <UInputTime
              v-model="time"
              class="w-32"
            />
          </UFormField>
          <UFormField
            :label="t('reports.period')"
            name="periodRule"
          >
            <USelect
              v-model="form.periodRule"
              :items="periods"
            />
          </UFormField>
        </div>
        <UFormField
          :label="t('reports.schedules.recipients')"
          :help="managing ? t('reports.schedules.recipients-help') : t('reports.schedules.to-you')"
          name="recipients"
        >
          <div class="space-y-2">
            <div
              v-if="managing && form.recipients.length"
              class="flex flex-wrap gap-2"
            >
              <UBadge
                v-for="r in form.recipients"
                :key="r.accountId"
                color="neutral"
                variant="subtle"
                class="gap-1"
              >
                {{ r.name }}
                <IconButton
                  icon="i-lucide-x"
                  size="xs"
                  :label="t('reports.schedules.remove', { name: r.name })"
                  @click="form.recipients = form.recipients.filter(o => o.accountId !== r.accountId)"
                />
              </UBadge>
            </div>
            <PersonPicker
              v-if="managing"
              v-model="picking"
              :placeholder="t('reports.schedules.add-person')"
              :exclude="form.recipients.map(r => r.accountId)"
              @picked="add"
            />
          </div>
        </UFormField>
        <p
          v-if="schedule"
          class="text-sm text-muted"
        >
          {{ t('reports.schedules.owner', { name: schedule.owner.me ? t('reports.schedules.you') : schedule.owner.name }) }}
        </p>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="reports-schedule"
        :loading="saving"
        :label="t(schedule ? 'reports.schedules.keep' : 'reports.schedules.make')"
      />
    </template>
  </UModal>
</template>
