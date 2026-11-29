<!-- One funding award (BC-38): its terms, and the step its state allows. A draft is edited, offered or
     deleted; an offered one records the company's answer or is withdrawn with a note; an accepted one
     closes. Every answer carries a note of how it came. Claims against it are listed (BC-40). -->
<script setup lang="ts">
import type { AwardChoices, AwardTerms } from '../../../../components/BudgetsAwardDialog.vue'
import type { AwardState, ClaimState } from '../../../../composables/useBudgetText'

type Step = 'offer' | 'accept' | 'decline' | 'withdraw' | 'close'
interface Award extends AwardTerms { companyName: string | null, productionTitle: string, lineName: string, budgetId: string, budgetName: string, currency: string, state: AwardState, respondBy: string | null, note: string | null, claimedMinor: number }
interface AwardClaim { id: string, number: string | null, state: ClaimState, approvedMinor: number | null, paidMinor: number }

const { t } = useT()
const { day } = useDates()
const text = useBudgetText()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ award: Award, claims: AwardClaim[] }>(() => `/api/budgets/awards/${id.value}`, { key: `budgets:award:${id.value}` })
const { data: choices } = await useAPI<AwardChoices>('/api/budgets/awards', { key: 'budgets:awards' })
const award = computed(() => data.value?.award)
const editing = ref(false)

async function run(go: () => Promise<unknown>, done: string): Promise<boolean> {
  try {
    await go()
    toast.add({ title: t(done), color: 'success' })
    return true
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
    return false
  }
}
const move = (step: Step, note: string | null = null) => run(() => $api(`/api/budgets/awards/${id.value}/step` as string, { method: 'POST', body: { step, note } }), `budgets.screens.awards.done.${step}`).finally(() => refresh())
async function remove() {
  if (await run(() => $api(`/api/budgets/awards/${id.value}` as string, { method: 'DELETE', body: {} }), 'budgets.screens.awards.deleted')) await navigateTo('/console/budgets/awards')
}

// Recording an answer, withdrawing and closing each take a note; only withdrawing must have one.
const noting = ref<Exclude<Step, 'offer'> | null>(null)
const note = ref('')
function openNote(step: Exclude<Step, 'offer'>) {
  note.value = ''
  noting.value = step
}
async function sendNote() {
  const step = noting.value!
  noting.value = null
  await move(step, note.value.trim() || null)
}
const stepAction = (step: Exclude<Step, 'offer'>, icon: string) => ({ label: t(`budgets.screens.awards.steps.${step}`), icon, onSelect: () => openNote(step) })
const actions = computed(() => {
  switch (award.value?.state) {
    case 'draft': return [{ label: t('budgets.screens.awards.steps.offer'), icon: 'i-lucide-send', onSelect: () => move('offer') }, { label: t('budgets.screens.awards.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = true } }]
    case 'offered': return [stepAction('accept', 'i-lucide-check'), stepAction('decline', 'i-lucide-x')]
    case 'accepted': return [stepAction('close', 'i-lucide-archive')]
    default: return []
  }
})
const menu = computed(() => {
  if (award.value?.state === 'draft') return [{ label: t('budgets.screens.awards.delete'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: remove }]
  return award.value?.state === 'offered' ? [stepAction('withdraw', 'i-lucide-undo-2')] : []
})
const facts = computed(() => {
  const a = award.value!
  return [
    { label: t('budgets.screens.awards.company'), value: a.companyName ?? t('budgets.screens.awards.unknown-company') },
    { label: t('budgets.screens.awards.production'), value: a.productionTitle },
    { label: t('budgets.screens.awards.amount'), value: text.money(a.amountMinor, a.currency) },
    ...(['accepted', 'closed'].includes(a.state) ? [{ label: t('budgets.screens.awards.claimed'), value: text.money(a.claimedMinor, a.currency) }] : []),
    { label: t('budgets.screens.awards.line'), value: `${a.budgetName}: ${a.lineName}`, to: `/console/budgets/${a.budgetId}` },
    { label: t('budgets.screens.awards.paid-as'), value: t(`budgets.screens.awards.paid-as-options.${a.paidAs}`) },
    { label: t('budgets.screens.awards.claim-by'), value: a.claimBy ? day(a.claimBy) : t('budgets.screens.awards.no-claim-by') },
    ...(a.respondBy && a.state === 'offered' ? [{ label: t('budgets.screens.awards.respond-by'), value: day(a.respondBy) }] : []),
  ]
})
</script>

<template>
  <PageFrame
    :title="award ? `${award.companyName ?? t('budgets.screens.awards.unknown-company')}: ${award.title}` : t('budgets.navigation.awards.label')"
    :trail="[{ label: t('budgets.navigation.budgets.label'), to: '/console/budgets' }, { label: t('budgets.navigation.awards.label'), to: '/console/budgets/awards' }]"
  >
    <template #primary>
      <PageActions
        :actions="actions"
        :menu="menu"
      />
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
        <StatusBadge v-bind="text.awardState(award.state)" />
        <FactStrip :facts="facts" />
        <PageSection
          v-if="award.conditions"
          :title="t('budgets.screens.awards.conditions')"
        >
          <p class="whitespace-pre-line text-sm">
            {{ award.conditions }}
          </p>
        </PageSection>
        <PageSection
          v-if="data?.claims.length"
          :title="t('budgets.screens.awards.claims')"
        >
          <ul class="divide-y divide-default">
            <li
              v-for="claim in data.claims"
              :key="claim.id"
              class="flex items-center justify-between gap-4 py-2"
            >
              <ULink :to="`/console/budgets/claims/${claim.id}`">
                {{ claim.number ?? t('budgets.screens.awards.unnumbered') }}
              </ULink>
              <span class="flex items-center gap-3">
                <span class="tabular-nums">{{ text.money(claim.approvedMinor ?? 0, award.currency) }}</span>
                <StatusBadge v-bind="text.claimState(claim.state)" />
              </span>
            </li>
          </ul>
        </PageSection>
        <PageSection
          v-if="award.note"
          :title="t('budgets.screens.awards.note')"
        >
          <p class="whitespace-pre-line text-sm">
            {{ award.note }}
          </p>
        </PageSection>
      </div>
    </DataBoundary>
    <BudgetsAwardDialog
      v-if="choices && award"
      v-model:open="editing"
      :choices="choices"
      :award="award"
      @saved="refresh()"
    />
    <UModal
      :open="!!noting"
      :title="noting ? t(`budgets.screens.awards.steps.${noting}`) : ''"
      :description="noting ? t(`budgets.screens.awards.step-help.${noting}`) : ''"
      @update:open="v => { if (!v) noting = null }"
    >
      <template #body>
        <UForm
          id="budgets-award-note"
          :state="{ note }"
          :validate="() => noting === 'withdraw' ? needs({ note }) : []"
          class="space-y-4"
          novalidate
          @submit="sendNote"
        >
          <UFormField
            name="note"
            :label="t('budgets.screens.awards.note')"
            :required="noting === 'withdraw'"
          >
            <UTextarea
              v-model="note"
              maxlength="500"
              :rows="3"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="budgets-award-note"
          :label="noting ? t(`budgets.screens.awards.steps.${noting}`) : ''"
        />
      </template>
    </UModal>
  </PageFrame>
</template>
