<!-- Withdrawing a sponsorship (part 3): asks why, as a grant's withdrawal does, and keeps the answer on
     the record. Its invoice must be credited first. -->
<script setup lang="ts">
import type { Sponsorship } from '../composables/useSponsorshipText'

const props = defineProps<{ sponsorship: Sponsorship }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()
const { t, $api, toRefusal, fieldErrors, toast, formEl } = useFundraisingForm()
const form = reactive({ reason: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(open, (v) => {
  if (!v) return
  form.reason = ''
  refusal.value = null
})

const validate = () => needs({ reason: form.reason })

async function save() {
  refusal.value = null
  try {
    await $api(`/api/fundraising/sponsorships/${props.sponsorship.id}` as string, { method: 'PATCH', body: { step: 'withdraw', reason: form.reason.trim() } })
    toast.add({ title: t('fundraising.sponsorship.moved.withdraw'), color: 'success' })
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
  <UModal
    v-model:open="open"
    :title="t('fundraising.sponsorship.withdraw-title', { sponsor: sponsorship.sponsorName })"
    :description="t('fundraising.sponsorship.withdraw-consequence')"
  >
    <template #body>
      <UForm
        id="fundraising-sponsorship-withdraw"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="reason"
          :label="t('fundraising.sponsorship.withdraw-reason')"
          :help="t('fundraising.sponsorship.withdraw-reason-help')"
          required
        >
          <UTextarea
            v-model="form.reason"
            :rows="2"
            maxlength="500"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-sponsorship-withdraw"
        :loading="formEl?.loading"
        color="error"
        :label="t('fundraising.sponsorship.withdraw-button')"
      />
    </template>
  </UModal>
</template>
