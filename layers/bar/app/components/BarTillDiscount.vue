<!-- A discount on one line of the bar panel's basket (BAR-17), for a seller with bar.sale.discount:
     how much comes off the line and why, up to bar.sales.max-discount-percent of it. The server
     checks the same again; the panel shows the line net, with the reason under it. -->
<script setup lang="ts">
import { discountCap } from '../../shared/discount'

export interface DiscountLine { key: string, label: string, lineMinor: number, discount?: { amountMinor: number, reasonTermId: string } }

const props = defineProps<{ lines: DiscountLine[], maxPercent: number, reasons: { id: string, label: string }[], locked: boolean }>()
const emit = defineEmits<{
  /** The line's discount, or null to take it off. */
  apply: [key: string, discount: { amountMinor: number, reasonTermId: string } | null]
}>()

const { t } = useT()
const { money } = await useMoney()
const open = ref(false)
const form = reactive<{ key: string | undefined, amountMinor: number | null, reasonTermId: string | undefined }>({ key: undefined, amountMinor: null, reasonTermId: undefined })
const line = computed(() => props.lines.find(l => l.key === form.key))
const cap = computed(() => (line.value ? discountCap(line.value.lineMinor, props.maxPercent) : 0))

function start() {
  const only = props.lines.length === 1 ? props.lines[0] : undefined
  form.key = only?.key
  form.amountMinor = only?.discount?.amountMinor ?? null
  form.reasonTermId = only?.discount?.reasonTermId
  open.value = true
}
watch(() => form.key, () => {
  form.amountMinor = line.value?.discount?.amountMinor ?? null
  form.reasonTermId = line.value?.discount?.reasonTermId
})

function validate() {
  const errors: { name: string, message: string }[] = []
  if (!form.key) errors.push({ name: 'key', message: t('bar.desk.discount.line-needed') })
  if (!form.amountMinor || form.amountMinor <= 0) errors.push({ name: 'amountMinor', message: t('bar.desk.discount.amount-needed') })
  else if (form.amountMinor > cap.value) errors.push({ name: 'amountMinor', message: t('bar.desk.discount.too-much', { amount: money(cap.value) }) })
  if (!form.reasonTermId) errors.push({ name: 'reasonTermId', message: t('bar.desk.discount.reason-needed') })
  return errors
}
function save() {
  emit('apply', form.key!, { amountMinor: form.amountMinor!, reasonTermId: form.reasonTermId! })
  open.value = false
}
function remove() {
  emit('apply', form.key!, null)
  open.value = false
}
</script>

<template>
  <UButton
    color="neutral"
    variant="ghost"
    icon="i-lucide-percent"
    :ui="{ label: 'max-sm:sr-only' }"
    :label="t('bar.desk.discount.button')"
    :disabled="locked || !lines.length"
    @click="start"
  />
  <UModal
    v-model:open="open"
    :title="t('bar.desk.discount.title')"
    :description="t('bar.desk.discount.help', { percent: maxPercent })"
  >
    <template #body>
      <UForm
        novalidate
        :state="form"
        :validate="validate"
        class="space-y-4"
        @submit="save"
      >
        <UFormField
          :label="t('bar.desk.discount.line')"
          name="key"
        >
          <USelect
            v-model="form.key"
            :items="lines.map(l => ({ value: l.key, label: `${l.label} (${money(l.lineMinor)})` }))"
            :placeholder="t('bar.desk.discount.line-placeholder')"
          />
        </UFormField>
        <UFormField
          :label="t('bar.desk.discount.amount')"
          :help="line ? t('bar.desk.discount.up-to', { amount: money(cap) }) : undefined"
          name="amountMinor"
        >
          <FieldMoney
            v-model="form.amountMinor"
            :max="cap || undefined"
          />
        </UFormField>
        <UFormField
          :label="t('bar.desk.discount.reason')"
          name="reasonTermId"
        >
          <USelect
            v-model="form.reasonTermId"
            :items="reasons.map(r => ({ value: r.id, label: r.label }))"
            :placeholder="t('bar.desk.discount.reason-placeholder')"
          />
        </UFormField>
        <div class="flex flex-wrap gap-2">
          <UButton
            type="submit"
            :label="t('bar.desk.discount.save')"
          />
          <UButton
            v-if="line?.discount"
            color="neutral"
            variant="outline"
            :label="t('bar.desk.discount.remove')"
            @click="remove"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
