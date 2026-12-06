// Moving one response, or several, to another stage (FB-403): a decision's reason checked before
// anything is sent, what the move's actions would do previewed for one, and what was left said for several.
import type { Ref } from 'vue'
import type { FormsMove, FormsResponseReview } from './useFormsResponse'

/** What the move's actions would do with this response: the award an approval would issue, and anything in its way. */
export interface FormsMovePreview { action: string, label: string, lines?: { label: string, value: string }[], warnings?: string[], blocked?: string, skipped?: 'slot' }
/** One response, with its reviewing, or several by id. */
export type FormsMoveTarget = { one: { id: string, reference: string, review: FormsResponseReview | null } } | { many: string[] }
/** `cleared`: every response moved, so nothing is left to try again. */
export interface FormsMoveDone { cleared: boolean }

/** What the reviewing says against a decision about to be made: not enough reviews in, or a vote that went the other way. */
function against(move: FormsMove, review: FormsResponseReview): [string, Record<string, number>?] | undefined {
  if (review.quorum !== null && !review.quorate) return ['forms.screens.review.warn-quorum', { done: review.submitted, n: review.quorum }]
  if (review.submitted < review.assigned && !review.released) return ['forms.screens.review.warn-waiting', { done: review.submitted, of: review.assigned }]
  if (!review.tally) return undefined
  if (move.toKind === 'approved' && !review.tally.passed) return ['forms.screens.review.warn-not-passed']
  if (move.toKind === 'declined' && review.tally.passed) return ['forms.screens.review.warn-passed']
  return undefined
}

export function useFormsMove(formId: () => string, moving: Ref<FormsMove | null>, target: () => FormsMoveTarget | null) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const note = ref('')
  const reason = ref('')
  const reasonError = ref<string | undefined>()
  const previews = ref<FormsMovePreview[]>([])
  const base = () => `/api/forms/forms/${formId()}/responses`
  const one = () => {
    const got = target()
    return got && 'one' in got ? got.one : null
  }

  // Several at once are not previewed.
  watch(moving, async (move) => {
    note.value = ''
    reason.value = ''
    reasonError.value = undefined
    previews.value = []
    const response = one()
    if (!move || !response) return
    const got = await $api<{ previews: FormsMovePreview[] }>(`${base()}/${response.id}/preview` as string, { query: { move: move.key } }).catch(() => null)
    if (moving.value?.key === move.key && one()) previews.value = got?.previews ?? []
  }, { immediate: true })

  const warning = computed(() => {
    const move = moving.value
    const review = one()?.review
    if (!move?.decision || !review?.open) return undefined
    const found = against(move, review)
    return found && t(...found)
  })

  const body = (move: FormsMove) => ({ move: move.key, note: note.value.trim() || null, reason: reason.value.trim() || null })
  async function moveMany(move: FormsMove, ids: string[]): Promise<FormsMoveDone> {
    try {
      const done = await $api<{ moved: number, skipped: { reference: string | null, reason: string }[] }>(`${base()}/move` as string, { method: 'POST', body: { responses: ids, ...body(move) } })
      const left = done.skipped.map(s => s.reference ? `${s.reference}: ${s.reason}` : s.reason).join(' ')
      toast.add({
        title: done.moved ? t('forms.screens.responses.moved-many', { count: done.moved, stage: move.to }) : t('forms.screens.responses.moved-none'),
        description: done.skipped.length ? t('forms.screens.responses.left-many', { count: done.skipped.length, why: left }) : undefined,
        color: done.skipped.length ? 'warning' : 'success',
      })
      return { cleared: !done.skipped.length }
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
      return { cleared: false }
    }
  }
  async function moveOne(move: FormsMove, response: { id: string, reference: string }): Promise<FormsMoveDone> {
    try {
      await $api(`${base()}/${response.id}/move` as string, { method: 'POST', body: body(move) })
      toast.add({ title: t('forms.screens.responses.moved', { reference: response.reference, stage: move.to }), color: 'success' })
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
    }
    return { cleared: false }
  }

  /** Sends the move and closes the window; null when nothing was sent, as when a reason is still needed. */
  async function submit(): Promise<FormsMoveDone | null> {
    const move = moving.value
    const to = target()
    if (!move || !to) return null
    // A decision that must carry a reason says so beside the box, and nothing is sent without one.
    reasonError.value = move.needsReason && !reason.value.trim() ? t('forms.screens.responses.reason-needed') : undefined
    if (reasonError.value) return null
    const done = 'many' in to ? await moveMany(move, to.many) : await moveOne(move, to.one)
    moving.value = null
    return done
  }

  return { note, reason, reasonError, previews, warning, submit }
}
