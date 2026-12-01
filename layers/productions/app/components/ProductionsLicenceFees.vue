<!-- A licence's fees (S4, PD-24): kind, amount, when due and when settled. Lines are made on grant and
     typed by hand; settling and withdrawing are on each row's menu. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { FeeRow, LicenceRow } from '../../shared/rights'

const props = defineProps<{ productionId: string, licence: LicenceRow, canManage: boolean, today: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { day } = useDates()
const { money } = useMoneyText()
const change = useLicenceChange(() => emit('changed'))
const live = computed(() => props.licence.fees.filter(f => !f.withdrawn))
const columns = computed(() => [
  { id: 'kind', header: t('productions.fees.kind') },
  { id: 'amount', header: t('productions.fees.amount') },
  { id: 'due', header: t('productions.fees.due') },
  { id: 'settled', header: t('productions.fees.settled') },
])
const label = (f: FeeRow) => t(`productions.fees.kinds.${f.kind}`)
const amount = (f: FeeRow) => f.estimated ? t('productions.fees.estimated', { amount: money(f.amountMinor, props.licence.currency) }) : money(f.amountMinor, props.licence.currency)
const dialog = ref(false)

const { confirm } = useConfirm()
const patch = (f: FeeRow, body: object, message: string, undo?: object) => change(`/api/productions/${encodeURIComponent(props.productionId)}/licences/${props.licence.id}/fees/${f.id}`, { method: 'PATCH', body, undo }, message)
async function withdraw(f: FeeRow) {
  if (!await confirm({ verb: t('productions.fees.withdraw'), thing: t('productions.fees.the-fee', { kind: label(f), amount: amount(f) }), consequence: t('productions.fees.withdraw-consequence'), button: t('productions.fees.withdraw-button') })) return
  await patch(f, { withdrawn: true }, t('productions.fees.withdrawn', { kind: label(f) }))
}
const actions = (f: FeeRow): DropdownMenuItem[] => props.canManage
  ? [
      f.settledOn
        ? { label: t('productions.fees.unsettle'), onSelect: () => patch(f, { settledOn: null }, t('productions.fees.unsettled', { kind: label(f) }), { settledOn: f.settledOn }) }
        : { label: t('productions.fees.settle'), icon: 'i-lucide-check', onSelect: () => patch(f, { settledOn: props.today }, t('productions.fees.settled-toast', { kind: label(f) }), { settledOn: null }) },
      { label: t('productions.fees.withdraw'), icon: 'i-lucide-ban', color: 'error' as const, onSelect: () => withdraw(f) },
    ]
  : []
</script>

<template>
  <div class="space-y-2">
    <div class="flex items-center justify-between gap-2">
      <p class="text-sm font-medium text-highlighted">
        {{ t('productions.fees.title') }}
      </p>
      <UButton
        v-if="canManage"
        size="sm"
        variant="ghost"
        icon="i-lucide-plus"
        :label="t('productions.fees.new')"
        @click="dialog = true"
      />
    </div>
    <p
      v-if="!live.length"
      class="text-sm text-muted"
    >
      {{ t('productions.fees.none') }}
    </p>
    <TableOrList
      v-else
      :rows="live"
      :columns="columns"
      :label="t('productions.fees.title')"
      :row-key="f => f.id"
      :row-actions="canManage ? actions : undefined"
      :row-label="label"
      flush
    >
      <template #item="{ row: f, actions: menu }">
        <RecordListItem
          :name="label(f)"
          :description="[amount(f), t('productions.fees.due-on', { date: day(f.dueOn) }), f.settledOn ? t('productions.fees.settled-on', { date: day(f.settledOn) }) : null].filter(Boolean).join(' · ')"
        >
          <RowActions
            v-if="canManage"
            :items="menu"
            :label="t('core.list.actions-for', { row: label(f) })"
          />
        </RecordListItem>
      </template>
      <template #kind-cell="{ row }">
        {{ label(row.original) }}
      </template>
      <template #amount-cell="{ row }">
        {{ amount(row.original) }}
      </template>
      <template #due-cell="{ row }">
        {{ day(row.original.dueOn) }}
      </template>
      <template #settled-cell="{ row }">
        {{ row.original.settledOn ? day(row.original.settledOn) : '' }}
      </template>
    </TableOrList>
    <ProductionsFeeDialog
      v-model:open="dialog"
      :production-id="productionId"
      :licence="licence"
      @saved="emit('changed')"
    />
  </div>
</template>
