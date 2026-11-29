<!-- One funding award for a company's contact (BC-39): its terms, and Accept or Decline while it is
     offered and the day to answer by has not passed. Declining takes an optional note. -->
<script setup lang="ts">
import type { AwardState } from '../../../composables/useBudgetText'

interface MyAward { id: string, title: string, companyName: string | null, productionTitle: string, amountMinor: number, claimedMinor: number, currency: string, paidAs: 'receipts' | 'lump-sum', conditions: string | null, claimBy: string | null, respondBy: string | null, state: AwardState }

const { t } = useT()
const { day } = useDates()
const text = useBudgetText()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ award: MyAward }>(() => `/api/budgets/funding/${id.value}`, { key: `budgets:funding:${id.value}` })
const award = computed(() => data.value?.award)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const declining = ref(false)
const note = ref('')

async function answer(choice: 'accept' | 'decline') {
  refusal.value = null
  try {
    await $api(`/api/budgets/funding/${id.value}/answer` as string, { method: 'POST', body: { answer: choice, note: note.value.trim() || null } })
    declining.value = false
    toast.add({ title: t(`budgets.screens.funding.done.${choice}`), color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const facts = computed(() => {
  const a = award.value!
  return [
    { label: t('budgets.screens.awards.company'), value: a.companyName ?? t('budgets.screens.awards.unknown-company') },
    { label: t('budgets.screens.awards.production'), value: a.productionTitle },
    { label: t('budgets.screens.awards.amount'), value: text.money(a.amountMinor, a.currency) },
    { label: t('budgets.screens.awards.paid-as'), value: t(`budgets.screens.funding.paid-as.${a.paidAs}`) },
    ...(a.claimBy ? [{ label: t('budgets.screens.awards.claim-by'), value: day(a.claimBy) }] : []),
    ...(a.state === 'offered' && a.respondBy ? [{ label: t('budgets.screens.awards.respond-by'), value: day(a.respondBy) }] : []),
    ...(['accepted', 'closed'].includes(a.state) ? [{ label: t('budgets.screens.awards.claimed'), value: text.money(a.claimedMinor, a.currency) }] : []),
  ]
})
</script>

<template>
  <PageFrame
    :title="award?.title ?? t('budgets.navigation.funding.label')"
    :trail="[{ label: t('core.account.title'), to: '/account' }, { label: t('budgets.navigation.funding.label'), to: '/account/funding' }]"
    width="reading"
  >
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
        <StatusBadge v-bind="text.awardState(award.state)" />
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
