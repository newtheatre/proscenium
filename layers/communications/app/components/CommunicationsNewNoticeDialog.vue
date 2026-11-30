<!-- S5's first step (COM-20): who a notice goes to, one source that allows notices and its record,
     and why it is being sent. The words are written on the notice's own page. -->
<script setup lang="ts">
import { NOTICE_REASONS } from '../../shared/codes'

type Reason = typeof NOTICE_REASONS[number]
interface NewNotice { name: string, sourceKey: string | null, params: Record<string, string | number>, reason: Reason | undefined }

const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ preset?: { sourceKey: string, params: Record<string, string | number> } }>()
const emit = defineEmits<{ created: [id: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()

const blank = (): NewNotice => ({ name: '', sourceKey: props.preset?.sourceKey ?? null, params: { ...props.preset?.params }, reason: undefined })
const form = ref<NewNotice>(blank())
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const reasons = computed(() => NOTICE_REASONS.map(value => ({ value, label: t(`communications.notices.reason.${value}`) })))
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  form.value = blank()
  refusal.value = null
  idempotency = crypto.randomUUID()
})

async function create() {
  refusal.value = null
  const f = form.value
  try {
    const { campaignId } = await $api<{ campaignId: string }>('/api/communications/campaigns', {
      method: 'POST',
      headers: { 'idempotency-key': idempotency },
      body: { name: f.name, source: f.sourceKey, params: f.params, reason: f.reason },
    })
    open.value = false
    emit('created', campaignId)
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
    :title="t('communications.notices.new')"
    :description="t('communications.notices.new-help')"
  >
    <template #body>
      <UForm
        id="communications-new-notice"
        ref="formEl"
        :state="form"
        :validate="() => needs({ name: form.name, sourceKey: form.sourceKey, reason: form.reason })"
        class="space-y-4"
        novalidate
        @submit="create"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="name"
          :label="t('communications.notices.name')"
          :help="t('communications.notices.name-help')"
          required
        >
          <UInput
            v-model="form.name"
            maxlength="120"
          />
        </UFormField>
        <CommunicationsSourceFields
          v-model:source-key="form.sourceKey"
          v-model:params="form.params"
          notices
        />
        <UFormField
          name="reason"
          :label="t('communications.notices.reason-label')"
          :help="t('communications.notices.reason-help')"
          required
        >
          <USelect
            v-model="form.reason"
            :items="reasons"
            :placeholder="t('communications.notices.reason-choose')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="communications-new-notice"
        :loading="formEl?.loading"
        :label="t('communications.notices.create')"
      />
    </template>
  </UModal>
</template>
