<!-- Making a credit note (IE-15): tick the lines to credit, each for its whole amount or part of it.
     VAT comes off at the rate the line was charged at, worked as the server works it. The total is
     sent back, so a change meanwhile is refused rather than credited. A supplier's credit note
     against a bill also takes the supplier's own number and date, and waits for approval. A deduction
     line (ruling R6) is credited whole, alongside the lines it was taken from. -->
<script setup lang="ts">
import { lineTax } from '../../shared/invoices'

interface CreditLine { id: string, description: string, netMinor: number, taxMinor: number, taxRateBp: number }
const props = defineProps<{ invoiceId: string, lines: CreditLine[], creditableMinor: number, currency: string, supplier?: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ credited: [made: { creditNoteId: string, number: string }] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const text = useInvoiceText()
const form = reactive({ lines: [] as { id: string, on: boolean, netMinor: number | null }[], number: '', issueOn: '' })
const { toLocal } = useDates()
const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  form.lines = props.lines.map(l => ({ id: l.id, on: props.lines.length === 1, netMinor: l.netMinor }))
  form.number = ''
  form.issueOn = today()
  refusal.value = null
  idempotency = crypto.randomUUID()
})

const taxOf = (line: CreditLine, net: number) => net === line.netMinor ? line.taxMinor : lineTax(net, line.taxRateBp)
const chosen = computed(() => form.lines.flatMap((f, i) => f.on && f.netMinor ? [{ line: props.lines[i]!, netMinor: f.netMinor }] : []))
const total = computed(() => chosen.value.reduce((n, c) => n + c.netMinor + taxOf(c.line, c.netMinor), 0))
const money = (minor: number) => text.money(minor, props.currency)

function validate() {
  const errors = form.lines.flatMap((f, i) => f.on && props.lines[i]!.netMinor > 0 && (!f.netMinor || f.netMinor > props.lines[i]!.netMinor) ? [{ name: `lines.${i}.netMinor`, message: t('invoicing.screens.credit.line-over', { amount: money(props.lines[i]!.netMinor) }) }] : [])
  if (!chosen.value.length) errors.push({ name: 'lines', message: t('invoicing.screens.credit.none') })
  else if (total.value < 1) errors.push({ name: 'lines', message: t('invoicing.screens.credit.deduction-alone') })
  else if (total.value > props.creditableMinor) errors.push({ name: 'lines', message: t('invoicing.screens.credit.over', { amount: money(props.creditableMinor) }) })
  return props.supplier ? [...errors, ...needs({ number: form.number, issueOn: form.issueOn })] : errors
}

async function save() {
  refusal.value = null
  try {
    const lines = chosen.value.map(c => ({ lineId: c.line.id, netMinor: c.netMinor }))
    const done = await $api<{ creditNoteId: string, number: string }>(`/api/invoicing/${props.supplier ? 'bills' : 'invoices'}/${props.invoiceId}/credit`, {
      method: 'POST',
      headers: { 'idempotency-key': idempotency },
      body: props.supplier
        ? { lines, number: form.number.trim(), issueOn: form.issueOn, expectedTotalMinor: total.value }
        : { lines, expectedTotalMinor: total.value },
    })
    open.value = false
    emit('credited', done)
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
    :title="t(supplier ? 'invoicing.screens.supplier-credit.title' : 'invoicing.screens.credit.title')"
    :description="t('invoicing.screens.credit.help', { amount: money(creditableMinor) })"
  >
    <template #body>
      <UForm
        id="invoicing-credit"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <template v-if="supplier">
          <UFormField
            name="number"
            :label="t('invoicing.screens.supplier-credit.number')"
            required
          >
            <UInput
              v-model="form.number"
              maxlength="40"
            />
          </UFormField>
          <UFormField
            name="issueOn"
            :label="t('invoicing.screens.supplier-credit.issue-on')"
            required
          >
            <FieldDate
              v-model="form.issueOn"
              :max="today()"
            />
          </UFormField>
        </template>
        <UFormField name="lines">
          <div class="space-y-3">
            <div
              v-for="(line, i) in lines"
              :key="line.id"
              class="grid gap-2 sm:grid-cols-[1fr_10rem] sm:items-start"
            >
              <UCheckbox
                v-model="form.lines[i]!.on"
                :label="line.description"
                :description="money(line.netMinor)"
              />
              <UFormField
                v-if="form.lines[i]?.on && line.netMinor > 0"
                :name="`lines.${i}.netMinor`"
                :label="t('invoicing.screens.credit.amount')"
              >
                <FieldMoney
                  v-model="form.lines[i]!.netMinor"
                  :currency="currency"
                  :max="line.netMinor"
                />
              </UFormField>
            </div>
          </div>
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="invoicing-credit"
        :loading="formEl?.loading"
        :label="t('invoicing.screens.credit.button', { amount: money(total) })"
      />
    </template>
  </UModal>
</template>
