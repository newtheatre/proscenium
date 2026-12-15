<!-- VAT return (FIN-07, docs/specs/box-office-payments-ledger/12-vat-report.md): for a range of days,
     opening on the last closed period, VAT on sales and on purchases by code, what is to pay or reclaim,
     and a download. Every module's VAT, read once; nothing is sent to HMRC. -->
<script setup lang="ts">
interface Row { code: string, label: string, netMinor: number, taxMinor: number }
interface Report { registered: boolean, scheme: 'standard' | 'cash', from: string, to: string, sales: Row[], purchases: Row[], otherOutputMinor: number, otherInputMinor: number, outputMinor: number, inputMinor: number, dueMinor: number }

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { money } = await useMoney()

const chosen = reactive<{ from?: string, to?: string }>({})
const { data, status, error, refresh } = await useAPI<{ report: Report, canExport: boolean }>('/api/finance/vat', { key: 'finance:vat', query: chosen, watch: [chosen] })
const report = computed(() => data.value?.report)
const form = reactive({ from: '', to: '' })
watch(report, (r) => { if (r) Object.assign(form, { from: r.from, to: r.to }) }, { immediate: true })
watch(form, ({ from, to }) => {
  if (from && to && to >= from && (from !== report.value?.from || to !== report.value?.to)) Object.assign(chosen, { from, to })
})

const facts = computed(() => report.value
  ? [
      { label: t('finance.screens.vat.output'), value: money(report.value.outputMinor) },
      { label: t('finance.screens.vat.input'), value: money(report.value.inputMinor) },
      { label: t(report.value.dueMinor < 0 ? 'finance.screens.vat.to-reclaim' : 'finance.screens.vat.to-pay'), value: money(Math.abs(report.value.dueMinor)) },
    ]
  : [])
// Figures on the right edge, so the pounds line up down the column.
const figure = { class: { th: 'text-end', td: 'text-end tabular-nums' } }
const columns = computed(() => [
  { accessorKey: 'label', header: t('finance.screens.vat.code') },
  { accessorKey: 'netMinor', header: t('finance.screens.vat.net'), cell: ({ row }: { row: { original: Row } }) => money(row.original.netMinor), meta: figure },
  { accessorKey: 'taxMinor', header: t('finance.screens.vat.vat'), cell: ({ row }: { row: { original: Row } }) => money(row.original.taxMinor), meta: figure },
])
const sides = computed(() => report.value
  ? ([['sales', report.value.sales, report.value.otherOutputMinor], ['purchases', report.value.purchases, report.value.otherInputMinor]] as const)
      .map(([side, rows, other]) => ({ side, rows: other ? [...rows, { code: 'other', label: t('finance.screens.vat.other'), netMinor: 0, taxMinor: other }] : rows }))
  : [])

async function download() {
  try {
    const csv = await $api<string>('/api/finance/vat/report.csv', { query: { from: form.from, to: form.to }, responseType: 'text' })
    saveTextFile(csv, `VAT ${form.from} to ${form.to}.csv`, 'text/csv')
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
</script>

<template>
  <PageFrame
    :title="t('finance.navigation.vat.label')"
    :description="t('finance.screens.vat.help')"
  >
    <template
      v-if="report?.registered && data?.canExport"
      #primary
    >
      <UButton
        :label="t('finance.screens.vat.download')"
        icon="i-lucide-download"
        loading-auto
        @click="download"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!report?.registered"
        icon="i-lucide-percent"
        :title="t('finance.screens.vat.not-registered')"
        :description="t('finance.screens.vat.not-registered-help')"
      />
      <div
        v-else
        class="space-y-8"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="from"
            :label="t('finance.screens.vat.from')"
          >
            <FieldDate
              v-model="form.from"
              :max="form.to || undefined"
            />
          </UFormField>
          <UFormField
            name="to"
            :label="t('finance.screens.vat.to')"
          >
            <FieldDate
              v-model="form.to"
              :min="form.from || undefined"
            />
          </UFormField>
        </div>
        <p class="text-sm text-muted">
          {{ t(report.scheme === 'cash' ? 'finance.screens.vat.scheme-cash' : 'finance.screens.vat.scheme-standard') }}
        </p>
        <FactStrip
          :facts="facts"
          row
        />
        <PageSection
          v-for="s in sides"
          :key="s.side"
          :title="t(`finance.screens.vat.${s.side}`)"
        >
          <UTable
            v-if="s.rows.length"
            :data="s.rows"
            :columns="columns"
            :caption="t(`finance.screens.vat.${s.side}`)"
            :ui="{ caption: 'sr-only' }"
          />
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ t('finance.screens.vat.none') }}
          </p>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
