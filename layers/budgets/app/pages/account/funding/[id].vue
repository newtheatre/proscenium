<!-- One funding award for a company's contact (BC-39): its terms, and Accept or Decline while it is
     offered and the day to answer by has not passed. Declining takes an optional note. Accepted and
     paid against receipts, the contact makes claims against it; each contact opens their own. -->
<script setup lang="ts">
import type { AwardState } from '../../../composables/useBudgetText'
import type { AwardClaim } from '../../../components/BudgetsAwardClaims.vue'

interface MyAward { id: string, title: string, companyName: string | null, productionTitle: string, amountMinor: number, claimedMinor: number, currency: string, paidAs: 'receipts' | 'lump-sum', conditions: string | null, claimBy: string | null, respondBy: string | null, state: AwardState }

const id = computed(() => String(useRoute().params.id))
const { data, status, error, refresh } = await useAPI<{ award: MyAward, claims: (AwardClaim & { mine: boolean })[] }>(() => `/api/budgets/funding/${id.value}`, { key: `budgets:funding:${id.value}` })
const { t } = useT()
const text = useBudgetText()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const award = computed(() => data.value?.award)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const declining = ref(false)
const note = ref('')

async function answer(choice: 'accept' | 'decline') {
  refusal.value = null
  try {
    await $api(`/api/budgets/funding/${id.value}/answer` as string, { method: 'POST', body: { answer: choice, note: note.value.trim() || null } })
    declining.value = false
    offer(t(`budgets.screens.funding.done.${choice}`))
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
async function claim() {
  refusal.value = null
  try {
    const { claimId } = await $api<{ claimId: string }>(`/api/budgets/funding/${id.value}/claims` as string, { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: { title: award.value!.title } })
    await navigateTo(`/account/funding/claims/${claimId}?add=item`)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const claimable = computed(() => award.value?.state === 'accepted' && award.value.paidAs === 'receipts' && award.value.claimedMinor < award.value.amountMinor)
const linkOf = (c: AwardClaim) => data.value?.claims.find(x => x.id === c.id)?.mine ? `/account/funding/claims/${c.id}` : null
const factsOf = useAwardFacts()
const facts = computed(() => factsOf(award.value!))
</script>

<template>
  <PageFrame
    :title="award?.title ?? t('budgets.navigation.funding.label')"
    :trail="[{ label: t('core.account.title'), to: '/account' }, { label: t('budgets.navigation.funding.label'), to: '/account/funding' }]"
    width="reading"
  >
    <template
      v-if="award"
      #status
    >
      <StatusBadge v-bind="text.awardState(award.state)" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="award"
        class="space-y-6"
      >
        <FactStrip :facts="facts" />
        <PageSection
          v-if="award.conditions"
          :title="t('budgets.screens.funding.conditions')"
        >
          <p class="whitespace-pre-line text-sm">
            {{ award.conditions }}
          </p>
        </PageSection>
        <RefusalNotice :refusal="refusal" />
        <PageSection
          v-if="award.state === 'accepted' && award.paidAs === 'receipts'"
          :title="t('budgets.screens.funding.claims')"
          :description="t('budgets.screens.funding.claims-help')"
        >
          <div class="space-y-3">
            <BudgetsAwardClaims
              v-if="data?.claims.length"
              :claims="data.claims"
              :currency="award.currency"
              :link-of="linkOf"
            />
            <UButton
              v-if="claimable"
              :label="t('budgets.screens.funding.claim')"
              icon="i-lucide-plus"
              loading-auto
              @click="claim"
            />
          </div>
        </PageSection>
        <PageSection
          v-if="award.state === 'offered'"
          :title="t('budgets.screens.funding.your-answer')"
          :description="t(`budgets.screens.funding.answer-help.${award.paidAs}`)"
        >
          <div
            v-if="!declining"
            class="flex flex-wrap gap-2"
          >
            <UButton
              :label="t('budgets.screens.funding.accept')"
              icon="i-lucide-check"
              loading-auto
              @click="answer('accept')"
            />
            <UButton
              :label="t('budgets.screens.funding.decline')"
              color="neutral"
              variant="outline"
              @click="declining = true"
            />
          </div>
          <UForm
            v-else
            :state="{ note }"
            class="space-y-3"
            novalidate
            @submit="answer('decline')"
          >
            <UFormField
              name="note"
              :label="t('budgets.screens.funding.decline-note')"
              :help="t('budgets.screens.funding.decline-note-help')"
            >
              <UTextarea
                v-model="note"
                maxlength="500"
                :rows="3"
              />
            </UFormField>
            <div class="flex flex-wrap gap-2">
              <UButton
                type="submit"
                :label="t('budgets.screens.funding.decline')"
                loading-auto
              />
              <UButton
                :label="t('budgets.screens.funding.keep')"
                color="neutral"
                variant="ghost"
                @click="declining = false"
              />
            </div>
          </UForm>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
