<!-- One funding award (BC-38): its terms, and the step its state allows. A draft is edited, offered or
     deleted; an offered one records the company's answer or is withdrawn with a note; an accepted one
     closes. Every answer carries a note of how it came. Claims against it are listed (BC-40). -->
<script setup lang="ts">
import type { AwardChoices, AwardTerms } from '../../../../components/BudgetsAwardDialog.vue'
import type { AwardState } from '../../../../composables/useBudgetText'
import type { AwardClaim } from '../../../../components/BudgetsAwardClaims.vue'

type Step = 'offer' | 'accept' | 'decline' | 'withdraw' | 'close'
interface Award extends AwardTerms { companyName: string | null, productionTitle: string, lineName: string, budgetId: string, budgetName: string, currency: string, state: AwardState, respondBy: string | null, note: string | null, claimedMinor: number }

const { t } = useT()
const text = useBudgetText()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { confirm } = useConfirm()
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
  const sure = await confirm({ verb: t('budgets.screens.awards.delete'), thing: award.value!.title, consequence: t('budgets.screens.awards.delete-consequence'), button: t('budgets.screens.awards.delete') })
  if (sure && await run(() => $api(`/api/budgets/awards/${id.value}` as string, { method: 'DELETE', body: {} }), 'budgets.screens.awards.deleted')) await navigateTo('/console/budgets/awards')
}

// Recording an answer, withdrawing and closing each take a note; only withdrawing must have one.
// A refusal stays in the dialog, beside the note.
const noting = ref<Exclude<Step, 'offer'> | null>(null)
const note = ref('')
const noteEl = useFormRef('noteEl')
const noteRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
function openNote(step: Exclude<Step, 'offer'>) {
  note.value = ''
  noteRefusal.value = null
  noting.value = step
}
async function sendNote() {
  const step = noting.value!
  noteRefusal.value = null
  try {
    await $api(`/api/budgets/awards/${id.value}/step` as string, { method: 'POST', body: { step, note: note.value.trim() || null } })
  }
  catch (e) {
    noteRefusal.value = toRefusal(e)
    noteEl.value?.setErrors(fieldErrors(noteRefusal.value))
    return
  }
  noting.value = null
  toast.add({ title: t(`budgets.screens.awards.done.${step}`), color: 'success' })
  await refresh()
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
const factsOf = useAwardFacts()
const facts = computed(() => {
  const a = award.value!
  return factsOf(a, { label: t('budgets.screens.awards.line'), value: `${a.budgetName}: ${a.lineName}`, to: `/console/budgets/${a.budgetId}` })
})
</script>

<template>
  <PageFrame
    :title="award ? `${award.companyName ?? t('budgets.screens.awards.unknown-company')}: ${award.title}` : t('budgets.navigation.awards.label')"
    :trail="[{ label: t('budgets.navigation.budgets.label'), to: '/console/budgets' }, { label: t('budgets.navigation.awards.label'), to: '/console/budgets/awards' }]"
  >
    <template
      v-if="award"
      #status
    >
      <StatusBadge v-bind="text.awardState(award.state)" />
    </template>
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
          <BudgetsAwardClaims
            :claims="data.claims"
            flush
            :currency="award.currency"
            :link-of="claim => `/console/budgets/claims/${claim.id}`"
          />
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
          ref="noteEl"
          :state="{ note }"
          :validate="() => noting === 'withdraw' ? needs({ note }) : []"
          class="space-y-4"
          novalidate
          @submit="sendNote"
        >
          <RefusalNotice :refusal="noteRefusal" />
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
          :loading="noteEl?.loading"
          :label="noting ? t(`budgets.screens.awards.steps.${noting}`) : ''"
        />
      </template>
    </UModal>
  </PageFrame>
</template>
