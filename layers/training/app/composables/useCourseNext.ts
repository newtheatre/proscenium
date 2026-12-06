// M3's one next action (amended part 5): the first step not yet done decides it, and it says what it
// will do ("Book session 2", "Start the lesson") before it is pressed. Nothing when the course is held.
import type { LearnerCourse } from '../../server/learner'
import type { EvidenceStep } from './useEvidenceForm'

export interface CourseNext { label: string, to?: string, run?: () => void }

const HELD = new Set(['current', 'expiring'])

export function useCourseNext(data: Ref<LearnerCourse | undefined>, openEvidence: (step: EvidenceStep) => void) {
  const { t } = useT()
  const session = (id: string) => `/members/training/sessions/${encodeURIComponent(id)}`

  const next = computed(() => {
    const c = data.value
    return c && !HELD.has(c.mine?.status ?? '') ? c.steps.find(s => !s.met) : undefined
  })

  /** Of several session steps, which this is (1, 2, 3), so the button can say "Book session 2". */
  const sessionNumber = computed(() => {
    const c = data.value
    const s = next.value
    if (!c || !s || c.steps.filter(x => x.kind === 'session').length < 2) return null
    return c.steps.filter(x => x.kind === 'session').findIndex(x => x.id === s.id) + 1
  })

  const primary = computed<CourseNext | null>(() => {
    const c = data.value
    const s = next.value
    if (!c || !s) return null
    if (s.action.kind === 'session') {
      if (s.action.place) return { label: t('training.steps.view-place'), to: session(s.action.place.sessionId) }
      const open = sessionToBook(c.sessions)
      if (!open) return null
      return { label: sessionNumber.value ? t('training.steps.book-numbered', { number: sessionNumber.value }) : t('training.steps.sign-up'), to: session(open.id) }
    }
    const online = onlineStep(s, c.course.slug)
    if (online) return { label: t(online.label), to: online.to }
    const a = s.action
    if ((a.kind === 'certificate' || a.kind === 'declaration') && !a.waiting && !(a.kind === 'declaration' && a.hasQuestions))
      return { label: t(a.kind === 'certificate' ? 'training.steps.send-certificate' : 'training.steps.declare'), run: () => openEvidence({ id: s.id, title: s.title, action: a }) }
    return null
  })

  /** A sentence under the title that says where the person stands and what comes next. */
  const lead = computed(() => {
    const c = data.value
    const s = next.value
    if (!c) return null
    const record = c.mine?.record
    if (HELD.has(c.mine?.status ?? '') && record) return { tone: 'success' as const, key: record.expiresAt ? 'training.course.held-until' : 'training.course.held', expiresAt: record.expiresAt }
    if (s?.action.kind === 'session' && !s.action.place && !sessionToBook(c.sessions)) return { tone: 'neutral' as const, key: 'training.course.no-session-yet', expiresAt: null }
    return null
  })

  return { primary, lead }
}
