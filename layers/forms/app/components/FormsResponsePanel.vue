<!-- One response beside the responses table (FB-402): its stage and moves, its reviewing, what other
     modules were asked to do, its revisions, its marks, its answers and its history. A host module can
     open one over its own page too (Membership's queue does), by the form and the response.
     The props are part of forms' interface to other modules. -->
<script setup lang="ts">
import type { FormsMove } from '../composables/useFormsResponse'

const props = defineProps<{
  formId: string
  /** The response shown; the panel is shut without one. */
  openId: string | undefined
  /** Who sent it, as the host names them; the address it came with otherwise. */
  from?: string
}>()
const emit = defineEmits<{ close: [], moved: [] }>()
const { t } = useT()
const { dateTime } = useDates()
const { one, opening, load, revisionItems, revision, runAgain, release } = useFormsResponse(() => props.formId, () => props.openId, () => emit('close'))
const panel = computed({ get: () => !!props.openId, set: (v: boolean) => { if (!v) emit('close') } })
// Who sent it: the name the table has for it, or the address it came with.
const openFrom = computed(() => props.from || one.value?.response.respondentEmail || '')
const runTone = { waiting: 'info', done: 'success', skipped: 'neutral', failed: 'danger' } as const
// The moves it has taken, oldest first; a note sent with one reads under who made it.
const timeline = computed(() => (one.value?.history ?? []).map(h => ({
  title: h.from === null ? t('forms.screens.responses.arrived', { stage: h.to }) : h.withdrawn ? t('forms.screens.responses.withdrawn-by-host', { stage: h.to }) : t('forms.screens.responses.went', { move: h.move, stage: h.to }),
  date: dateTime(h.at),
  description: [h.by ? t('forms.screens.responses.by', { who: h.by }) : '', h.note ? t('forms.screens.responses.history-note', { note: h.note }) : ''].filter(Boolean).join('\n') || undefined,
  icon: h.from === null ? 'i-lucide-inbox' : h.withdrawn ? 'i-lucide-undo-2' : 'i-lucide-arrow-right',
})))
const moving = ref<FormsMove | null>(null)
const target = computed(() => one.value ? { one: { id: one.value.response.id, reference: one.value.response.reference, review: one.value.review } } : null)
async function moved() {
  emit('moved')
  await load()
}
</script>

<template>
  <USlideover
    v-model:open="panel"
    :title="one ? t('forms.screens.responses.one', { reference: one.response.reference }) : t('forms.screens.responses.title')"
    :description="one ? t('forms.screens.responses.one-sent', { when: dateTime(one.response.submittedAt), n: one.response.version }) : undefined"
  >
    <template #body>
      <div
        v-if="one"
        class="space-y-4"
      >
        <UAlert
          v-if="one.restricted"
          color="neutral"
          variant="subtle"
          icon="i-lucide-lock"
          :title="t('forms.screens.responses.restricted-title')"
          :description="one.canReadSpecial ? t('forms.screens.responses.restricted-open') : t('forms.screens.responses.restricted-shut')"
          :actions="one.canReadSpecial ? [{ label: t('forms.screens.responses.reveal'), color: 'neutral', variant: 'outline', loading: opening, onClick: () => { load(true) } }] : undefined"
        />
        <p
          v-if="openFrom"
          class="text-sm"
        >
          <span class="font-medium">{{ t('forms.screens.responses.from') }}:</span> {{ openFrom }}
        </p>
        <p
          v-if="one.about"
          class="text-sm"
        >
          <span class="font-medium">{{ t(one.about.label) }}{{ one.about.name ? ':' : '' }}</span>
          <template v-if="one.about.name">
            {{ ' ' }}{{ one.about.name }}
          </template>
        </p>
        <section
          v-if="one.stage"
          class="space-y-3"
          :aria-label="t('forms.screens.responses.stage')"
        >
          <div class="flex flex-wrap items-center gap-2">
            <StatusBadge
              :tone="formsStageTone(one.stage.kind)"
              :label="one.stage.name"
            />
            <UButton
              v-for="m in one.moves"
              :key="m.key"
              :label="m.label"
              size="sm"
              color="neutral"
              variant="outline"
              @click="moving = m"
            />
          </div>
          <p
            v-if="one.stage.note"
            class="text-sm text-muted"
          >
            {{ t('forms.screens.responses.note-sent', { note: one.stage.note }) }}
          </p>
        </section>
        <section
          v-if="one.review"
          class="space-y-3 rounded-md border border-default p-3"
          :aria-label="t('forms.screens.review.title')"
        >
          <h3 class="text-sm font-medium text-muted">
            {{ t(one.review.open ? 'forms.screens.review.in-stage' : 'forms.screens.review.was-in-stage', { stage: one.review.stage }) }}
          </h3>
          <FormsReviewResult
            :result="one.review"
            :mode="one.review.mode"
            :released="one.review.released"
          />
          <p
            v-if="one.review.conflicted"
            class="text-sm text-muted"
          >
            {{ t('forms.screens.review.conflicts', { n: one.review.conflicted }) }}
          </p>
          <UButton
            v-if="one.review.canRelease"
            :label="t('forms.screens.review.release')"
            icon="i-lucide-eye"
            size="sm"
            color="neutral"
            variant="outline"
            loading-auto
            @click="release"
          />
        </section>
        <p
          v-if="one.decision?.reason"
          class="text-sm"
        >
          <span class="font-medium">{{ t('forms.screens.responses.reason-kept') }}</span>
          {{ one.decision.reason }}
        </p>
        <section
          v-if="one.actions.length"
          class="space-y-2"
        >
          <h3 class="text-sm font-medium text-muted">
            {{ t('forms.screens.actions.title') }}
          </h3>
          <ul class="space-y-2 text-sm">
            <li
              v-for="run in one.actions"
              :key="run.id"
              class="space-y-1"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{{ run.label ? t(run.label) : run.action }}</span>
                <StatusBadge
                  :tone="runTone[run.state]"
                  :label="t(`forms.screens.actions.state.${run.state}`)"
                />
                <UButton
                  v-if="run.canRunAgain"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  :label="t('forms.screens.actions.run-again')"
                  @click="runAgain(run.id)"
                />
              </div>
              <span
                v-if="run.state === 'failed' && run.detail"
                class="block text-muted"
              >{{ run.detail }}</span>
              <span
                v-else-if="run.state === 'skipped'"
                class="block text-muted"
              >{{ run.detail && run.detail !== 'slot' ? run.detail : t('forms.screens.actions.skipped-slot') }}</span>
              <ULink
                v-if="run.record"
                :to="run.record.to"
                class="block text-primary"
              >{{ run.record.title }}</ULink>
            </li>
          </ul>
        </section>
        <UFormField
          v-if="one.revisions > 1"
          :label="t('forms.screens.responses.revision')"
          :help="one.revision > 1 ? t('forms.screens.responses.revision-help') : undefined"
        >
          <USelect
            v-model="revision"
            :items="revisionItems"
            class="min-w-48"
          />
        </UFormField>
        <div
          v-if="one.marking"
          class="flex flex-wrap items-center gap-2"
        >
          <span class="font-medium">{{ t('forms.screens.marking.score', { score: one.marking.score, outOf: one.marking.outOf }) }}</span>
          <StatusBadge
            v-if="one.marking.passed !== null"
            :tone="one.marking.passed ? 'success' : 'neutral'"
            :label="t(one.marking.passed ? 'forms.screens.marking.passed' : 'forms.screens.marking.not-passed-staff')"
          />
        </div>
        <FormsAnswers
          :definition="one.definition"
          :answers="one.answers"
          :changed="one.changed"
          :calculated="one.calculated"
          :marks="one.marking ? Object.fromEntries(one.marking.perQuestion.map(m => [m.questionId, m])) : null"
        />
        <section
          v-if="one.history.length"
          class="space-y-2"
        >
          <h3 class="text-sm font-medium text-muted">
            {{ t('forms.screens.responses.history') }}
          </h3>
          <UTimeline
            :items="timeline"
            color="neutral"
            size="xs"
            :ui="{ description: 'whitespace-pre-line' }"
          />
        </section>
      </div>
      <UProgress
        v-else
        size="xs"
      />
    </template>
  </USlideover>
  <FormsMoveDialog
    v-model:move="moving"
    :form-id="formId"
    :target="target"
    @done="moved"
  />
</template>
