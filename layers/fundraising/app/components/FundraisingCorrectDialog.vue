<!-- Move a gift (FR-19, D7): to a campaign, which takes its fund, or to a fund. Its money moves with
     it. Leaving a restricted fund must be confirmed, since it may break the restriction. -->
<script setup lang="ts">
interface Destinations { funds: { id: string, name: string, restricted: number }[], campaigns: { id: string, title: string, fund: string }[] }

const props = defineProps<{ donationId: string, fundId: string, campaignId: string | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ moved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const formEl = useFormRef('formEl')
const { data } = await useAPI<Destinations>(() => `/api/fundraising/donations/${props.donationId}/destinations`, { key: `fundraising:destinations:${props.donationId}`, immediate: false, watch: [open] })
const form = reactive({ to: 'fund' as 'fund' | 'campaign', fundId: '', campaignId: '', reason: 'entered-in-error', confirmRestricted: false })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(open, (v) => {
  if (!v) return
  Object.assign(form, { to: props.campaignId ? 'campaign' : 'fund', fundId: props.fundId, campaignId: props.campaignId ?? '', reason: 'entered-in-error', confirmRestricted: false })
  refusal.value = null
})
const leavingRestricted = computed(() => !!data.value?.funds.find(f => f.id === props.fundId)?.restricted)
const toItems = computed(() => (['fund', 'campaign'] as const).map(value => ({ value, label: t(`fundraising.correct.to.${value}`) })))
const fundItems = computed(() => (data.value?.funds ?? []).map(f => ({ value: f.id, label: f.name })))
const campaignItems = computed(() => (data.value?.campaigns ?? []).map(c => ({ value: c.id, label: c.title, description: c.fund })))
const reasonItems = computed(() => ['entered-in-error', 'donor-asked', 'campaign-ended'].map(value => ({ value, label: t(`fundraising.correct.reasons.${value}`) })))
function validate() {
  return form.to === 'fund' ? needs({ fundId: form.fundId }) : needs({ campaignId: form.campaignId })
}
async function move() {
  refusal.value = null
  const body = { campaignId: form.to === 'campaign' ? form.campaignId : null, fundId: form.to === 'fund' ? form.fundId : undefined, reason: form.reason, confirmRestricted: form.confirmRestricted || undefined }
  try {
    await $api(`/api/fundraising/donations/${props.donationId}/correct` as string, { method: 'POST', body })
    toast.add({ title: t('fundraising.correct.done'), color: 'success' })
    emit('moved')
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
    :title="t('fundraising.correct.title')"
    :description="t('fundraising.correct.help')"
  >
    <template #body>
      <UForm
        id="fundraising-correct"
        ref="formEl"
        :state="form"
        :validate="validate"
        novalidate
        class="space-y-4"
        @submit="move"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField name="to">
          <URadioGroup
            v-model="form.to"
            :items="toItems"
            orientation="horizontal"
          />
        </UFormField>
        <UFormField
          v-if="form.to === 'fund'"
          name="fundId"
          :label="t('fundraising.correct.fund')"
          required
        >
          <USelect
            v-model="form.fundId"
            :items="fundItems"
          />
        </UFormField>
        <UFormField
          v-else
          name="campaignId"
          :label="t('fundraising.correct.campaign')"
          :help="t('fundraising.correct.campaign-help')"
          required
        >
          <USelectMenu
            v-model="form.campaignId"
            :items="campaignItems"
            value-key="value"
          />
        </UFormField>
        <UFormField
          name="reason"
          :label="t('fundraising.correct.reason')"
          required
        >
          <USelect
            v-model="form.reason"
            :items="reasonItems"
          />
        </UFormField>
        <UFormField
          v-if="leavingRestricted"
          name="confirmRestricted"
          :help="t('fundraising.correct.restricted-help')"
        >
          <UCheckbox
            v-model="form.confirmRestricted"
            :label="t('fundraising.correct.restricted')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-correct"
        :loading="formEl?.loading"
        :label="t('fundraising.correct.move')"
      />
    </template>
  </UModal>
</template>
