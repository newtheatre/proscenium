<!-- S5's confirm step (COM-15, W4): how many it goes to, why, the sender's tick that it promotes
     nothing, and now or at a time. The button names the number. -->
<script setup lang="ts">
import { NOTICE_REASONS } from '../../shared/codes'
import type { CampaignView } from '../../shared/views'

type Reason = typeof NOTICE_REASONS[number]

const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ campaign: CampaignView }>()
const emit = defineEmits<{ sent: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const formEl = useFormRef('formEl')
const count = ref<number | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const form = ref<{ reason: Reason, confirmed: boolean, when: 'now' | 'later', at: number | null }>({ reason: 'other', confirmed: false, when: 'now', at: null })
const reasons = computed(() => NOTICE_REASONS.map(value => ({ value, label: t(`communications.notices.reason.${value}`) })))
const whens = computed(() => [{ value: 'now', label: t('communications.send.now') }, { value: 'later', label: t('communications.send.later') }])
let idempotency = ''

watch(open, async (now) => {
  if (!now) return
  refusal.value = null
  idempotency = crypto.randomUUID()
  form.value = { reason: (props.campaign.reason as Reason | null) ?? 'other', confirmed: false, when: 'now', at: null }
  count.value = null
  try { count.value = (await $api<{ count: number }>(`/api/communications/campaigns/${props.campaign.id}/count`)).count }
  catch (e) { refusal.value = toRefusal(e) }
})
const label = computed(() => {
  const people = count.value ?? 0
  return form.value.when === 'now' ? t('communications.send.button-now', { count: people }) : t('communications.send.button-later', { count: people })
})
const validate = () => needs({ confirmed: form.value.confirmed, ...(form.value.when === 'later' ? { at: form.value.at } : {}) })

async function send() {
  refusal.value = null
  const f = form.value
  try {
    if (f.reason !== props.campaign.reason)
      await $api(`/api/communications/campaigns/${props.campaign.id}`, { method: 'PATCH', body: { reason: f.reason } })
    await $api(`/api/communications/campaigns/${props.campaign.id}/schedule`, { method: 'POST', headers: { 'idempotency-key': idempotency }, body: { at: f.when === 'later' ? f.at : null, confirmed: true } })
    open.value = false
    emit('sent')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('communications.send.title')"
  >
    <template #body>
      <UForm
        id="communications-send-notice"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="send"
      >
        <RefusalNotice :refusal="refusal" />
        <p class="text-sm">
          <USkeleton
            v-if="count === null"
            aria-hidden="true"
            class="h-5 w-48"
          />
          <template v-else>
            {{ t('communications.send.count', { count, source: campaign.source.label ? t(campaign.source.label) : '', about: campaign.about?.title ?? '' }) }}
          </template>
        </p>
        <UFormField
          name="reason"
          :label="t('communications.notices.reason-label')"
        >
          <USelect
            v-model="form.reason"
            :items="reasons"
          />
        </UFormField>
        <UFormField name="when">
          <URadioGroup
            v-model="form.when"
            :items="whens"
            :legend="t('communications.send.when')"
            orientation="horizontal"
          />
        </UFormField>
        <UFormField
          v-if="form.when === 'later'"
          name="at"
          :label="t('communications.send.at')"
          required
        >
          <FieldDateTime
            v-model="form.at"
            :min="Date.now()"
          />
        </UFormField>
        <UFormField name="confirmed">
          <UCheckbox
            v-model="form.confirmed"
            :label="t('communications.send.tick')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="communications-send-notice"
        :loading="formEl?.loading"
        :disabled="count === null"
        :label="label"
      />
    </template>
  </UModal>
</template>
