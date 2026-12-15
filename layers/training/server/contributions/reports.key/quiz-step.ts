// Quiz steps as a report's breakdown, each named with its course and version, since every version has its own.
import { all } from '#kit'

export default {
  label: 'training.report-keys.quiz-step',
  async values() {
    const rows = await all<{ id: string, course: string, number: number, title: string }>(`SELECT st.id, c.title AS course, v.number, st.title FROM training_course_steps st
      JOIN training_course_versions v ON v.id = st.version_id JOIN training_courses c ON c.id = v.course_id WHERE st.kind = 'quiz' ORDER BY lower(c.title), v.number, st.position`)
    return rows.map(r => ({ value: r.id, label: `${r.course}, version ${r.number}: ${r.title}` }))
  },
}
