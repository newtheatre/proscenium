<!-- Recording a payment made against an approved bill (IE-22, IE-23, wireframe S4), or money given
     back on a credit note (IE-16): how much, how it was paid, the day and the bank's reference. It
     starts at what is still owed; more is refused, and the record closes when nothing is left. -->
<script setup lang="ts">
type Method = 'bank-transfer' | 'cheque' | 'theatre-card' | 'petty-cash' | 'parent-body'
const props = defineProps<{
  /** The route that records it: a bill's pay, or a credit note's give-back. */
  path: string
  help: string
  owedMinor: number
  currency: string
  methods: Method[]
  payee: { held: boolean, initial: string | null, lastDigits: string | null } | null
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ recorded: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const formEl = useFormRef('formEl')
const { today, refusal, attempt } = useDialogForm(formEl)
const form = reactive({ amountMinor: null as number | null, method: 'bank-transfer' as Method, paidOn: '', reference: '' })
const methodItems = computed(() => props.methods.map(m => ({ value: m, label: t(`invoicing.screens.bill-payment.methods.${m}`) })))
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { amountMinor: props.owedMinor, method: props.methods[0] ?? 'bank-transfer', paidOn: today(), reference: '' })
  refusal.value = null
  idempotency = crypto.randomUUID()
})

async function save() {
  const done = await attempt(() => $api(props.path, {
    method: 'POST',
    headers: { 'idempotency-key': idempotency },
    body: { amountMinor: form.amountMinor, method: form.method, paidOn: form.paidOn, reference: form.reference.trim() || null },
  }))
  if (!done) return
  open.value = false
  emit('recorded')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('invoicing.screens.bill-payment.title')"
    :description="help"
  >
    <template #body>
      <UForm
        id="invoicing-bill-payment"
        ref="formEl"
        :state="form"
        :validate="() => needs({ amountMinor: form.amountMinor, paidOn: form.paidOn })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <p
          v-if="payee?.held"
          class="text-sm text-muted"
        >
          {{ t('invoicing.screens.bill-payment.payee', { initial: payee.initial ?? '', digits: payee.lastDigits ?? '' }) }}
        </p>
        <UFormField
          name="amountMinor"
          :label="t('invoicing.screens.bill-payment.amount')"
          required
        >
          <FieldMoney
            v-model="form.amountMinor"
            :currency="currency"
            :min="1"
            :max="owedMinor"
          />
        </UFormField>
        <UFormField
          name="method"
          :label="t('invoicing.screens.bill-payment.method')"
          required
        >
          <USelect
            v-model="form.method"
            :items="methodItems"
          />
        </UFormField>
        <UFormField
          name="paidOn"
          :label="t('invoicing.screens.bill-payment.paid-on')"
          required
        >
          <FieldDate
            v-model="form.paidOn"
            :max="today()"
          />
        </UFormField>
        <UFormField
          name="reference"
          :label="t('invoicing.screens.bill-payment.reference')"
          :help="t('invoicing.screens.bill-payment.reference-help')"
        >
          <UInput
            v-model="form.reference"
            maxlength="40"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="invoicing-bill-payment"
        :loading="formEl?.loading"
        :label="t('invoicing.screens.bill-payment.save')"
      />
    </template>
  </UModal>
</template>
