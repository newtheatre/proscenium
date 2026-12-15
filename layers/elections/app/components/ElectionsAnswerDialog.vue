<!-- Answer a challenge (EL-25, rule D4): dismiss it, recount the contest, or set the result aside with a
     reason shown beside it. A recount of a result already set aside declares the contest again. -->
<script setup lang="ts">
import { LIMITS } from '../../shared/elections'
import type { ContestResult } from '../../shared/views'
import { answerInput } from '../../server/input'

type Answer = 'dismiss' | 'recount' | 'void'
const props = defineProps<{ result: ContestResult | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ answered: [] }>()

const { t } = useT()
const toast = useToast()
const { send, refusal } = useElectionsAct()
const answerForm = useFormRef('answerForm')
const setAside = computed(() => props.result?.state === 'void')
const state = reactive({ answer: 'dismiss' as Answer, reason: '' })
watch(open, (now) => {
  if (now) Object.assign(state, { answer: setAside.value ? 'recount' : 'dismiss', reason: '' })
})
const answers = computed(() => (setAside.value ? ['recount'] as const : ['dismiss', 'recount', 'void'] as const)
  .map(value => ({ value, label: t(`elections.answer.${value}`), description: t(`elections.answer.${value}-help`) })))

async function submit() {
  if (!props.result) return
  const body = { answer: state.answer, reason: state.answer === 'dismiss' ? null : state.reason }
  const done = await send<{ changed?: boolean, tieNeeded?: unknown }>(`/api/elections/results/${encodeURIComponent(props.result.resultId)}/answer`, body, { form: answerForm.value })
  if (!done) return
  const words = done.tieNeeded ? 'elections.answer.tied' : done.changed === false ? 'elections.answer.unchanged' : `elections.answer.done-${state.answer}`
  toast.add({ title: t(words), color: done.tieNeeded ? 'warning' : 'success' })
  open.value = false
  emit('answered')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(setAside ? 'elections.answer.title-recount' : 'elections.answer.title', { contest: result?.title ?? '', count: result?.challengesOpen ?? 0 })"
  >
    <template #body>
      <UForm
        id="elections-answer"
        ref="answerForm"
        :schema="answerInput"
        :state="state"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="answer"
          :label="t('elections.answer.how')"
          required
        >
          <URadioGroup
            v-model="state.answer"
            :items="answers"
          />
        </UFormField>
        <UFormField
          v-if="state.answer !== 'dismiss'"
          name="reason"
          :label="t('elections.answer.reason')"
          :help="t('elections.answer.reason-help')"
          required
        >
          <UTextarea
            v-model="state.reason"
            :maxlength="LIMITS.reason"
            :rows="3"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('elections.answer.keep')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="elections-answer"
          :loading="answerForm?.loading"
          :label="t('elections.answer.submit')"
        />
      </div>
    </template>
  </UModal>
</template>
