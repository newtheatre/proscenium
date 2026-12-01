<!-- Donation (C3, FR-17 to FR-19): one gift. Its amount, fund and how it came, who gave it and what
     they asked to be called, and their note to the theatre, which is never shown publicly; refunding
     it (or recording a recorded gift handed back) and moving it to another fund or campaign. -->
<script setup lang="ts">
import type { DonationLine } from '../../../../composables/useDonationText'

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
</script>

<template>
  <PageFrame
    :title="gift ? text.name(gift) : t('fundraising.navigation.donations.label')"
    width="reading"
  >
    <template
      v-if="gift && received"
      #primary
    >
      <UButton
        v-if="data?.can.correct"
        icon="i-lucide-arrow-right-left"
        color="neutral"
        variant="outline"
        :label="t('fundraising.correct.title')"
        @click="moving = true"
      />
      <UButton
        v-if="data?.can.refund && gift.intentId"
        icon="i-lucide-undo-2"
        color="neutral"
        variant="outline"
        :label="t('fundraising.refund.title')"
        @click="refunding = true"
      />
      <UButton
        v-if="data?.can.refund && gift.channel === 'recorded'"
        icon="i-lucide-undo-2"
        color="neutral"
        variant="outline"
        :label="t('fundraising.hand-back.title')"
        @click="handingBack = true"
      />
    </template>
    <template
      v-if="gift"
      #status
    >
      <StatusBadge
        :tone="text.state(gift).tone"
        :label="text.state(gift).label"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="gift"
        class="space-y-6"
      >
        <FactStrip
          :facts="[
            { label: t('fundraising.donation.amount'), value: text.money(gift.amountMinor, gift.currency) },
            { label: t('fundraising.donation.fund'), value: gift.fund, strong: false },
            { label: t('fundraising.donation.received'), value: gift.receivedOn ? dayLong(gift.receivedOn) : t('fundraising.donation.not-received'), strong: false },
          ]"
        />
        <PageSection :title="t('fundraising.donation.details')">
          <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-[12rem_1fr]">
            <dt class="text-muted">
              {{ t('fundraising.donation.channel') }}
            </dt>
            <dd>{{ t(`fundraising.channels.${gift.channel}`) }}</dd>
            <template v-if="gift.giftAid !== 'none'">
              <dt class="text-muted">
                {{ t('fundraising.donation.gift-aid') }}
              </dt>
              <dd>{{ t(`fundraising.gift-aid.status.${gift.giftAid}`) }}<span v-if="gift.giftAidReason">: {{ t(`fundraising.gift-aid.reason.${gift.giftAidReason}`) }}</span></dd>
            </template>
            <template v-if="gift.howReceived">
              <dt class="text-muted">
                {{ t('fundraising.donation.how') }}
              </dt>
              <dd>{{ t(`fundraising.how.${gift.howReceived}`) }}</dd>
            </template>
            <template v-if="gift.campaignId">
              <dt class="text-muted">
                {{ t('fundraising.donation.campaign') }}
              </dt>
              <dd>
                <ULink :to="`/console/fundraising/campaigns/${gift.campaignId}`">
                  {{ gift.campaign }}
                </ULink>
              </dd>
            </template>
            <dt class="text-muted">
              {{ t('fundraising.donation.donor') }}
            </dt>
            <dd>{{ gift.donor ?? t('fundraising.donation.anonymous') }}</dd>
            <template v-if="gift.email">
              <dt class="text-muted">
                {{ t('fundraising.donation.email') }}
              </dt>
              <dd>{{ gift.email }}</dd>
            </template>
            <dt class="text-muted">
              {{ t('fundraising.donation.acknowledge') }}
            </dt>
            <dd>{{ gift.acknowledgeAs ?? t('fundraising.donation.anonymous') }}</dd>
            <template v-if="gift.refundedMinor">
              <dt class="text-muted">
                {{ t('fundraising.donation.refunded') }}
              </dt>
              <dd>{{ text.money(gift.refundedMinor, gift.currency) }}</dd>
            </template>
          </dl>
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
    </DataBoundary>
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
  </PageFrame>
</template>
