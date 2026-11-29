<!-- Start a Gift Aid claim (FR-25): it gathers the eligible gifts received up to the day chosen, oldest
     first, until HMRC's 1,000 rows. Only one claim is prepared at a time. -->
<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ started: [claimId: string] }>()
const { t } = useT()
const { toLocal } = useDates()
const formEl = useFormRef('formEl')
const { refusal, fresh, post } = useDeclarationPost(formEl)
const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
const form = reactive({ upTo: today() })
watch(open, (now) => {
  if (!now) return
  form.upTo = today()
  fresh()
})

async function start() {
  const made = await post<{ claimId: string }>('/api/fundraising/claims', { upTo: form.upTo }, t('fundraising.claim.started'))
  if (!made) return
  open.value = false
  emit('started', made.claimId)
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('fundraising.claim.new')"
    :description="t('fundraising.claim.new-help')"
  >
    <template #body>
      <UForm
        id="fundraising-claim-start"
        ref="formEl"
        :state="form"
        :validate="() => needs({ upTo: form.upTo })"
        novalidate
        class="space-y-4"
        @submit="start"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="upTo"
          :label="t('fundraising.claim.up-to-label')"
          :help="t('fundraising.claim.up-to-help')"
          required
        >
          <FieldDate
            v-model="form.upTo"
            :max="today()"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-claim-start"
        :loading="formEl?.loading"
        :label="t('fundraising.claim.start')"
      />
    </template>
  </UModal>
</template>
