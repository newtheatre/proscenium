// K2's Results tab (screen K2, TR-42 to TR-45): for each quiz on the live version, how many tries were
// made and by how many people, how many passed at their first try, and who has used their tries.
import { first } from '#kit'
import { courseOrRefuse, stepsOf } from './courses'
import { triesUsedOn, type TriesUsed } from './teaching'

export interface QuizResult { stepId: string, title: string, attempts: number, people: number, firstPassed: number, lockedOut: TriesUsed[] }

async function figuresOn(stepId: string): Promise<Pick<QuizResult, 'attempts' | 'people' | 'firstPassed'>> {
  const row = await first<{ attempts: number, people: number, firstPassed: number }>(
    `SELECT count(*) AS attempts, count(DISTINCT a.account_id) AS people,
        count(DISTINCT CASE WHEN a.passed = 1 AND NOT EXISTS (SELECT 1 FROM training_quiz_attempts b WHERE b.step_id = a.step_id AND b.account_id = a.account_id
          AND b.kind = 'attempt' AND (b.created_at < a.created_at OR (b.created_at = a.created_at AND b.id < a.id))) THEN a.account_id END) AS firstPassed
      FROM training_quiz_attempts a WHERE a.step_id = ? AND a.kind = 'attempt'`,
    stepId,
  )
  return { attempts: row?.attempts ?? 0, people: row?.people ?? 0, firstPassed: row?.firstPassed ?? 0 }
}

export async function quizResults(courseId: string): Promise<QuizResult[]> {
  const course = await courseOrRefuse(courseId)
  if (!course.liveVersionId) return []
  const out: QuizResult[] = []
  for (const step of (await stepsOf(course.liveVersionId)).filter(s => s.kind === 'quiz')) {
    out.push({ stepId: step.id, title: step.title, ...await figuresOn(step.id), lockedOut: await triesUsedOn(course, step) })
  }
  return out
}
