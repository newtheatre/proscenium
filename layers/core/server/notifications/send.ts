// notifyAddress: a transactional email to an address that has no account, such as an invitation
// or a security notice to an old address; notifyAddresses is the set form. It joins notify()'s pipeline: the notification and its
// email delivery are written in the caller's unit, and core.send-notifications sends it after the
// commit, with the same retries, sealed variables and delivery log.
import { z } from 'zod'
import { all, first, isEnabled, isPractice, refuse, sealSpecial, useContext, usePoint, useSetting } from '#kit'
import type { RecordRef, UnitView } from '#kit'
import { checkVariables, type VariableKind } from './render'
import { wordingLocale } from './content'
import { suppressedAddresses } from './suppression'
import { deliveries, notifications } from '../db/domain'

export interface NotificationType {
  id: string
  category: 'transactional' | 'optional'
  side: 'audience' | 'members'
  channels: ('email' | 'inbox')[]
  /** The inbox item's link and the email's button: a path inside the application that may use the type's variables. */
  link?: string
  lane?: 'prompt' | 'bulk'
  topic?: string
  variables: Record<string, VariableKind>
  wording?: Record<string, { subject: string, body: string, action?: string }>
  /** A core.notification-content contribution of the same module, for words a person wrote (N1). */
  content?: string
  /** It may wait for the person's daily or weekly digest (C-33). */
  digest?: boolean
}

export interface NotifyAddressOptions {
  address: string
  variables: Record<string, string>
  locale?: string
  /** The same key on a second call, for the same type, sends nothing more. */
  dedupeKey?: string
  /** What the message is about, kept on the notification for the delivery log. */
  record?: RecordRef
}

export interface Sender { key: string, name: string, email: string, replyTo?: string }

// The sending domain, once it is set and verified. Throws a retryable refusal otherwise (C-32).
export async function sendingDomain(): Promise<string> {
  const domain = await useSetting('core.notifications.sending-domain') as string | null
  // Practice writes to its outbox, which needs no verified domain (O3).
  if (isPractice()) return domain ?? 'practice.invalid'
  const verified = await useSetting('core.notifications.verified-domain') as string | null
  if (!domain || domain !== verified) {
    refuse('core.notifications.domain-unverified', 'No email can be sent until the sending domain is set and verified.', {
      status: 503,
      remedy: 'An administrator sets the sending domain on the Email sending screen, then sends a test message to verify it.',
    })
  }
  return domain
}

/** Whether email can be sent now: the sending domain is set and verified. */
export async function canSendEmail(): Promise<boolean> {
  const domain = await useSetting('core.notifications.sending-domain') as string | null
  return !!domain && domain === await useSetting('core.notifications.verified-domain') as string | null
}

/** Who a topic's mail comes from: its routed sender, or the default built from the settings. */
export async function senderFor(topic: string, domain: string): Promise<Sender> {
  const row = await first<{ key: string, display_name: string, local_part: string, reply_to: string | null }>(
    "SELECT s.key, s.display_name, s.local_part, s.reply_to FROM core_notification_routing r JOIN core_sender_identities s ON s.key = r.sender_key WHERE r.topic_key = ? AND s.state = 'active'",
    topic,
  )
  if (row) return { key: row.key, name: row.display_name, email: `${row.local_part}@${domain}`, replyTo: row.reply_to ?? undefined }
  const fallback = await first<{ key: string, display_name: string, local_part: string, reply_to: string | null }>(
    "SELECT key, display_name, local_part, reply_to FROM core_sender_identities WHERE key = 'default' AND state = 'active'",
  )
  if (fallback) return { key: 'default', name: fallback.display_name, email: `${fallback.local_part}@${domain}`, replyTo: fallback.reply_to ?? undefined }
  const contact = await useSetting('core.organisation.contact-email') as string | null
  return { key: 'default', name: await theatreName(domain), email: `no-reply@${domain}`, replyTo: contact ?? undefined }
}

export async function theatreName(fallback: string): Promise<string> {
  // A name left blank is no name: the message still needs somebody to be from.
  return (await useSetting('core.site.name') as string | null)?.trim() || fallback
}

