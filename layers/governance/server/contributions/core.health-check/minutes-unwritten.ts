// GV-23.6: a held meeting whose minutes have no version `meetings.minutes-due` after it ended.
import { first, nowMs, useSetting } from '#kit'

const SECOND = 1000 // not-policy: settings are whole seconds

export default {
  async check() {
    const due = await useSetting('governance.meetings.minutes-due') as number
    const row = await first<{ n: number }>(`SELECT count(*) AS n FROM governance_meetings m WHERE m.state = 'held' AND m.ends_at < ?
      AND NOT EXISTS (SELECT 1 FROM governance_document_versions v WHERE v.document_id = m.minutes_document_id)`, nowMs() - due * SECOND)
    const n = row?.n ?? 0
    if (!n) return { state: 'ok', sentence: 'Every meeting held has its minutes written in time.' }
    return { state: 'warning', sentence: `${n === 1 ? 'One meeting has' : `${n} meetings have`} no minutes written yet.`, remedy: 'Open Meetings and upload the minutes of each meeting marked held.', to: '/console/governance/meetings' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
