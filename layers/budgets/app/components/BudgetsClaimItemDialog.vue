<!-- One purchase on a claim (BC-19, wireframe A): the receipt photographed first, then what it cost,
     when and where, what it was and the line it comes out of, the line's category unless another
     fits. The photos upload once the item is saved; an item with none asks why, inline. A claim
     against an award charges the award's line, so the line is not asked for (BC-39). While the
     theatre is registered for VAT, the item takes a tax code and the VAT on the receipt (BC-45). With no
     claim yet, saving the first item makes the claim, titled from it; a new item starts on the line last charged. -->
<script setup lang="ts">
import type { ClaimItem } from '../composables/useClaim'

interface OfferedLine { id: string, name: string, budgetId: string, budgetName: string, currency: string }
interface Category { id: string, name: string, description: string }
interface TaxCode { code: string, label: string, rateBp: number }
interface ApprovedRequest { id: string, lineName: string, description: string, amountMinor: number, currency: string }

const props = defineProps<{ claimId: string | null, item: ClaimItem | null, lines: OfferedLine[], categories: Category[], taxCodes: TaxCode[], currency: string, fixedLine?: boolean, requests?: ApprovedRequest[] }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [claimId: string] }>()

const { t } = useT()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const text = useBudgetText()
const saveItem = useClaimItemSave()
const blank = () => ({ requestId: undefined as string | undefined, spentOn: '', description: '', supplier: '', amountMinor: null as number | null, lineId: undefined as string | undefined, categoryId: undefined as string | undefined, noReceiptReason: '', taxCode: 'none', taxMinor: null as number | null })
const form = reactive(blank())
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const photos = useReceiptPhotos()
let key = ''
watch(open, (now) => {
  photos.clear()
  if (!now) return
  const i = props.item
  Object.assign(form, i
    ? { spentOn: i.spentOn, description: i.description, supplier: i.supplier ?? '', amountMinor: i.amountMinor, lineId: i.lineId ?? undefined, categoryId: i.categoryId ?? undefined, noReceiptReason: i.noReceiptReason ?? '', taxCode: i.taxCode, taxMinor: i.taxCode === 'none' ? null : i.taxMinor }
    : { ...blank(), lineId: props.fixedLine ? props.lines[0]?.id : lastLine(props.lines) })
  refusal.value = null
  key = crypto.randomUUID()
})
const requestItems = computed(() => (props.requests ?? []).map(r => ({ value: r.id, label: `${text.money(r.amountMinor, r.currency)}: ${r.lineName}`, description: r.description })))
const hasReceipt = computed(() => photos.files.value.length > 0 || !!props.item?.receipts.some(r => r.state !== 'rejected'))
const lineItems = computed(() => props.lines.map(l => ({ value: l.id, label: l.name, description: l.budgetName })))
const taxItems = computed(() => [{ value: 'none', label: t('budgets.screens.claims.no-vat') }, ...props.taxCodes.map(c => ({ value: c.code, label: c.label }))])
const categoryItems = computed(() => props.categories.map(c => ({ value: c.id, label: c.name, description: c.description || undefined })))
const check = () => needs({ spentOn: form.spentOn, description: form.description, amountMinor: form.amountMinor || undefined, lineId: form.lineId })

