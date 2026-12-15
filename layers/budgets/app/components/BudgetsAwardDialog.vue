<!-- A funding award's terms (BC-38): the company, its production, the spending line it is paid from,
     the amount, how it is paid, its conditions and the last day to claim. Saved as a draft. -->
<script setup lang="ts">
export interface AwardChoices {
  companies: { id: string, title: string }[]
  productions: { id: string, title: string }[]
  lines: { id: string, name: string, budgetName: string, currency: string }[]
}
export interface AwardTerms {
  id: string
  companyId: string
  productionId: string
  lineId: string
  title: string
  amountMinor: number
  paidAs: 'receipts' | 'lump-sum'
  conditions: string | null
  claimBy: string | null
}

const props = defineProps<{ choices: AwardChoices, award?: AwardTerms | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [id: string] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const blank = () => ({ companyId: undefined as string | undefined, productionId: undefined as string | undefined, lineId: undefined as string | undefined, title: '', amountMinor: null as number | null, paidAs: 'receipts' as AwardTerms['paidAs'], conditions: '', claimBy: '' })
const form = reactive(blank())
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  const a = props.award
  Object.assign(form, a ? { companyId: a.companyId, productionId: a.productionId, lineId: a.lineId, title: a.title, amountMinor: a.amountMinor, paidAs: a.paidAs, conditions: a.conditions ?? '', claimBy: a.claimBy ?? '' } : blank())
  refusal.value = null
  idempotency = crypto.randomUUID()
})
const companies = computed(() => props.choices.companies.map(c => ({ value: c.id, label: c.title })))
const productions = computed(() => props.choices.productions.map(p => ({ value: p.id, label: p.title })))
const lines = computed(() => props.choices.lines.map(l => ({ value: l.id, label: l.name, description: l.budgetName })))
const paidAs = computed(() => (['receipts', 'lump-sum'] as const).map(value => ({ value, label: t(`budgets.screens.awards.paid-as-options.${value}`) })))
const currency = computed(() => props.choices.lines.find(l => l.id === form.lineId)?.currency ?? props.choices.lines[0]?.currency ?? 'GBP')
const check = () => needs({ companyId: form.companyId, productionId: form.productionId, lineId: form.lineId, title: form.title, amountMinor: form.amountMinor || undefined })

async function save() {
  refusal.value = null
  const body = { ...form, title: form.title.trim(), conditions: form.conditions.trim() || null, claimBy: form.claimBy || null }
  try {
    const id = props.award
      ? (await $api(`/api/budgets/awards/${props.award.id}` as string, { method: 'PUT', body }), props.award.id)
      : (await $api<{ awardId: string }>('/api/budgets/awards' as string, { method: 'POST', headers: { 'idempotency-key': idempotency }, body })).awardId
    open.value = false
    emit('saved', id)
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
    :title="t(award ? 'budgets.screens.awards.edit' : 'budgets.screens.awards.new')"
    :description="t('budgets.screens.awards.help')"
  >
    <template #body>
      <UForm
        id="budgets-award"
        ref="formEl"
        :state="form"
        :validate="check"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="companyId"
          :label="t('budgets.screens.awards.company')"
          :help="companies.length ? undefined : t('budgets.screens.awards.no-companies')"
          required
        >
          <USelectMenu
            v-model="form.companyId"
            value-key="value"
            :items="companies"
          />
        </UFormField>
        <UFormField
          name="productionId"
          :label="t('budgets.screens.awards.production')"
          required
        >
          <USelectMenu
            v-model="form.productionId"
            value-key="value"
            :items="productions"
          />
        </UFormField>
        <UFormField
          name="title"
          :label="t('budgets.screens.awards.title')"
          :help="t('budgets.screens.awards.title-help')"
          required
        >
          <UInput
            v-model="form.title"
            maxlength="80"
          />
        </UFormField>
        <UFormField
          name="lineId"
          :label="t('budgets.screens.awards.line')"
          :help="t('budgets.screens.awards.line-help')"
          required
        >
          <USelectMenu
            v-model="form.lineId"
            value-key="value"
            :items="lines"
          />
        </UFormField>
        <UFormField
          name="amountMinor"
          :label="t('budgets.screens.awards.amount')"
          required
        >
          <FieldMoney
            v-model="form.amountMinor"
            :currency="currency"
          />
        </UFormField>
        <UFormField
          name="paidAs"
          :label="t('budgets.screens.awards.paid-as')"
        >
          <USelect
            v-model="form.paidAs"
            :items="paidAs"
          />
        </UFormField>
        <UFormField
          name="conditions"
          :label="t('budgets.screens.awards.conditions')"
          :help="t('budgets.screens.awards.conditions-help')"
        >
          <UTextarea
            v-model="form.conditions"
            maxlength="2000"
            :rows="3"
          />
        </UFormField>
        <UFormField
          name="claimBy"
          :label="t('budgets.screens.awards.claim-by')"
          :help="t('budgets.screens.awards.claim-by-help')"
        >
          <FieldDate v-model="form.claimBy" />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="budgets-award"
        :loading="formEl?.loading"
        :label="t(award ? 'budgets.screens.awards.save' : 'budgets.screens.awards.create')"
      />
    </template>
  </UModal>
</template>
