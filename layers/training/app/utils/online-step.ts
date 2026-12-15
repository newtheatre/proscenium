// Where a lesson or quiz step opens (M10, M11) and the key of its button's words, or null for any other step.
import type { LearnerCourse, MyStep } from '../../server/learner'

export function onlineStep(step: MyStep, slug: string): { label: string, to: string } | null {
  const a = step.action
  if (a.kind !== 'lesson' && a.kind !== 'quiz') return null
  const label = a.kind === 'quiz' ? 'training.steps.take-quiz' : a.reached ? 'training.steps.carry-on' : 'training.steps.start-lesson'
  return { label, to: `/members/training/courses/${encodeURIComponent(slug)}/steps/${encodeURIComponent(step.id)}` }
}

/** The next lesson or quiz not yet done after the given step, so finishing one leads straight on to the next. */
export function onlineStepAfter(course: LearnerCourse, stepId: string): { title: string, to: string } | null {
  const at = course.steps.findIndex(s => s.id === stepId)
  const next = course.steps.slice(at + 1).find(s => !s.met)
  const online = next ? onlineStep(next, course.course.slug) : null
  return online ? { title: next!.title, to: online.to } : null
}

/** The soonest session to come that the person has no place on, preferring one with room. */
export function sessionToBook(sessions: LearnerCourse['sessions']): LearnerCourse['sessions'][number] | null {
  const free = sessions.filter(s => !s.mine)
  return free.find(s => s.placesLeft) ?? free[0] ?? null
}