async function dedupeKeyFor(typeKey: string, key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${typeKey}\u0000${key}`))
  const hex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('') // not-policy: hexadecimal
  return `adr:${hex}`
}

export interface AddressRecipient {
  address: string
  /** Variables for this address only, over the shared ones. */
  variables?: Record<string, string>
  dedupeKey?: string
  locale?: string
  /** What this one is about, over the shared record: a reminder about each borrower's own loan. */
  record?: RecordRef
}

export interface NotifyAddressesOptions {
  to: readonly AddressRecipient[]
  variables?: Record<string, string>
  /** What the messages are about, kept on each notification for the delivery log. */
  record?: RecordRef
  /** A sender identity's key, over the one routed for the type's topic. */
  senderKey?: string
}

/**
 * Records one email to `address` in the caller's unit; it is sent after the commit. A second call
 * with the same type and dedupe key writes nothing and returns the earlier notification.
 */
export async function notifyAddress(unit: UnitView, typeKey: string, options: NotifyAddressOptions): Promise<{ sent: boolean, notificationId: string }> {
  const { variables, record, ...one } = options
  return (await notifyAddresses(unit, typeKey, { to: [{ ...one, variables }], record }))[0]!
}

function recordOf(ref: RecordRef | undefined): { type: string | null, id: string | null } {
  return !ref ? { type: null, id: null } : 'type' in ref ? { type: ref.type, id: ref.id ?? null } : { type: ref[0], id: ref[1] ?? null }
}

/**
 * The set form: one notification and one email delivery for each address, written set-wise in the
 * caller's unit. An address whose dedupe key was used before gets its earlier notification back.
 */
export async function notifyAddresses(unit: UnitView, typeKey: string, options: NotifyAddressesOptions): Promise<{ sent: boolean, notificationId: string }[]> {
  const declared = (await usePoint<NotificationType>('core.notification-type')).find(c => c.value.id === typeKey)
  if (!declared) refuse('core.notifications.unknown-type', `No module declares a message called ${typeKey}.`, { status: 500 })
  const type = declared.value
  if (type.category !== 'transactional') refuse('core.notifications.not-transactional', `${typeKey} is not transactional, so it needs an account and notify().`, { status: 500 })
  if (!type.channels.includes('email')) refuse('core.notifications.no-channel', `${typeKey} is not sent by email.`, { status: 500 })
  const given = options.to.map((r) => {
    const address = r.address.trim()
    if (!z.email().safeParse(address).success) refuse('core.notifications.bad-address', 'This is not an email address.', { status: 422, fields: { address: 'invalid' } })
    return { address, values: checkVariables(type.variables, { ...options.variables, ...r.variables }), dedupeKey: r.dedupeKey, locale: r.locale, record: recordOf(r.record ?? options.record) }
  })
  if (!given.length) return []

  const hashes = await Promise.all(given.map(r => (r.dedupeKey ? dedupeKeyFor(typeKey, r.dedupeKey) : Promise.resolve(null))))
  const keyed = hashes.filter((h): h is string => !!h)
  // The reads below do not depend on each other, so they go together: each is a trip to D1, and a
  // sign-in email waits on them (WSAF finding 4).
  const [earlierRows, language, moduleOn, suppressed] = await Promise.all([
    keyed.length ? all<{ id: string, dedupe_key: string }>('SELECT id, dedupe_key FROM core_notifications WHERE dedupe_key IN (SELECT value FROM json_each(?))', JSON.stringify(keyed)) : Promise.resolve([]),
    useSetting('core.locale.language') as Promise<string | null>,
    isEnabled(declared.module),
    suppressedAddresses(given.map(r => r.address)),
  ])
  const earlier = new Map<string, string>(earlierRows.map(row => [row.dedupe_key, row.id]))
  const fresh = given.map((r, i) => ({ ...r, hash: hashes[i] ?? null, index: i })).filter((r, i, set) => !r.hash || (!earlier.has(r.hash) && set.findIndex(o => o.hash === r.hash) === i))

  const fallbackLocale = language ?? 'en-GB'
  const sealedNames = Object.keys(type.variables).filter(name => type.variables[name] === 'sealed')
  const sealed = await Promise.all(fresh.map(r => (sealedNames.length ? sealSpecial(JSON.stringify(Object.fromEntries(Object.entries(r.values).filter(([k]) => sealedNames.includes(k))))) : Promise.resolve(null))))
  const actorId = useContext().actor.accountId ?? null
  const ids = unit.insertSet(notifications, fresh.map((r, i) => ({
    typeKey,
    side: type.side,
    accountId: null,
    address: r.address,
    locale: wordingLocale(type, [r.locale, fallbackLocale]),
    subjectType: r.record.type,
    subjectId: r.record.id,
    dedupeKey: r.hash,
    payload: Object.fromEntries(Object.entries(r.values).filter(([k]) => !sealedNames.includes(k))),
    sealedVariables: sealed[i],
    actorId,
  })))

  const states = fresh.map(r => (!moduleOn
    ? { state: 'skipped' as const, reason: 'module_off' }
    : suppressed.has(r.address.toLowerCase())
      ? { state: 'skipped' as const, reason: 'suppressed_address' }
      : { state: 'queued' as const, reason: null }))
  const made = unit.insertSet(deliveries, fresh.map((_, i) => ({ notificationId: ids[i]!, side: type.side, channel: 'email', ...states[i]!, senderKey: options.senderKey ?? null })))
  const queued = made.filter((_, i) => states[i]!.state === 'queued')
  if (queued.length) unit.enqueue('core.send-notifications', { deliveryIds: queued }, { lane: type.lane ?? 'prompt' })

  const byIndex = new Map(fresh.map((r, i) => [r.index, ids[i]!]))
  return given.map((_, i) => {
    const own = byIndex.get(i)
    if (own) return { sent: true, notificationId: own }
    const hash = hashes[i]!
    return { sent: false, notificationId: earlier.get(hash) ?? byIndex.get(fresh.find(r => r.hash === hash)!.index)! }
  })
}
