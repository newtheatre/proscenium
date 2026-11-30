<!-- S5's first step (COM-20): who a notice goes to, one source that allows notices and its record,
     and why it is being sent. From a record's Messages tab (COM-21) the choice is the ways to reach
     people about that record. The words are written on the notice's own page. -->
<script setup lang="ts">
import { NOTICE_REASONS } from '../../shared/codes'
import type { NoticeChoice } from '../../shared/views'

type Reason = typeof NOTICE_REASONS[number]
interface NewNotice { name: string, sourceKey: string | null, params: Record<string, string | number>, choice: number | undefined, reason: Reason | undefined }

const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ choices?: NoticeChoice[] }>()
const emit = defineEmits<{ created: [id: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { dateTime } = useDates()

const blank = (): NewNotice => ({ name: '', sourceKey: null, params: {}, choice: props.choices?.length === 1 ? 0 : undefined, reason: undefined })
const form = ref<NewNotice>(blank())
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const reasons = computed(() => NOTICE_REASONS.map(value => ({ value, label: t(`communications.notices.reason.${value}`) })))
const choiceItems = computed(() => (props.choices ?? []).map((c, value) => ({ value, label: c.startsAt === null ? t(c.label) : t('communications.notices.choice-on', { who: t(c.label), when: dateTime(c.startsAt) }) })))
const who = computed(() => props.choices ? { choice: form.value.choice } : { sourceKey: form.value.sourceKey })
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
  const picked = props.choices && f.choice !== undefined ? props.choices[f.choice] : undefined
  try {
    const { campaignId } = await $api<{ campaignId: string }>('/api/communications/campaigns', {
      method: 'POST',
      headers: { 'idempotency-key': idempotency },
      body: { name: f.name, source: picked?.sourceKey ?? f.sourceKey, params: picked?.params ?? f.params, reason: f.reason },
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
        :validate="() => needs({ name: form.name, ...who, reason: form.reason })"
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
        <UFormField
          v-if="choices"
          name="choice"
          :label="t('communications.notices.source')"
          :help="t('communications.notices.choice-help')"
          required
        >
          <USelect
            v-model="form.choice"
            :items="choiceItems"
            :placeholder="t('communications.lists.source-choose')"
          />
        </UFormField>
        <CommunicationsSourceFields
          v-else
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
