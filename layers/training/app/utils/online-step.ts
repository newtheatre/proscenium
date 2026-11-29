// Where a lesson or quiz step opens (M10, M11) and the key of its button's words, or null for any other step.
import type { MyStep } from '../../server/learner'

export function onlineStep(step: MyStep, slug: string): { label: string, to: string } | null {
  const a = step.action
  if (a.kind !== 'lesson' && a.kind !== 'quiz') return null
  const label = a.kind === 'quiz' ? 'training.steps.take-quiz' : a.reached ? 'training.steps.carry-on' : 'training.steps.start-lesson'
  return { label, to: `/members/training/courses/${encodeURIComponent(slug)}/steps/${encodeURIComponent(step.id)}` }
}
