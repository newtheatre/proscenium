<!-- The public invoice (S12, rule I-18): the page the link in an invoice's email opens, with no sign-in.
     It shows the invoice as issued, what is still owed and the theatre's bank details, with the PDF to
     download beside the title. Nothing else about the customer is shown, since anyone holding the link sees this page.
     While the treasurer has card payment on, what is owed may be paid by card here (IE-12). -->
<script setup lang="ts">
interface PublicInvoice {
  theatre: string
  number: string
  vat: boolean
  sellerTaxNumber: string | null
  billToName: string
  reference: string
  issueOn: string
  dueOn: string
  currency: string
  netMinor: number
  taxMinor: number
  totalMinor: number
  owedMinor: number
  lines: { description: string, quantityMilli: number, unitMinor: number, netMinor: number, taxMinor: number, taxRateBp: number }[]
  bankDetails: string | null
  notes: string
  pdfReady: boolean
  payOnline: boolean
}

definePageMeta({ key: 'invoicing-public-invoice' })
const { t } = useT()
const { day } = useDates()
const text = useInvoiceText()
const route = useRoute()
const token = computed(() => String(route.params.token))
useSeoMeta({ title: () => t('invoicing.screens.public.title'), robots: 'noindex' })
const { data, status, error, refresh } = await useAPI<PublicInvoice>(() => `/api/invoicing/pay/${token.value}`, { key: `invoicing:public:${token.value}` })
// A link that names no invoice says so; a dropped connection offers to try again instead.
const unknown = computed(() => [404, 410].includes(toRefusal(error.value).status ?? 0)) // not-policy: the statuses a retry cannot change
const pay = useInvoiceCard(token, computed(() => data.value?.owedMinor ?? 0), refresh)
const { card, starting, refusal, returnUrl } = pay
const { currency: theatreCurrency } = await useMoney()
const money = (minor: number) => text.money(minor, data.value?.currency ?? theatreCurrency.value)
const MILLI = 1000 // not-policy: quantities are held in thousandths
const PERCENT = 100 // not-policy: basis points to a percentage
const facts = computed(() => data.value
  ? [
      { label: t('invoicing.screens.invoices.issued-on'), value: day(data.value.issueOn) },
      { label: t('invoicing.screens.invoices.due-on'), value: day(data.value.dueOn) },
      { label: t('invoicing.screens.invoices.total'), value: money(data.value.totalMinor) },
      { label: t('invoicing.screens.invoices.owed-label'), value: money(data.value.owedMinor) },
    ]
  : [])
const lineDescription = (l: PublicInvoice['lines'][number]) => [
  t('invoicing.screens.invoices.line-sum', { quantity: l.quantityMilli / MILLI, price: money(l.unitMinor) }),
  data.value?.vat ? t('invoicing.screens.public.line-vat', { rate: l.taxRateBp / PERCENT, amount: money(l.taxMinor) }) : null,
].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame
    :title="data ? t('invoicing.screens.public.heading', { number: data.number, theatre: data.theatre }) : t('invoicing.screens.public.title')"
    width="reading"
  >
    <template #primary>
      <UButton
        v-if="data?.pdfReady"
        :to="`/api/invoicing/pay/${token}/pdf`"
        external
        target="_blank"
        icon="i-lucide-file-down"
        color="neutral"
        variant="outline"
        :label="t('invoicing.screens.public.pdf')"
      />
    </template>
    <EmptyState
      v-if="unknown"
      icon="i-lucide-file-x"
      :title="t('invoicing.screens.public.not-found')"
      :description="t('invoicing.screens.public.not-found-help')"
    />
    <DataBoundary
      v-else
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data"
        class="space-y-6"
      >
        <UAlert
          v-if="!data.owedMinor"
          color="success"
          variant="subtle"
          icon="i-lucide-check"
          :title="t('invoicing.screens.public.nothing-owed')"
        />
        <FactStrip
          :facts="facts"
          framed
        />
        <PageSection
          v-if="data.owedMinor && data.payOnline"
          :title="t('invoicing.screens.public.pay-card-heading')"
        >
          <RefusalNotice :refusal="refusal" />
          <PaymentsCardForm
            v-if="card"
            :next="card"
            :label="t('invoicing.screens.public.pay-card', { amount: money(data.owedMinor) })"
            :return-url="returnUrl"
            cancellable
            @submitted="pay.submitted()"
            @cancelled="pay.cancel()"
          />
          <UButton
            v-else
            icon="i-lucide-credit-card"
            :loading="starting"
            :label="t('invoicing.screens.public.pay-card', { amount: money(data.owedMinor) })"
            @click="pay.start()"
          />
        </PageSection>
        <PageSection
          v-if="data.owedMinor && data.bankDetails"
          :title="t('invoicing.screens.public.how-to-pay')"
        >
          <p class="whitespace-pre-line text-sm">
            {{ data.bankDetails }}
          </p>
          <p class="mt-2 text-sm text-muted">
            {{ t('invoicing.screens.public.quote', { number: data.number }) }}
          </p>
        </PageSection>
        <PageSection :title="t('invoicing.screens.draft.lines')">
          <RecordList
            :label="t('invoicing.screens.draft.lines')"
          >
            <RecordListItem
              v-for="(l, i) in data.lines"
              :key="i"
              icon="i-lucide-list"
              :name="l.description"
              :description="lineDescription(l)"
            >
              <span class="text-sm tabular-nums">{{ money(l.netMinor) }}</span>
            </RecordListItem>
          </RecordList>
        </PageSection>
        <p
          v-if="data.notes"
          class="whitespace-pre-line text-sm"
        >
          {{ data.notes }}
        </p>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
