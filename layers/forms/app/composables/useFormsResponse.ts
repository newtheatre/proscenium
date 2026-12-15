// One response opened beside the responses table (FB-402): loaded when the address names it, a
// restricted answer opened on request, an earlier revision shown, its actions run again and its reviews released.
import type { Definition } from '../../shared/engine'
import type { Figure } from '../../shared/figures'
import type { ReviewResult } from '../components/FormsReviewResult.vue'
import type { ShownAnswer } from '../components/FormsAnswers.vue'

export interface FormsStage { key: string, name: string, kind: string }
export interface FormsMove { key: string, label: string, to: string, toKind: string, decision: boolean, needsReason: boolean }
export type FormsResponseReview = ReviewResult & { stage: string, mode: 'scores' | 'vote', open: boolean, released: boolean, conflicted: number, quorum: number | null, quorate: boolean, canRelease: boolean }
export interface FormsResponseRun { id: string, action: string, label: string | null, state: 'waiting' | 'done' | 'skipped' | 'failed', detail: string | null, at: number, canRunAgain: boolean, record: { type: string, id: string, title: string, to?: string } | null }
export interface FormsResponse {
  response: { id: string, reference: string, version: number, submittedAt: number, respondentEmail: string | null }
  definition: Definition
  answers: ShownAnswer[]
  restricted: boolean
  /** Whether this person may open the restricted answers. */
  canReadSpecial: boolean
  calculated?: Record<string, Figure> | null
  marking: { score: number, outOf: number, passed: boolean | null, perQuestion: { questionId: string, correct: boolean, points: number, outOf: number }[] } | null
  revision: number
  revisions: number
  changed: string[]
  stage: (FormsStage & { note: string | null }) | null
  moves: FormsMove[]
  history: { at: number, from: string | null, to: string, toKind: string, move: string, withdrawn: boolean, revision: number, by: string | null, note: string | null }[]
  review: FormsResponseReview | null
  decision: { at: number, reason: string | null } | null
  about: { slot: string, label: string, name: string | null } | null
  actions: FormsResponseRun[]
}

/** `close` is called when the response cannot be opened, so the address stops naming it. */
export function useFormsResponse(formId: () => string, openId: () => string | undefined, close: () => void) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { confirm } = useConfirm()
  const toast = useToast()
  const one = ref<FormsResponse | null>(null)
  const opening = ref(false)
  const revealed = ref(false)
  const base = () => `/api/forms/forms/${formId()}/responses`
  const refused = (e: unknown) => {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }

  async function load(reveal = revealed.value, revision?: number) {
    const id = openId()
    if (!id) return
    opening.value = true
    try {
      const ask = new URLSearchParams({ ...(reveal ? { reveal: '1' } : {}), ...(revision ? { revision: String(revision) } : {}) })
      one.value = await $api<FormsResponse>(`${base()}/${id}${ask.size ? `?${ask}` : ''}` as string)
      revealed.value = reveal
    }
    catch (e) {
      refused(e)
      if (!reveal) close()
    }
    opening.value = false
  }
  watch(openId, (id) => {
    one.value = null
    revealed.value = false
    if (id) load(false)
  }, { immediate: true })

  const revisionItems = computed(() => Array.from({ length: one.value?.revisions ?? 0 }, (_, i) => ({ value: i + 1, label: t(i + 1 === one.value!.revisions ? 'forms.screens.responses.revision-latest' : 'forms.screens.responses.revision-n', { n: i + 1 }) })).reverse())
  const revision = computed({ get: () => one.value?.revision, set: (n: number | undefined) => { load(revealed.value, n) } })

  async function runAgain(runId: string) {
    if (!one.value) return
    try {
      await $api(`${base()}/${one.value.response.id}/actions/${runId}/run` as string, { method: 'POST', body: {} })
      toast.add({ title: t('forms.screens.actions.queued'), color: 'success' })
    }
    catch (e) { refused(e) }
    await load()
  }

  async function release() {
    if (!one.value?.review) return
    // Releasing ends the reviewing: nobody can hand in or change a review afterwards.
    const { submitted, assigned } = one.value.review
    if (submitted < assigned && !(await confirm({ verb: t('forms.screens.review.release-verb'), thing: t('forms.screens.review.release-thing'), consequence: t('forms.screens.review.release-early', { done: submitted, of: assigned }) }))) return
    try {
      await $api(`${base()}/${one.value.response.id}/release` as string, { method: 'POST' })
      toast.add({ title: t('forms.screens.review.released'), color: 'success' })
    }
    catch (e) { refused(e) }
    await load()
  }

  return { one, opening, load, revisionItems, revision, runAgain, release }
}
