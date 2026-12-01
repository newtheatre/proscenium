// The courses that open each scenario to a person (PM-12), in training.practice-open's terms: a current
// record or a course they train comes first, then any live course they may view.
import { all, can, nowMs } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { PracticeOpener, PracticeOpening } from '#modules/core'

const LESSONS = (version: string) => `JOIN training_course_steps st ON st.version_id = ${version}
  JOIN training_lesson_sections ls ON ls.step_id = st.id AND ls.kind = 'practice' AND ls.scenario_id IS NOT NULL`

// The lesson's number among the version's lessons, not its step position: sessions and quizzes are not counted.
const LESSON = '(SELECT count(*) FROM training_course_steps s2 WHERE s2.version_id = st.version_id AND s2.kind = \'lesson\' AND s2.position <= st.position)'

const OWN = `SELECT ls.scenario_id AS scenarioId, c.title AS course, ${LESSON} AS lesson
    FROM training_records r JOIN training_courses c ON c.id = r.course_id ${LESSONS('r.version_id')}
    WHERE c.status = 'live' AND r.status = 'awarded' AND (r.expires_at IS NULL OR r.expires_at > ?2) AND r.account_id IN (${accountScopeSql('?1')})
  UNION SELECT ls.scenario_id, c.title, ${LESSON} FROM training_courses c ${LESSONS('c.live_version_id')}
    WHERE c.status = 'live' AND EXISTS (SELECT 1 FROM training_course_trainers t WHERE t.course_id = c.id AND t.account_id IN (${accountScopeSql('?1')}))
  ORDER BY course, lesson`

const ANY = `SELECT ls.scenario_id AS scenarioId, c.title AS course, ${LESSON} AS lesson
  FROM training_courses c ${LESSONS('c.live_version_id')} WHERE c.status = 'live' ORDER BY course, lesson`

export default {
  async openedBy(actor) {
    if (actor.kind !== 'person' || !actor.accountId) return []
    const own = await all<PracticeOpening>(OWN, actor.accountId, nowMs())
    return (await can(actor, 'training.course.view')).allowed ? [...own, ...await all<PracticeOpening>(ANY)] : own
  },
} satisfies PracticeOpener
