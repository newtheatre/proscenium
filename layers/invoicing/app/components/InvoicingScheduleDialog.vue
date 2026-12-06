<!-- Scheduling an export (IE-30): the profile, when it sends, which period it covers, the office's
     address it goes to, and whether it waits for the period to close (E-12). -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'

const props = defineProps<{ profiles: { id: string, name: string }[] }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ made: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const formEl = useFormRef('formEl')
const { refusal, attempt } = useDialogForm(formEl)
const form = reactive({ profileId: '', cadence: 'monthly' as 'weekly' | 'monthly', onDay: 5, sendAt: '07:00', periodRule: 'last-month' as 'last-week' | 'last-month', sendTo: '', onlyClosed: true })
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { profileId: props.profiles[0]?.id ?? '', cadence: 'monthly', onDay: 5, sendAt: '07:00', periodRule: 'last-month', sendTo: '', onlyClosed: true })
  refusal.value = null
})
watch(() => form.cadence, (c) => {
  form.periodRule = c === 'weekly' ? 'last-week' : 'last-month'
  form.onDay = 1
})
const days = computed(() => form.cadence === 'weekly'
  ? [1, 2, 3, 4, 5, 6, 7].map(d => ({ value: d, label: t(`invoicing.screens.schedules.days.${d}`) })) // not-policy: the days of the week
  : Array.from({ length: 28 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))) // not-policy: a day every month has
const time = computed({
  get: () => parseTime(form.sendAt),
  set: (v) => { if (v) form.sendAt = v.toString().slice(0, 5) }, // not-policy: HH:MM of a time
})

async function save() {
  const done = await attempt(() => $api('/api/invoicing/exports/schedules', { method: 'POST', body: { ...form, sendTo: form.sendTo.trim() } }))
  if (!done) return
  open.value = false
  emit('made')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('invoicing.screens.schedules.new')"
    :description="t('invoicing.screens.schedules.dialog-help')"
  >
    <template #body>
      <UForm
        id="invoicing-schedule"
        ref="formEl"
        :state="form"
        :validate="() => needs({ profileId: form.profileId, sendTo: form.sendTo.trim() })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="profileId"
          :label="t('invoicing.screens.exports.profile')"
          required
        >
          <USelect
            v-model="form.profileId"
            :items="profiles.map(p => ({ value: p.id, label: p.name }))"
          />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="cadence"
            :label="t('invoicing.screens.schedules.cadence')"
          >
            <USelect
              v-model="form.cadence"
              :items="(['monthly', 'weekly'] as const).map(c => ({ value: c, label: t(`invoicing.screens.schedules.cadences.${c}`) }))"
            />
          </UFormField>
          <UFormField
            name="onDay"
            :label="t('invoicing.screens.schedules.day')"
          >
            <USelect
              v-model="form.onDay"
              :items="days"
            />
          </UFormField>
          <UFormField
            name="sendAt"
            :label="t('invoicing.screens.schedules.time')"
          >
            <UInputTime
              v-model="time"
              class="w-32"
            />
          </UFormField>
          <UFormField
            name="periodRule"
            :label="t('invoicing.screens.schedules.period')"
          >
            <USelect
              v-model="form.periodRule"
              :items="(['last-month', 'last-week'] as const).map(p => ({ value: p, label: t(`invoicing.screens.schedules.periods.${p}`) }))"
            />
          </UFormField>
        </div>
        <UFormField
          name="sendTo"
          :label="t('invoicing.screens.schedules.send-to')"
          :help="t('invoicing.screens.schedules.send-to-help')"
          required
        >
          <UInput
            v-model="form.sendTo"
            type="email"
            autocomplete="off"
          />
        </UFormField>
        <UCheckbox
          v-model="form.onlyClosed"
          :label="t('invoicing.screens.schedules.only-closed')"
          :description="t('invoicing.screens.schedules.only-closed-help')"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="invoicing-schedule"
        :loading="formEl?.loading"
        :label="t('invoicing.screens.schedules.save')"
      />
    </template>
  </UModal>
</template>
