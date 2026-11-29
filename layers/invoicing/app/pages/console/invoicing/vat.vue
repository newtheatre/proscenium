<!-- VAT (IE-41, wireframe S15): for a range of days, opening on the last closed period, VAT on sales and
     on purchases by code, what is to pay or reclaim, bad debt relief that may be claimed, and a download.
     Only while the theatre is VAT-registered; nothing is sent to HMRC. -->
<script setup lang="ts">
interface Row { code: string, label: string, netMinor: number, taxMinor: number }
interface Relief { invoiceId: string, number: string, name: string, writtenOffMinor: number, vatMinor: number, claimableOn: string }
interface Report { registered: boolean, scheme: 'standard' | 'cash', from: string, to: string, sales: Row[], purchases: Row[], otherOutputMinor: number, otherInputMinor: number, outputMinor: number, inputMinor: number, dueMinor: number, relief: Relief[] }

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { day } = useDates()
const text = useInvoiceText()

const chosen = reactive<{ from?: string, to?: string }>({})
const { data, status, error, refresh } = await useAPI<{ report: Report, canClaim: boolean }>('/api/invoicing/vat', { key: 'invoicing:vat', query: chosen, watch: [chosen] })
const report = computed(() => data.value?.report)
const form = reactive({ from: '', to: '' })
watch(report, (r) => { if (r) Object.assign(form, { from: r.from, to: r.to }) }, { immediate: true })
watch(form, ({ from, to }) => {
  if (from && to && to >= from && (from !== report.value?.from || to !== report.value?.to)) Object.assign(chosen, { from, to })
})

const money = (minor: number) => text.money(minor, 'GBP')
const facts = computed(() => report.value
  ? [
      { label: t('invoicing.screens.vat.output'), value: money(report.value.outputMinor) },
      { label: t('invoicing.screens.vat.input'), value: money(report.value.inputMinor) },
      { label: t(report.value.dueMinor < 0 ? 'invoicing.screens.vat.to-reclaim' : 'invoicing.screens.vat.to-pay'), value: money(Math.abs(report.value.dueMinor)) },
    ]
  : [])
const columns = computed(() => [
  { accessorKey: 'label', header: t('invoicing.screens.vat.code') },
  { accessorKey: 'netMinor', header: t('invoicing.screens.invoices.net'), cell: ({ row }: { row: { original: Row } }) => money(row.original.netMinor) },
  { accessorKey: 'taxMinor', header: t('invoicing.screens.invoices.vat'), cell: ({ row }: { row: { original: Row } }) => money(row.original.taxMinor) },
])
const sides = computed(() => report.value
  ? ([['sales', report.value.sales, report.value.otherOutputMinor], ['purchases', report.value.purchases, report.value.otherInputMinor]] as const)
      .map(([side, rows, other]) => ({ side, rows: other ? [...rows, { code: 'other', label: t('invoicing.screens.vat.other'), netMinor: 0, taxMinor: other }] : rows }))
  : [])

async function download() {
  const csv = await $api<string>('/api/invoicing/vat/report.csv', { query: { from: form.from, to: form.to }, responseType: 'text' })
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `VAT ${form.from} to ${form.to}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

async function claim(r: Relief) {
  try {
    await $api(`/api/invoicing/vat/relief/${r.invoiceId}`, { method: 'POST' })
    toast.add({ title: t('invoicing.screens.vat.claim-recorded', { number: r.number }), color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
</script>

<template>
  <PageFrame
    :title="t('invoicing.navigation.vat.label')"
    :description="t('invoicing.screens.vat.help')"
  >
    <template
      v-if="report?.registered"
      #primary
    >
      <UButton
        :label="t('invoicing.screens.vat.download')"
        icon="i-lucide-download"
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
        :title="t('invoicing.screens.vat.not-registered')"
        :description="t('invoicing.screens.vat.not-registered-help')"
      />
      <div
        v-else
        class="space-y-8"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="from"
            :label="t('invoicing.screens.exports.from')"
          >
            <FieldDate
              v-model="form.from"
              :max="form.to || undefined"
            />
          </UFormField>
          <UFormField
            name="to"
            :label="t('invoicing.screens.exports.to')"
          >
            <FieldDate
              v-model="form.to"
              :min="form.from || undefined"
            />
          </UFormField>
        </div>
        <p class="text-sm text-muted">
          {{ t(report.scheme === 'cash' ? 'invoicing.screens.vat.scheme-cash' : 'invoicing.screens.vat.scheme-standard') }}
        </p>
        <FactStrip
          :facts="facts"
          row
        />
        <section
          v-for="s in sides"
          :key="s.side"
          class="space-y-2"
        >
          <h2 class="text-base font-semibold">
            {{ t(`invoicing.screens.vat.${s.side}`) }}
          </h2>
          <UTable
            v-if="s.rows.length"
            :data="s.rows"
            :columns="columns"
          />
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ t('invoicing.screens.vat.none') }}
          </p>
        </section>
        <section
          v-if="report.relief.length"
          class="space-y-2"
        >
          <h2 class="text-base font-semibold">
            {{ t('invoicing.screens.vat.relief') }}
          </h2>
          <p class="text-sm text-muted">
            {{ t('invoicing.screens.vat.relief-help') }}
          </p>
          <RecordList :label="t('invoicing.screens.vat.relief')">
            <RecordListItem
              v-for="r in report.relief"
              :key="r.invoiceId"
              icon="i-lucide-receipt-text"
              :name="`${r.number} · ${r.name}`"
              :description="t('invoicing.screens.vat.relief-line', { written: money(r.writtenOffMinor), vat: money(r.vatMinor), date: day(r.claimableOn) })"
            >
              <UButton
                v-if="data?.canClaim"
                :label="t('invoicing.screens.vat.record-claim')"
                color="neutral"
                variant="outline"
                size="sm"
                @click="claim(r)"
              />
            </RecordListItem>
          </RecordList>
        </section>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
