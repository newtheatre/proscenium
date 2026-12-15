<!-- Your giving (A1, FR-23): the donor's gifts newest first, each with its Gift Aid status while Gift Aid
     is on; the declaration in force with Cancel, or Add Gift Aid to my gifts while a gift lacks one (FR-23a);
     past declarations; and withdrawing a shown amount (K3). -->
<script setup lang="ts">
import { declarationInForce } from '../../../../shared/giving'

interface Gift { id: string, reference: string | null, amountMinor: number, refundedMinor: number, currency: string, fund: string, campaign: string | null, receivedOn: string, state: string, giftAid: string, acknowledgeAs: string | null, showAmount: number }
interface Declaration { id: string, kind: 'single' | 'enduring', madeOn: string, coversFrom: string, house: string, postcode: string | null, endsOn: string | null, endReason: string | null }

const { t } = useT()
const { money } = useMoneyText()
const { dayLong } = useDates()
const toast = useToast()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
useSeoMeta({ title: () => t('fundraising.navigation.mine.label') })
const { data, status, error, refresh } = await useAPI<{ gifts: Gift[], declarations: Declaration[], giftAid: boolean, today: string, declare: { offer: GiftAidOffer, gifts: number } | null }>('/api/fundraising/mine', { key: 'fundraising:mine' })
// In force: enduring, and not yet past the day a cancellation takes effect.
const current = computed(() => data.value ? declarationInForce(data.value.declarations, data.value.today) : undefined)
const past = computed(() => (data.value?.declarations ?? []).filter(d => d !== current.value))
const cancelling = ref(false)
const giftLine = (g: Gift) => [dayLong(g.receivedOn), g.reference].filter(Boolean).join(' · ')
const hiding = ref<string | null>(null)

async function hideAmount(g: Gift) {
  hiding.value = g.id
  try {
    await $api(`/api/fundraising/mine/gifts/${g.id}/hide-amount` as string, { method: 'POST', body: {} })
    toast.add({ title: t('fundraising.mine.amount-hidden'), color: 'success' })
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
  await refresh()
  hiding.value = null
}
</script>

<template>
  <PageFrame
    :title="t('fundraising.navigation.mine.label')"
    :description="t('fundraising.mine.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <template
      v-if="data?.gifts.length"
      #primary
    >
      <UButton
        to="/support/give"
        icon="i-lucide-hand-heart"
        :label="t('fundraising.mine.give')"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: giving }">
        <div class="space-y-6">
          <PageSection
            v-if="giving.giftAid"
            :title="t('fundraising.mine.gift-aid')"
          >
            <div
              v-if="current"
              class="space-y-3"
            >
              <p>{{ current.endsOn ? t('fundraising.mine.declaration-ending', { from: dayLong(current.coversFrom), date: dayLong(current.endsOn) }) : t('fundraising.mine.declaration-on', { from: dayLong(current.coversFrom) }) }}</p>
              <UButton
                v-if="!current.endsOn"
                color="neutral"
                variant="outline"
                :label="t('fundraising.mine.cancel')"
                @click="cancelling = true"
              />
            </div>
            <FundraisingGiftAidForm
              v-else-if="giving.declare"
              :offer="giving.declare.offer"
              path="/api/fundraising/mine/declarations"
              :help="t('fundraising.mine.declare-help', { charity: giving.declare.offer.charity, rate: giving.declare.offer.ratePercent, count: giving.declare.gifts })"
              enduring-only
              @added="refresh()"
            />
            <p
              v-else
              class="text-muted"
            >
              {{ t('fundraising.mine.no-declaration') }}
            </p>
            <ul
              v-if="past.length"
              class="mt-4 space-y-1 text-sm text-muted"
            >
              <li
                v-for="d in past"
                :key="d.id"
              >
                {{ t(`fundraising.declaration.kinds.${d.kind}`) }} · {{ t('fundraising.mine.made', { date: dayLong(d.madeOn) }) }}<span v-if="d.endsOn"> · {{ t('fundraising.declaration.ended-on', { date: dayLong(d.endsOn) }) }}</span>
              </li>
            </ul>
          </PageSection>
          <PageSection :title="t('fundraising.mine.gifts')">
            <EmptyState
              v-if="!giving.gifts.length"
              icon="i-lucide-hand-heart"
              :title="t('fundraising.mine.no-gifts')"
              :description="t('fundraising.mine.no-gifts-help')"
              :action="{ label: t('fundraising.mine.give'), to: '/support' }"
            />
            <RecordList
              v-else
              :label="t('fundraising.mine.gifts')"
              flush
            >
              <RecordListItem
                v-for="g in giving.gifts"
                :key="g.id"
                icon="i-lucide-hand-heart"
                :name="g.campaign ?? g.fund"
                :description="giftLine(g)"
              >
                <StatusBadge
                  v-if="g.state === 'refunded'"
                  tone="neutral"
                  :label="t('fundraising.states.refunded')"
                />
                <StatusBadge
                  v-else-if="giving.giftAid && g.giftAid !== 'none'"
                  :tone="g.giftAid === 'ineligible' ? 'neutral' : 'success'"
                  :label="t(`fundraising.mine.gift-aid-status.${g.giftAid}`)"
                />
                <span class="ms-auto font-medium tabular-nums">{{ money(g.amountMinor, g.currency) }}</span>
                <template
                  v-if="g.showAmount"
                  #below
                >
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="link"
                    :loading="hiding === g.id"
                    :label="t('fundraising.mine.hide-amount')"
                    @click="hideAmount(g)"
                  />
                </template>
              </RecordListItem>
            </RecordList>
          </PageSection>
        </div>
      </template>
    </DataBoundary>
    <FundraisingDeclarationEndDialog
      v-if="current && !current.endsOn"
      v-model:open="cancelling"
      :declaration-id="current.id"
      :single="false"
      mine
      @ended="refresh()"
    />
  </PageFrame>
</template>
