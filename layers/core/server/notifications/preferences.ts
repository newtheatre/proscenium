// A person's notification choices (FH-6): one switch per optional topic, for every topic on a side
// they have. A switch covers both channels, email and the inbox, so a topic switched off sends
// nothing at all; notify() reads the same rows and records the delivery as suppressed. A topic with
// no row is on. Transactional messages have no topic, so nothing here can stop them. A topic with a
// type that may join a digest also takes how often its email comes (C-33), kept on the email row.
import { sql } from 'drizzle-orm'
import { all, refuse, usePoint } from '#kit'
import type { UnitView } from '#kit'
import { sidesOf } from './inbox'
import type { NotificationType } from './send'

export type Digest = 'immediate' | 'daily' | 'weekly'

export interface Topic { id: string, module: string, side: 'audience' | 'members', on: boolean, digestible: boolean, digest: Digest }

interface TopicDecl { id: string, side: 'audience' | 'members', order?: number }

const CHANNELS = ['email', 'inbox'] as const

/** The optional topics of every module that is on, for the sides the person has, each with its switch. */
export async function topicsFor(accountId: string, member: boolean): Promise<Topic[]> {
  const sides = sidesOf(member)
  const declared = (await usePoint<TopicDecl>('core.notification-topic')).filter(t => sides.includes(t.value.side))
  if (!declared.length) return []
  const rows = await all<{ topic_key: string, channel: string, enabled: number, digest: Digest }>(
    'SELECT topic_key, channel, enabled, digest FROM core_notification_preferences WHERE account_id = ?', // exact-account: a preference is moved to the survivor by the merge handler
    accountId,
  )
  const off = new Set(rows.filter(r => !r.enabled).map(r => r.topic_key))
  const often = new Map(rows.filter(r => r.channel === 'email').map(r => [r.topic_key, r.digest]))
  const digestible = new Set((await usePoint<NotificationType>('core.notification-type')).filter(t => t.value.digest).map(t => t.value.topic))
  return declared.map(t => ({
    id: t.value.id,
    module: t.module,
    side: t.value.side,
    on: !off.has(t.value.id),
    digestible: digestible.has(t.value.id),
    digest: digestible.has(t.value.id) ? often.get(t.value.id) ?? 'immediate' : 'immediate',
  }))
}

/**
 * Switches a topic on or off on both channels, and with `digest` sets how often its email comes.
 * Refuses a topic the person cannot see as missing, and a digest on a topic with no type that joins one.
 */
export async function setTopic(unit: UnitView, accountId: string, member: boolean, topicId: string, on: boolean, digest?: Digest): Promise<void> {
  const topic = (await topicsFor(accountId, member)).find(t => t.id === topicId)
  if (!topic) refuse('core.notifications.unknown-topic', 'There is no such kind of message.', { status: 404 }) // not-policy: HTTP status
  if (digest && digest !== 'immediate' && !topic!.digestible) refuse('core.notifications.no-digest', 'These messages always come as they happen.', { status: 422 }) // not-policy: HTTP status
  for (const channel of CHANNELS) {
    const often = channel === 'email' ? digest ?? null : null
    unit.add(sql`INSERT INTO core_notification_preferences (account_id, topic_key, channel, side, enabled, digest) VALUES (${accountId}, ${topic!.id}, ${channel}, ${topic!.side}, ${on ? 1 : 0}, ${often ?? 'immediate'})
      ON CONFLICT (account_id, topic_key, channel) DO UPDATE SET enabled = excluded.enabled, side = excluded.side, digest = CASE WHEN ${often} IS NULL THEN digest ELSE excluded.digest END`)
  }
}
