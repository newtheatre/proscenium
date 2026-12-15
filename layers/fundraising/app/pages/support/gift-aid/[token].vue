<!-- Add Gift Aid (P5, FR-22): the emailed link opens one gift; once a declaration is made the link is
     used up, and opening it again says so. -->
<script setup lang="ts">
interface LinkedGift { amountMinor: number, currency: string, fund: string, receivedOn: string, offer: GiftAidOffer }

definePageMeta({ key: 'fundraising-add-gift-aid' })
const { t } = useT()
const { money } = useMoneyText()
const { dayLong } = useDates()
const route = useRoute()
const path = computed(() => `/api/fundraising/gift-aid/${encodeURIComponent(String(route.params.token))}`)
const { data, status, error, refresh } = await useAPI<LinkedGift>(() => path.value, { key: `fundraising:gift-aid-link:${String(route.params.token)}` })
useHead({ meta: [{ name: 'referrer', content: 'no-referrer' }, { name: 'robots', content: 'noindex' }] })
useSeoMeta({ title: () => t('fundraising.gift-aid.link-title') })
const added = ref(false)
</script>

<template>
  <PageFrame
    :title="t('fundraising.gift-aid.link-title')"
    width="reading"
  >
    <p v-if="added">
      {{ t('fundraising.gift-aid.added-body') }}
    </p>
    <DataBoundary
      v-else
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: gift }">
        <div class="space-y-6">
          <p>{{ t('fundraising.gift-aid.link-body', { amount: money(gift.amountMinor, gift.currency), fund: gift.fund, date: dayLong(gift.receivedOn) }) }}</p>
          <FundraisingGiftAidForm
            :offer="gift.offer"
            :path="path"
            :amount-minor="gift.amountMinor"
            :currency="gift.currency"
            @added="added = true"
          />
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
