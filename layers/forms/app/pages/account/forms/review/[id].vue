<!-- One review, for the reviewer it was asked of (FB-405, FB-406): what was sent, and their own
     marks or vote with a comment. Nobody else's review is here until the chair releases the round.
     Somebody with a conflict of interest says so here, and from then cannot open the response. -->
<script setup lang="ts">
import type { Criterion, Definition, Vote } from '../../../../../shared/engine'
import { VOTES } from '../../../../../shared/engine'
import type { ShownAnswer } from '../../../../components/FormsAnswers.vue'
import type { ReviewResult } from '../../../../components/FormsReviewResult.vue'

interface Asked {
  id: string
  form: { title: string }
  response: { reference: string, submittedAt: number }
  about: { label: string, name: string | null } | null
  from: string | null
  next: string | null
  stage: string
  mode: 'scores' | 'vote'
  criteria: Criterion[]
  definition: Definition
  answers: ShownAnswer[]
  calculated?: Record<string, string | number | null> | null
  mine: { status: 'assigned' | 'submitted', vote: Vote | null, scores: Record<string, number>, comment: string }
  open: boolean
  released: boolean
  result: ReviewResult | null
}
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { dateTime } = useDates()
const { confirm } = useConfirm()
const toast = useToast()
const route = useRoute()
const address = computed(() => `/api/forms/reviews/${encodeURIComponent(String(route.params.id))}`)
const { data, status, error, refresh } = await useAPI<Asked>(() => address.value, { key: `forms:review:${route.params.id}` })
// Read only inside the boundary, which draws nothing of the review until it has loaded.
const asked = computed(() => data.value!)
const canChange = computed(() => asked.value.open && !asked.value.released)

// One flat state for the form: the vote, the comment, and a mark for each criterion under its id.
// It starts from their own review once that has loaded, on the first try or on Try again.
const state = reactive<{ vote: Vote | undefined, comment: string, marks: Record<string, number | undefined> }>({ vote: undefined, comment: '', marks: {} })
const started = ref(false)
watch(data, (got) => {
  if (!got || started.value) return
  Object.assign(state, { vote: got.mine.vote ?? undefined, comment: got.mine.comment, marks: { ...got.mine.scores } })
  started.value = true
}, { immediate: true })
function validate() {
  if (asked.value.mode === 'vote') return state.vote ? [] : [{ name: 'vote', message: t('forms.screens.review.choose-vote') }]
  return asked.value.criteria.filter(c => typeof state.marks[c.id] !== 'number').map(c => ({ name: `marks.${c.id}`, message: t('forms.screens.review.give-mark', { max: c.max }) }))
}
const failure = ref<ReturnType<typeof toRefusal> | null>(null)
const votes = computed(() => VOTES.map(value => ({ value, label: t(`forms.screens.review.vote.${value}`) })))

async function save() {
  failure.value = null
  try {
    await $api(address.value, { method: 'PUT', body: asked.value.mode === 'vote' ? { vote: state.vote, comment: state.comment } : { scores: state.marks, comment: state.comment } })
    await Promise.all([refresh(), refreshNuxtData('forms:mine')])
    const next = asked.value.next
    toast.add({
      title: t('forms.screens.review.saved'),
      color: 'success',
      actions: next ? [{ label: t('forms.screens.review.next'), color: 'neutral' as const, variant: 'outline' as const, onClick: () => { navigateTo(`/account/forms/review/${next}`) } }] : undefined,
    })
  }
  catch (e) {
    failure.value = toRefusal(e)
  }
}

async function conflict() {
  if (!(await confirm({ verb: t('forms.screens.review.declare'), thing: t('forms.screens.review.declare-thing'), consequence: t('forms.screens.review.declare-consequence') }))) return
  try {
    await $api(`${address.value}/conflict` as string, { method: 'POST' })
    toast.add({ title: t('forms.screens.review.declared'), color: 'success' })
    await refreshNuxtData('forms:mine')
    await navigateTo('/account/forms')
  }
  catch (e) {
    failure.value = toRefusal(e)
  }
}
</script>

<template>
  <PageFrame
    :title="data?.form.title ?? t('forms.screens.review.title')"
    :description="data ? t('forms.screens.review.for', { reference: data.response.reference, when: dateTime(data.response.submittedAt) }) : undefined"
    :trail="[{ label: t('forms.navigation.mine.label'), to: '/account/forms' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-6">
        <PageSection :title="t('forms.screens.review.what-was-sent')">
          <p
            v-if="asked.about?.name"
            class="text-sm"
          >
            <span class="font-medium">{{ t(asked.about.label) }}:</span> {{ asked.about.name }}
          </p>
          <p
            v-if="asked.from"
            class="text-sm text-muted"
          >
            {{ t('forms.screens.review.from', { who: asked.from }) }}
          </p>
          <FormsAnswers
            :definition="asked.definition"
            :answers="asked.answers"
            :calculated="asked.calculated"
          />
        </PageSection>

        <PageSection :title="t(asked.mode === 'vote' ? 'forms.screens.review.your-vote' : 'forms.screens.review.your-marks')">
          <UAlert
            v-if="!canChange"
            color="neutral"
            variant="subtle"
            icon="i-lucide-lock"
            :title="t(asked.open ? 'forms.screens.review.locked-released' : 'forms.screens.review.locked-moved')"
          />
          <RefusalNotice :refusal="failure" />
          <UForm
            :state="state"
            :validate="validate"
            class="space-y-4"
            novalidate
            @submit="save"
          >
            <UFormField
              v-if="asked.mode === 'vote'"
              name="vote"
              :label="t('forms.screens.review.vote-on')"
              required
            >
              <URadioGroup
                v-model="state.vote"
                :items="votes"
                :disabled="!canChange"
              />
            </UFormField>
            <template v-else>
              <UFormField
                v-for="c in asked.criteria"
                :key="c.id"
                :name="`marks.${c.id}`"
                :label="c.label"
                :help="t('forms.screens.review.mark-help', { max: c.max })"
                required
              >
                <FieldNumber
                  v-model="state.marks[c.id]"
                  :min="0"
                  :max="c.max"
                  :disabled="!canChange"
                />
              </UFormField>
            </template>
            <UFormField
              name="comment"
              :label="t('forms.screens.review.comment')"
              :help="t('forms.screens.review.comment-help')"
              :hint="t('forms.screens.details.optional')"
            >
              <UTextarea
                v-model="state.comment"
                :rows="4"
                :disabled="!canChange"
                autoresize
              />
            </UFormField>
            <div
              v-if="canChange"
              class="flex flex-wrap gap-2"
            >
              <UButton
                type="submit"
                :label="t(asked.mine.status === 'submitted' ? 'forms.screens.review.change' : 'forms.screens.review.send')"
                loading-auto
              />
              <UButton
                :label="t('forms.screens.review.declare')"
                color="neutral"
                variant="ghost"
                @click="conflict"
              />
            </div>
            <UButton
              v-if="asked.mine.status === 'submitted' && asked.next"
              :label="t('forms.screens.review.next')"
              trailing-icon="i-lucide-arrow-right"
              color="neutral"
              variant="subtle"
              :to="`/account/forms/review/${asked.next}`"
            />
          </UForm>
        </PageSection>

        <PageSection
          v-if="asked.result"
          :title="t('forms.screens.review.panel')"
        >
          <FormsReviewResult
            :result="asked.result"
            :mode="asked.mode"
            :released="asked.released"
          />
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
