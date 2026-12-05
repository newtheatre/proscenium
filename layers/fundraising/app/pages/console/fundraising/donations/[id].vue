<!-- Donation (C3, FR-17 to FR-19): one gift. Its amount, fund, Gift Aid status and how it came, who gave it
     (with their record, when they have an account) and what they asked to be called, and their note to the
     theatre, which is never shown publicly; refunding it (or recording a recorded gift handed back) and
     moving it to another fund or campaign. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { DonationLine } from '../../../../composables/useDonationText'
import type { Detail } from '../../../../components/FundraisingDetailList.vue'

interface Donation extends DonationLine { fundId: string, campaignId: string | null, campaign: string | null, accountId: string | null, email: string | null, acknowledgeAs: string | null, message: string | null, intentId: string | null, howReceived: string | null, giftAidReason: string | null, createdAt: number }

const { t } = useT()
const text = useDonationText()
const { dayLong } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ donation: Donation, can: { refund: boolean, correct: boolean } }>(() => `/api/fundraising/donations/${id.value}`, { key: `fundraising:donation:${id.value}` })
const gift = computed(() => data.value?.donation)
const refunding = ref(false)
const handingBack = ref(false)
const moving = ref(false)
const received = computed(() => gift.value?.state === 'received')

const giftAid = (g: Donation) => g.giftAid === 'none'
  ? t('fundraising.gift-aid.status.none')
  : t(`fundraising.gift-aid.status.${g.giftAid}`) + (g.giftAidReason ? `: ${t(`fundraising.gift-aid.reason.${g.giftAidReason}`)}` : '')
const summary = computed(() => gift.value
  ? [
      { label: t('fundraising.donation.amount'), value: text.money(gift.value.amountMinor, gift.value.currency) },
      { label: t('fundraising.donation.fund'), value: gift.value.fund },
      { label: t('fundraising.donation.received'), value: gift.value.receivedOn ? dayLong(gift.value.receivedOn) : t('fundraising.donation.not-received') },
      ...(gift.value.giftAid !== 'none' ? [{ label: t('fundraising.donation.gift-aid'), value: t(`fundraising.gift-aid.status.${gift.value.giftAid}`) }] : []),
      ...(gift.value.campaignId ? [{ label: t('fundraising.donation.campaign'), value: gift.value.campaign ?? '', to: `/console/fundraising/campaigns/${gift.value.campaignId}` }] : []),
    ]
  : [])
const details = computed<Detail[]>(() => {
  const g = gift.value
  if (!g) return []
  return [
    { label: t('fundraising.donation.donor'), value: g.donor ?? t('fundraising.donation.anonymous'), to: g.accountId ? `/console/people/${g.accountId}?tab=fundraising.account-giving` : undefined },
    ...(g.email ? [{ label: t('fundraising.donation.email'), value: g.email }] : []),
    { label: t('fundraising.donation.acknowledge'), value: g.acknowledgeAs ?? t('fundraising.donation.anonymous') },
    { label: t('fundraising.donation.channel'), value: t(`fundraising.channels.${g.channel}`) },
    ...(g.howReceived ? [{ label: t('fundraising.donation.how'), value: t(`fundraising.how.${g.howReceived}`) }] : []),
    ...(g.giftAid !== 'none' ? [{ label: t('fundraising.donation.gift-aid'), value: giftAid(g) }] : []),
    ...(g.refundedMinor ? [{ label: t('fundraising.donation.refunded'), value: text.money(g.refundedMinor, g.currency) }] : []),
  ]
})
const actions = computed<DropdownMenuItem[][]>(() => {
  const g = gift.value
  if (!g || !received.value) return []
  const groups: DropdownMenuItem[][] = []
  if (data.value?.can.correct) groups.push([{ label: t('fundraising.correct.title'), icon: 'i-lucide-arrow-right-left', onSelect: () => { moving.value = true } }])
  const back: DropdownMenuItem[] = []
  if (data.value?.can.refund && g.intentId) back.push({ label: t('fundraising.refund.title'), icon: 'i-lucide-undo-2', onSelect: () => { refunding.value = true } })
  if (data.value?.can.refund && g.channel === 'recorded') back.push({ label: t('fundraising.hand-back.title'), icon: 'i-lucide-hand-coins', onSelect: () => { handingBack.value = true } })
  if (back.length) groups.push(back)
  return groups
})
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="gift"
      :title="text.name(gift)"
      :status="text.state(gift)"
      :actions="actions"
      :summary="summary"
      record-type="fundraising.donation"
      :record-id="gift.id"
      :tabs="[{ id: 'details', label: t('fundraising.donation.details') }]"
      :trail="[{ label: t('fundraising.navigation.donations.label'), to: '/console/fundraising/donations' }]"
    >
      <template #tab-details>
        <div class="space-y-6">
          <PageSection :title="t('fundraising.donation.details')">
            <FundraisingDetailList :details="details" />
          </PageSection>
          <PageSection
            v-if="gift.message"
            :title="t('fundraising.donation.message')"
            :description="t('fundraising.donation.message-help')"
          >
            <p class="whitespace-pre-line">
              {{ gift.message }}
            </p>
          </PageSection>
        </div>
      </template>
    </PageRecord>
    <template v-if="gift && received">
      <FundraisingRefundDialog
        v-model:open="refunding"
        :donation-id="gift.id"
        :left-minor="gift.amountMinor - gift.refundedMinor"
        :currency="gift.currency"
        @asked="refresh()"
      />
      <FundraisingHandBackDialog
        v-model:open="handingBack"
        :donation-id="gift.id"
        :left-minor="gift.amountMinor - gift.refundedMinor"
        :currency="gift.currency"
        @recorded="refresh()"
      />
      <FundraisingCorrectDialog
        v-model:open="moving"
        :donation-id="gift.id"
        :fund-id="gift.fundId"
        :campaign-id="gift.campaignId"
        @moved="refresh()"
      />
    </template>
  </DataBoundary>
</template>