async function save() {
  refusal.value = null
  const body = {
    spentOn: form.spentOn,
    description: form.description.trim(),
    supplier: form.supplier.trim() || null,
    amountMinor: form.amountMinor,
    lineId: form.lineId ?? null,
    categoryId: form.categoryId ?? null,
    noReceiptReason: hasReceipt.value ? null : form.noReceiptReason.trim() || null,
    ...(props.taxCodes.length ? { taxCode: form.taxCode, taxMinor: form.taxCode === 'none' ? null : form.taxMinor } : {}),
  }
  let saved: { claimId: string, itemId: string }
  try {
    saved = await saveItem({ claimId: props.claimId, itemId: props.item?.id, requestId: form.requestId ?? null, key, remember: !props.fixedLine }, body)
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
    return
  }
  const problems = await photos.upload(`/api/budgets/claims/${saved.claimId}/items/${saved.itemId}/receipts`, (name, reason) => t('budgets.screens.claims.receipt-not-added', { name, reason }))
  for (const problem of problems) toast.add({ title: problem, color: 'error' })
  open.value = false
  emit('saved', saved.claimId)
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(item ? 'budgets.screens.claims.item-edit' : claimId ? 'budgets.screens.claims.item-add' : 'budgets.screens.claims.make')"
    :description="claimId ? undefined : t('budgets.screens.claims.make-help')"
  >
    <template #body>
      <UForm
        id="budgets-claim-item"
        ref="formEl"
        :state="form"
        :validate="check"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <BudgetsReceiptPicker
          :photos="photos"
          :kept="item?.receipts.filter(r => r.state !== 'rejected').length ?? 0"
        />
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="amountMinor"
            :label="t('budgets.screens.claims.amount')"
            required
          >
            <FieldMoney
              v-model="form.amountMinor"
              :currency="currency"
            />
          </UFormField>
          <UFormField
            name="spentOn"
            :label="t('budgets.screens.claims.spent-on')"
            required
          >
            <FieldDate v-model="form.spentOn" />
          </UFormField>
        </div>
        <UFormField
          name="supplier"
          :label="t('budgets.screens.claims.supplier')"
        >
          <UInput
            v-model="form.supplier"
            maxlength="80"
          />
        </UFormField>
        <UFormField
          name="description"
          :label="t('budgets.screens.claims.description')"
          :help="t('budgets.screens.claims.description-help')"
          required
        >
          <UInput
            v-model="form.description"
            maxlength="200"
          />
        </UFormField>
        <UFormField
          v-if="!fixedLine"
          name="lineId"
          :label="t('budgets.screens.claims.line')"
          :help="t('budgets.screens.claims.line-help')"
          required
        >
          <USelectMenu
            v-model="form.lineId"
            value-key="value"
            :items="lineItems"
          />
        </UFormField>
        <UFormField
          name="categoryId"
          :label="t('budgets.screens.claims.category')"
          :help="t('budgets.screens.claims.category-help')"
        >
          <USelectMenu
            v-model="form.categoryId"
            value-key="value"
            :items="categoryItems"
          />
        </UFormField>
        <UFormField
          v-if="!claimId && requestItems.length"
          name="requestId"
          :label="t('budgets.screens.claims.request')"
          :help="t('budgets.screens.claims.request-help')"
        >
          <USelectMenu
            v-model="form.requestId"
            value-key="value"
            :items="requestItems"
          />
        </UFormField>
        <div
          v-if="taxCodes.length"
          class="grid gap-4 sm:grid-cols-2"
        >
          <UFormField
            name="taxCode"
            :label="t('budgets.screens.claims.tax-code')"
          >
            <USelect
              v-model="form.taxCode"
              :items="taxItems"
            />
          </UFormField>
          <UFormField
            v-if="form.taxCode !== 'none'"
            name="taxMinor"
            :label="t('budgets.screens.claims.vat')"
            :help="t('budgets.screens.claims.vat-help')"
          >
            <FieldMoney
              v-model="form.taxMinor"
              :currency="currency"
            />
          </UFormField>
        </div>
        <UFormField
          v-if="!hasReceipt"
          name="noReceiptReason"
          :label="t('budgets.screens.claims.no-receipt')"
          :help="t('budgets.screens.claims.no-receipt-help')"
        >
          <UInput
            v-model="form.noReceiptReason"
            maxlength="300"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="budgets-claim-item"
        :loading="formEl?.loading || photos.busy.value"
        :label="t('budgets.screens.claims.item-save')"
      />
    </template>
  </UModal>
</template>
