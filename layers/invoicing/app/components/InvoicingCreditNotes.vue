<!-- The credit notes against an invoice, or the invoice a credit note is against. -->
<script setup lang="ts">
withDefaults(defineProps<{ notes: { id: string, number: string, totalMinor: number, issueOn: string }[], credits: { id: string, number: string } | null, currency: string, base?: 'invoices' | 'bills' }>(), { base: 'invoices' })

const { t } = useT()
const { day } = useDates()
const text = useInvoiceText()
</script>

<template>
  <PageSection
    v-if="credits"
    :title="t('invoicing.screens.credit.against')"
  >
    <RecordList
      :label="t('invoicing.screens.credit.against')"
      flush
    >
      <RecordListItem
        :to="`/console/invoicing/${base}/${credits.id}`"
        icon="i-lucide-receipt-text"
        :name="credits.number"
      />
    </RecordList>
  </PageSection>
  <PageSection
    v-if="notes.length"
    :title="t('invoicing.screens.credit.notes')"
  >
    <RecordList
      :label="t('invoicing.screens.credit.notes')"
      flush
    >
      <RecordListItem
        v-for="n in notes"
        :key="n.id"
        :to="`/console/invoicing/${base}/${n.id}`"
        icon="i-lucide-receipt"
        :name="n.number"
        :description="day(n.issueOn)"
      >
        <span class="text-sm tabular-nums">{{ text.money(n.totalMinor, currency) }}</span>
      </RecordListItem>
    </RecordList>
  </PageSection>
</template>
