// COM-23's health checks (part 3): a campaign with no progress, lists that cannot work as set up, and
// confirmation emails that are not arriving. Each reports; none changes anything.
import { all, first, nowMs, useSetting } from '#kit'
import { audienceSources } from './sources'

type Health = { state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }

const CONFIRM_WINDOW_MS = 7 * 24 * 3_600_000 // not-policy: a week of confirmations, a health signal
const CONFIRM_FLOOR = 3 // not-policy: too few to judge below this

const named = (rows: { name: string }[]) => rows.map(r => r.name).join(', ')

/** A campaign preparing or sending with nothing done for longer than `communications.engine.stuck-after`. */
export async function stuckCampaigns(): Promise<Health> {
  const after = await useSetting('communications.engine.stuck-after') as number
  const stuck = await all<{ name: string }>(`SELECT c.name FROM communications_campaigns c WHERE c.state IN ('preparing', 'sending')
    AND max(c.updated_at, coalesce((SELECT max(r.updated_at) FROM communications_campaign_recipients r WHERE r.campaign_id = c.id), 0)) < ?
    ORDER BY c.updated_at LIMIT 10`, nowMs() - after * 1000) // not-policy: seconds to milliseconds
  if (!stuck.length) return { state: 'ok', sentence: 'Every notice going out is moving.' }
  return { state: 'failing', sentence: `No progress for a while on: ${named(stuck)}.`, remedy: 'Check that the queue is running. The sweep picks up a step that died; if it does not, cancel the notice and send it again.', to: '/console/communications/notices' }
}

/** A consent list nobody can join, having no wording, and an automatic list whose source has gone. */
export async function brokenLists(): Promise<Health> {
  const noWording = await all<{ name: string }>(`SELECT l.name FROM communications_lists l WHERE l.state = 'active' AND l.basis = 'consent' AND l.join_mode <> 'automatic'
    AND NOT EXISTS (SELECT 1 FROM communications_consent_wordings w WHERE w.list_id = l.id) ORDER BY l.name`)
  const keys = new Set((await audienceSources()).map(s => s.key))
  const automatic = await all<{ name: string, source_key: string }>('SELECT name, source_key FROM communications_lists WHERE state = \'active\' AND join_mode = \'automatic\' ORDER BY name')
  const gone = automatic.filter(l => !keys.has(l.source_key))
  if (!noWording.length && !gone.length) return { state: 'ok', sentence: 'Every list can be joined or filled as it is set up.' }
  const sentences = [
    noWording.length ? `No consent wording on ${named(noWording)}, so nobody can join.` : null,
    gone.length ? `The source of ${named(gone)} is not available, so nobody is on it.` : null,
  ].filter(Boolean).join(' ')
  return { state: 'warning', sentence: sentences, remedy: 'Give each consent list its wording, and turn the source\'s module back on or archive the list.', to: '/console/communications/lists' }
}

/** Confirmation emails failing or bouncing for most of those sent in the last week. */
export async function failingConfirmations(): Promise<Health> {
  const counts = await first<{ total: number, failed: number }>(`SELECT count(*) AS total, coalesce(sum(d.state IN ('failed', 'bounced')), 0) AS failed
    FROM core_notifications n JOIN core_notification_deliveries d ON d.notification_id = n.id
   WHERE n.type_key = 'communications.subscription.confirm' AND d.channel = 'email' AND n.created_at >= ?`, nowMs() - CONFIRM_WINDOW_MS)
  const { total, failed } = counts ?? { total: 0, failed: 0 }
  if (total < CONFIRM_FLOOR || failed * 2 <= total) return { state: 'ok', sentence: 'Sign-up confirmations are arriving.' }
  return { state: 'failing', sentence: `${failed} of the last ${total} sign-up confirmations failed or bounced.`, remedy: 'Check the sending domain and its records in Email, then ask people to sign up again.', to: '/admin/email' }
}
