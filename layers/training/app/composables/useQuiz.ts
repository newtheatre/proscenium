// M11 A quiz (TR-43, TR-44): the pinned form without its key, sent once and marked on the server.
// After a fail the person may try again while the limit allows; otherwise the screen says when.
import type { QuizResult, quizFor } from '../../server/quizzes'

export type QuizView = Awaited<ReturnType<typeof quizFor>>

export function useQuiz(courseId: MaybeRefOrGetter<string>, stepId: MaybeRefOrGetter<string>) {
  const act = useTrainingAct()
  const { toRefusal } = useRefusal()
  const base = computed(() => `/api/training/courses/${encodeURIComponent(toValue(courseId))}/steps/${encodeURIComponent(toValue(stepId))}/quiz`)
  const quiz = useAPI<QuizView>(() => base.value, { key: `training:quiz:${toValue(stepId)}` })
  const result = ref<QuizResult | null>(null)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const round = ref(0)

  const state = computed(() => quiz.data.value?.state ?? null)
  const passed = computed(() => !!state.value?.passed || !!result.value?.passed)
  const shut = computed(() => !passed.value && state.value?.nextTryAt != null)

  async function send(answers: Record<string, unknown>): Promise<boolean> {
    refusal.value = null
    try {
      result.value = await act<QuizResult>(base.value, { method: 'POST', body: { answers } })
      await quiz.refresh()
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
  }

  /** A fresh form for another try, while the limit allows one. */
  function again() {
    result.value = null
    refusal.value = null
    round.value += 1
  }

  return { quiz, state, result, refusal, passed, shut, round, send, again }
}
