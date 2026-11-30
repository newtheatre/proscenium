// training.practice-open (TR-58, T-PM-26): scenario X opens through a live course whose lesson names it, to
// whoever may view it or trains it, or through a current record awarded under a version that named it.
import { can, defineFact, first, nowMs } from '#kit'
import { accountScopeSql } from '#kit/accounts'

const TEACHES = (version: string) => `EXISTS (SELECT 1 FROM training_course_steps st JOIN training_lesson_sections ls ON ls.step_id = st.id
  WHERE st.version_id = ${version} AND ls.kind = 'practice' AND ls.scenario_id = ?1)`

const THROUGH_PERSON = `SELECT 1 FROM training_courses c WHERE c.status = 'live' AND ${TEACHES('c.live_version_id')}
    AND EXISTS (SELECT 1 FROM training_course_trainers t WHERE t.course_id = c.id AND t.account_id IN (${accountScopeSql('?2')}))
  UNION ALL SELECT 1 FROM training_records r JOIN training_courses c ON c.id = r.course_id WHERE c.status = 'live' AND r.status = 'awarded'
    AND (r.expires_at IS NULL OR r.expires_at > ?3) AND r.account_id IN (${accountScopeSql('?2')}) AND ${TEACHES('r.version_id')} LIMIT 1`

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId || record?.type !== 'core.practice-scenario' || !record.id) return false
  if (await first(THROUGH_PERSON, record.id, actor.accountId, nowMs())) return true
  const taught = await first(`SELECT 1 FROM training_courses c WHERE c.status = 'live' AND ${TEACHES('c.live_version_id')} LIMIT 1`, record.id)
  return !!taught && (await can(actor, 'training.course.view')).allowed
})
