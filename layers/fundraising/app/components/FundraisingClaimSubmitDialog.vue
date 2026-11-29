<!-- Record that a claim was submitted (FR-27): the reference Charities Online gave and the day. Its
     gifts become claimed and the Gift Aid is owed to each fund. -->
<script setup lang="ts">
const props = defineProps<{ claimId: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ done: [] }>()
const { t } = useT()
const { toLocal } = useDates()
const formEl = useFormRef('formEl')
const { refusal, fresh, post } = useDeclarationPost(formEl)
const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
const form = reactive({ hmrcReference: '', submittedOn: today() })
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { hmrcReference: '', submittedOn: today() })
  fresh()
})

async function submit() {
  if (!await post(`/api/fundraising/claims/${props.claimId}/submit`, { hmrcReference: form.hmrcReference.trim(), submittedOn: form.submittedOn }, t('fundraising.claim.submitted'))) return
  open.value = false
  emit('done')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('fundraising.claim.record-submission')"
    :description="t('fundraising.claim.record-submission-help')"
  >
    <template #body>
      <UForm
        id="fundraising-claim-submit"
        ref="formEl"
        :state="form"
        :validate="() => needs({ hmrcReference: form.hmrcReference.trim(), submittedOn: form.submittedOn })"
        novalidate
        class="space-y-4"
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="hmrcReference"
          :label="t('fundraising.claim.hmrc-reference')"
          :help="t('fundraising.claim.hmrc-reference-help')"
          required
        >
          <UInput
            v-model="form.hmrcReference"
            maxlength="40"
          />
        </UFormField>
        <UFormField
          name="submittedOn"
          :label="t('fundraising.claim.submitted-on')"
          required
        >
          <FieldDate
            v-model="form.submittedOn"
            :max="today()"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-claim-submit"
        :loading="formEl?.loading"
        :label="t('fundraising.claim.record-submission')"
      />
    </template>
  </UModal>
</template>
