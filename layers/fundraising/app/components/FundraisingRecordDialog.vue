<!-- Record a gift (C4, FR-16): a cheque, a bank transfer or a gift made elsewhere. Who gave it, how much,
     to which fund or campaign, how and when it came, where the money went and its reference, and any
     Gift Aid form signed with it. It is received at once and thanked like any other gift. -->
<script setup lang="ts">
interface Options { funds: { id: string, name: string }[], campaigns: { id: string, title: string, fund: string }[], accounts: { id: string, label: string }[], currency: string, canSearch: boolean, giftAid: GiftAidOffer | null }

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ recorded: [donationId: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { toLocal } = useDates()
const toast = useToast()
const formEl = useFormRef('formEl')
const { data } = await useAPI<Options>('/api/fundraising/donations/record-options', { key: 'fundraising:record-options', immediate: false, watch: [open] })
const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
const blank = () => ({
  by: 'typed' as 'account' | 'typed', accountId: undefined as string | undefined, name: '', organisation: '', email: '', acknowledgeAs: '',
  amountMinor: null as number | null, to: 'fund' as 'fund' | 'campaign', fundId: '', campaignId: '',
  howReceived: 'cheque', receivedOn: today(), providerAccountId: undefined as string | undefined, reference: '',
})
const form = reactive(blank())
const { declaration, validate: validateDeclarant, body: declarantBody } = useGiftAidDeclaration()
const madeOn = ref(today())
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  Object.assign(form, blank())
  Object.assign(declaration, { adding: false, title: '', firstName: '', lastName: '', house: '', postcode: '', overseas: false })
  madeOn.value = today()
  refusal.value = null
  idempotency = crypto.randomUUID()
})
watch(data, (d) => {
  if (!d) return
  form.by = d.canSearch ? 'account' : 'typed'
  form.fundId ||= d.funds[0]?.id ?? ''
  if (d.accounts.length === 1) form.providerAccountId = d.accounts[0]!.id
}, { immediate: true })

const howItems = computed(() => ['cheque', 'bank-transfer', 'elsewhere'].map(value => ({ value, label: t(`fundraising.how.${value}`) })))
const accountItems = computed(() => (data.value?.accounts ?? []).map(a => ({ value: a.id, label: a.label })))
const byAccount = computed(() => form.by === 'account' && !!data.value?.canSearch)

function validate() {
  const donor = byAccount.value ? needs({ accountId: form.accountId }) : (form.name.trim() || form.organisation.trim() ? [] : [{ name: 'name', message: t('fundraising.record.donor-needed') }])
  const where = form.to === 'fund' ? needs({ fundId: form.fundId }) : needs({ campaignId: form.campaignId })
  return [...donor, ...where, ...needs({ amountMinor: form.amountMinor, receivedOn: form.receivedOn, providerAccountId: form.providerAccountId, reference: form.reference.trim() }), ...validateDeclarant()]
}

function body() {
  const donor = byAccount.value
    ? { accountId: form.accountId }
    : { name: form.name.trim() || undefined, organisation: form.organisation.trim() || undefined, email: form.email.trim() || undefined }
  const where = form.to === 'campaign' ? { campaignId: form.campaignId } : { fundId: form.fundId }
  return { ...donor, ...where, acknowledgeAs: form.acknowledgeAs.trim() || undefined, amountMinor: form.amountMinor, howReceived: form.howReceived, receivedOn: form.receivedOn, providerAccountId: form.providerAccountId, reference: form.reference.trim(), declaration: paperForm() }
}

function paperForm() {
  const signed = declarantBody(data.value?.giftAid ?? null)
  if (!signed) return undefined
  const { scope: _scope, ...fields } = signed
  return { ...fields, madeOn: madeOn.value }
}

async function save() {
  refusal.value = null
  try {
    const made = await $api<{ donationId: string }>('/api/fundraising/donations', { method: 'POST', headers: { 'idempotency-key': idempotency }, body: body() })
    toast.add({ title: t('fundraising.record.done'), color: 'success' })
    open.value = false
    emit('recorded', made.donationId)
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
    :title="t('fundraising.record.title')"
    :description="t('fundraising.record.help')"
  >
    <template #body>
      <EmptyState
        v-if="data && !data.accounts.length"
        icon="i-lucide-landmark"
        :title="t('fundraising.record.no-accounts')"
        :description="t('fundraising.record.no-accounts-help')"
      />
      <UForm
        v-else
        id="fundraising-record"
        ref="formEl"
        :state="form"
        :validate="validate"
        novalidate
        class="space-y-6"
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <FundraisingRecordDonor
          v-model:by="form.by"
          v-model:account-id="form.accountId"
          v-model:name="form.name"
          v-model:organisation="form.organisation"
          v-model:email="form.email"
          :can-search="!!data?.canSearch"
        />
        <FieldGroup :title="t('fundraising.record.gift')">
          <UFormField
            name="amountMinor"
            :label="t('fundraising.donation.amount')"
            required
          >
            <FieldMoney
              v-model="form.amountMinor"
              :currency="data?.currency ?? 'GBP'"
              :min="1"
            />
          </UFormField>
          <FundraisingDestinationFields
            v-model:to="form.to"
            v-model:fund-id="form.fundId"
            v-model:campaign-id="form.campaignId"
            :funds="data?.funds ?? []"
            :campaigns="data?.campaigns ?? []"
          />
          <UFormField
            name="acknowledgeAs"
            :label="t('fundraising.donation.acknowledge')"
            :help="t('fundraising.record.acknowledge-help')"
          >
            <UInput
              v-model="form.acknowledgeAs"
              maxlength="60"
            />
          </UFormField>
        </FieldGroup>
        <FieldGroup :title="t('fundraising.record.arrived')">
          <UFormField
            name="howReceived"
            :label="t('fundraising.donation.how')"
            required
          >
            <USelect
              v-model="form.howReceived"
              :items="howItems"
            />
          </UFormField>
          <UFormField
            name="receivedOn"
            :label="t('fundraising.record.received-on')"
            required
          >
            <FieldDate
              v-model="form.receivedOn"
              :max="today()"
            />
          </UFormField>
          <UFormField
            name="providerAccountId"
            :label="t('fundraising.record.account')"
            required
          >
            <USelect
              v-model="form.providerAccountId"
              :items="accountItems"
            />
          </UFormField>
          <UFormField
            name="reference"
            :label="t('fundraising.record.reference')"
            :help="t('fundraising.record.reference-help')"
            required
          >
            <UInput
              v-model="form.reference"
              maxlength="80"
            />
          </UFormField>
        </FieldGroup>
        <FundraisingRecordGiftAid
          v-if="data?.giftAid"
          v-model:declaration="declaration"
          v-model:made-on="madeOn"
          :offer="data.giftAid"
          :latest="today()"
        />
      </UForm>
    </template>
    <template
      v-if="!data || data.accounts.length"
      #footer
    >
      <UButton
        type="submit"
        form="fundraising-record"
        :loading="formEl?.loading"
        :label="t('fundraising.record.save')"
      />
    </template>
  </UModal>
</template>
