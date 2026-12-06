<!-- An order's payments: how each was paid and by whom, its amount at the row's end; then each refund,
     where it stands, and whether somebody has to hand the money back. With none, what is still owed. -->
<script setup lang="ts">
export interface OrderPayment { intentId: string, amountMinor: number, refundedMinor: number, methods: string[], takenBy: string | null, point: string | null, at: number }
type RefundState = 'requested' | 'approved' | 'sent' | 'succeeded' | 'failed' | 'declined'
export interface OrderRefund { id: string, amountMinor: number, method: string, state: RefundState, handBack: boolean, requestedBy: string | null, approvedBy: string | null, at: number }

const props = defineProps<{ payments: OrderPayment[], refunds: OrderRefund[], currency: string, reserved: boolean, totalMinor: number }>()
const { t } = useT()
const { dateTime } = useDates()
const { money } = await useMoney()

const REFUND_TONES = { requested: 'warning', approved: 'info', sent: 'info', succeeded: 'success', failed: 'danger', declined: 'neutral' } as const
const method = (m: string) => t(`box-office.order.payment.method.${m}`)
const paymentName = (p: OrderPayment) => p.methods.map(method).join(', ') || t('box-office.order.payment.method.other_attested')
const paymentDetail = (p: OrderPayment) => [
  p.takenBy ? t(p.point ? 'box-office.order.payment.taken-at' : 'box-office.order.payment.taken', { name: p.takenBy, point: p.point ?? '' }) : t('box-office.order.payment.online'),
  dateTime(p.at),
  p.refundedMinor ? t('box-office.order.payment.refunded', { amount: money(p.refundedMinor, props.currency) }) : null,
].filter(Boolean).join(', ')
const refundDetail = (r: OrderRefund) => {
  const out = [r.requestedBy ? t('box-office.order.refund.asked', { name: r.requestedBy, when: dateTime(r.at) }) : dateTime(r.at)]
  if (r.approvedBy && r.state !== 'requested') out.push(t('box-office.order.refund.approved-by', { name: r.approvedBy }))
  if (r.state === 'requested') out.push(t('box-office.order.refund.waiting'))
  if (r.handBack && (r.state === 'requested' || r.state === 'approved'))
    out.push(t(`box-office.order.refund.hand-back-${r.method === 'cash' ? 'cash' : 'card'}${r.state === 'requested' ? '-later' : ''}`, { amount: money(r.amountMinor, props.currency) }))
  return out.join('. ')
}
</script>

<template>
  <PageSection :title="t('box-office.order.payments')">
    <p
      v-if="!payments.length && !refunds.length"
      class="text-sm text-muted"
    >
      {{ reserved ? t('box-office.order.payment.none-reserved', { amount: money(totalMinor, currency) }) : t('box-office.order.payment.none') }}
    </p>
    <RecordList
      v-else
      :label="t('box-office.order.payments')"
      flush
    >
      <RecordListItem
        v-for="p in payments"
        :key="p.intentId"
        icon="i-lucide-banknote"
        :name="paymentName(p)"
        :description="paymentDetail(p)"
      >
        <span class="tabular-nums">{{ money(p.amountMinor, currency) }}</span>
      </RecordListItem>
      <RecordListItem
        v-for="r in refunds"
        :key="r.id"
        icon="i-lucide-undo-2"
        :name="t('box-office.order.refund.title', { how: method(r.method) })"
        :description="refundDetail(r)"
      >
        <span class="flex items-center gap-2">
          <StatusBadge
            :tone="REFUND_TONES[r.state]"
            :label="t(`box-office.order.refund.state.${r.state}`)"
          />
          <span class="tabular-nums">{{ money(r.amountMinor, currency) }}</span>
        </span>
      </RecordListItem>
    </RecordList>
  </PageSection>
</template>
