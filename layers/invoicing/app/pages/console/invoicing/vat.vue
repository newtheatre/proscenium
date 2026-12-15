<!-- Bad debt relief (IE-41, wireframe S15): written-off VAT invoices six months on, each claimed here,
     which posts its VAT back. The VAT figures themselves are Finance's VAT return (FIN-07), linked from here. -->
<script setup lang="ts">
interface Relief { invoiceId: string, number: string, name: string, writtenOffMinor: number, vatMinor: number, claimableOn: string }
interface Report { registered: boolean, scheme: 'standard' | 'cash', relief: Relief[] }

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { day } = useDates()
const text = useInvoiceText()

const { data, status, error, refresh } = await useAPI<{ report: Report, canClaim: boolean }>('/api/invoicing/vat', { key: 'invoicing:vat' })
const report = computed(() => data.value?.report)
const { currency: theatreCurrency } = await useMoney()
const money = (minor: number) => text.money(minor, theatreCurrency.value)

async function claim(r: Relief) {
  try {
    await $api(`/api/invoicing/vat/relief/${r.invoiceId}`, { method: 'POST', body: { expectedVatMinor: r.vatMinor } })
    toast.add({ title: t('invoicing.screens.vat.claim-recorded', { number: r.number }), color: 'success' })
    await refresh()
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
}
</script>

<template>
  <PageFrame
    :title="t('invoicing.navigation.vat.label')"
    :description="t('invoicing.screens.vat.help')"
  >
    <template #primary>
      <UButton
        :label="t('invoicing.screens.vat.return')"
        icon="i-lucide-percent"
        color="neutral"
        variant="outline"
        to="/console/finance/vat"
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
      <EmptyState
        v-else-if="!report.relief.length"
        icon="i-lucide-receipt-text"
        :title="t('invoicing.screens.vat.no-relief')"
        :description="t(report.scheme === 'cash' ? 'invoicing.screens.vat.no-relief-cash' : 'invoicing.screens.vat.relief-help')"
      />
      <div
        v-else
        class="space-y-2"
      >
        <p class="text-sm text-muted">
          {{ t('invoicing.screens.vat.relief-help') }}
        </p>
        <RecordList :label="t('invoicing.navigation.vat.label')">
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
              :aria-label="t('invoicing.screens.vat.record-claim-for', { number: r.number })"
              color="neutral"
              variant="outline"
              size="sm"
              loading-auto
              @click="claim(r)"
            />
          </RecordListItem>
        </RecordList>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
