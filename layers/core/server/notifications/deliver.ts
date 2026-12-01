// Sends queued email deliveries (C-29, part 3). Each delivery is claimed with a conditional write
// and committed before the send, so two copies of the job cannot both send it; its outcome is its
// own small unit too, so one delivery's failure never undoes another's success. The provider's
// message id is kept exactly as send() returns it, angle brackets included, because Cloudflare's
// bounce and complaint events carry that same string (proof P-COM-3).
import { all, createUnit, isPractice, isRefusal, nowMs, openSpecial, siteUrl, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { addressesFor } from '../identity/addresses'
import { brandTokens } from '../brand/theme'
import { DOMAIN_CODES, MailError, useMailer } from './mailer'
import { hasLink, linkPath, render, type VariableKind } from './render'
import { sendingDomain, senderFor, theatreName } from './send'
import { declaredType, SEND_TO } from './notify'
import { wordsFor } from './content'
import { suppressedAddresses } from './suppression'

interface DueRow {
  id: string
  notification_id: string
  sender_key: string | null
  attempts: number
  type_key: string
  side: 'audience' | 'members'
  account_id: string | null
  address: string | null
  locale: string
  payload: string | null
  sealed_variables: string | null
}

/** What a sealed value reads as in a practice outbox. */
export const PRACTICE_SEALED = '(link not shown in practice)'

/** The button's words when a type's wording does not name them. */
const DEFAULT_ACTION: Record<string, string> = { 'en-GB': 'Open it' }

/**
 * The button an email carries to what it is about: the type's link, made absolute on the site's
 * address. None when the type has no link, when the wording already links somewhere, or while the
 * site's address is not recorded (the message still goes, without the button).
 */
export async function actionFor(type: { link?: string, variables: Record<string, VariableKind> }, message: { body: string, action?: string, locale: string, values: Record<string, string>, origin?: string }): Promise<{ label: string, url: string } | null> {
  const { locale, values } = message
  const path = linkPath(type.link, values)
  if (!path || hasLink(message.body, values, type.variables)) return null
  try {
    return { label: message.action ?? DEFAULT_ACTION[locale] ?? DEFAULT_ACTION['en-GB']!, url: message.origin ? `${message.origin}${path}` : await siteUrl(path) }
  }
  catch (error) {
    if (isRefusal(error)) return null
    throw error
  }
}

/** Codes that are the recipient's, not a fault: the delivery fails at once and is not retried. */
const RECIPIENT_CODES = new Set(['E_RECIPIENT_SUPPRESSED', 'E_RECIPIENT_NOT_ALLOWED'])

async function senderByKey(key: string, domain: string) {
  const [row] = await all<{ display_name: string, local_part: string, reply_to: string | null }>(
    'SELECT display_name, local_part, reply_to FROM core_sender_identities WHERE key = ? AND state = \'active\'', key,
  )
  return row ? { key, name: row.display_name, email: `${row.local_part}@${domain}`, replyTo: row.reply_to ?? undefined } : undefined
}

async function settle(id: string, change: { state: 'sent' | 'retrying' | 'failed' | 'skipped', reason?: string, providerRef?: string, error?: string, nextAttemptAt?: number, templateId?: string }) {
  const unit = createUnit()
  unit.add({
    sql: 'UPDATE core_notification_deliveries SET state = ?, reason = coalesce(?, reason), provider_ref = coalesce(?, provider_ref), last_error = ?, next_attempt_at = ?, sent_at = CASE WHEN ? = \'sent\' THEN ? ELSE sent_at END, template_id = coalesce(?, template_id) WHERE id = ? AND state = \'sending\'',
    params: [change.state, change.reason ?? null, change.providerRef ?? null, change.error ?? null, change.nextAttemptAt ?? null, change.state, nowMs(), change.templateId ?? null, id],
  })
  if (change.state !== 'retrying') {
    // The email is finished: its sealed variables go in the same unit (part 4, "A variable that
    // carries a secret"), and the payload once no other delivery of the notification needs it. A
    // send to a bare address (notifyAddress) loses the address then too, so an erased person's old
    // address, or one only used to sign in, is not kept in the log.
    unit.add({
      sql: `UPDATE core_notifications SET sealed_variables = NULL,
        payload = CASE WHEN EXISTS (SELECT 1 FROM core_notification_deliveries WHERE notification_id = core_notifications.id AND state IN ('queued', 'held', 'sending', 'retrying')) THEN payload ELSE NULL END,
        address = CASE WHEN account_id IS NULL AND NOT EXISTS (SELECT 1 FROM core_notification_deliveries WHERE notification_id = core_notifications.id AND state IN ('queued', 'held', 'sending', 'retrying')) THEN NULL ELSE address END
        WHERE id = (SELECT notification_id FROM core_notification_deliveries WHERE id = ?)`,
      params: [id],
    })
  }
  return unit
}

/**
 * Sends each of the given deliveries that is still due. Deliveries to retry are put back on the
 * queue through `unit`, the job's own unit, grouped by how long they wait.
 */
export async function sendDeliveries(deliveryIds: readonly string[], unit: UnitView): Promise<{ sent: number, retrying: number, failed: number, skipped: number }> {
  const counts = { sent: 0, retrying: 0, failed: 0, skipped: 0 }
  const due = await all<DueRow>(`SELECT d.id, d.notification_id, d.sender_key, d.attempts, n.type_key, n.side,
      coalesce((SELECT a.merged_into_id FROM core_accounts a WHERE a.id = n.account_id), n.account_id) AS account_id, n.address, n.locale, n.payload, n.sealed_variables
      FROM core_notification_deliveries d JOIN core_notifications n ON n.id = d.notification_id
     WHERE d.id IN (SELECT value FROM json_each(?)) AND d.channel = 'email' AND d.state IN ('queued', 'retrying')`, JSON.stringify(deliveryIds))
  if (!due.length) return counts

  // No verified domain: leave every delivery as it is and let the job retry; the sweep re-queues it.
  const domain = await sendingDomain()
  const maxAttempts = await useSetting('core.delivery.max-attempts') as number
  const firstRetry = await useSetting('core.delivery.first-retry') as number
  const stuckAfter = await useSetting('core.delivery.stuck-after') as number
  const brand = await brandTokens()
  const theatre = await theatreName(domain)
  const footer = await useSetting('core.notifications.email-footer') as string | null
  // The address is read again at send time, so a person who changed theirs, or whose account was
  // merged into another, meanwhile is reached at the new one.
  const idsOn = (side: 'audience' | 'members') => due.filter(d => !d.address && d.account_id && d.side === side).map(d => d.account_id!)
  const sides = { audience: await addressesFor(idsOn('audience'), 'audience'), members: await addressesFor(idsOn('members'), 'members') }
  const addressOf = (row: DueRow) => row.address ?? (row.account_id ? sides[row.side].get(row.account_id) ?? null : null)
  const suppressed = await suppressedAddresses(due.map(addressOf).filter((a): a is string => !!a))
  const retries = new Map<number, string[]>()

  for (const row of due) {
    // Claim it: only one copy of this job may move it to sending.
    const claim = createUnit()
    // next_attempt_at is the claim's lease: past it, the sweep takes a still-sending row as stuck.
    claim.add({ sql: 'UPDATE core_notification_deliveries SET state = \'sending\', attempts = attempts + 1, next_attempt_at = ? WHERE id = ? AND state IN (\'queued\', \'retrying\')', params: [nowMs() + stuckAfter * 1000, row.id] }).expect(1) // not-policy: seconds to milliseconds
    try {
      await claim.commit()
    }
    catch (error) {
      if (isRefusal(error)) continue
      throw error
    }
    const attempt = row.attempts + 1
    const found = declaredType(row.type_key)
    const { [SEND_TO]: sendTo, ...opened } = row.sealed_variables ? JSON.parse((await openSpecial(row.sealed_variables))!) as Record<string, string> : {}
    const address = sendTo ?? addressOf(row)
    // A cleared notification cannot be re-sent: the caller issues a new one.
    const cleared = row.payload === null || (!!found && Object.values(found.type.variables).includes('sealed') && row.sealed_variables === null)
    const blocked = !!address && (suppressed.has(address.toLowerCase()) || (!!sendTo && (await suppressedAddresses([sendTo])).size > 0))
    if (!found || !address || blocked || cleared) {
      const reason = !found ? 'unknown_type' : !address ? 'no_address' : cleared ? 'erased' : 'suppressed_address'
      await (await settle(row.id, { state: 'skipped', reason })).commit()
      counts.skipped++
      continue
    }
    const { type } = found
    // A sealed value, such as a sign-in link, never shows in a practice outbox (O3).
    const payload = { ...JSON.parse(row.payload!), ...(isPractice() ? Object.fromEntries(Object.keys(opened).map(k => [k, PRACTICE_SEALED])) : opened) }
    try {
      // N1: a resolver's failure is a failed attempt like the mailer's, so it is retried.
      const words = await wordsFor(type, found.module, { payload, accountId: row.account_id, locale: row.locale })
      if (!words) {
        await (await settle(row.id, { state: 'skipped', reason: 'erased' })).commit()
        counts.skipped++
        continue
      }
      const { wording, values, kinds, locale } = words
      const action = await actionFor({ link: type.link, variables: kinds }, { ...wording, locale, values })
      const message = render(wording, { values, kinds, accent: brand.light.link, dark: brand.dark, lang: locale, theatre, footer, action, preheader: words.preheader, images: words.images })
      const sender = (row.sender_key ? await senderByKey(row.sender_key, domain) : undefined) ?? await senderFor(type.topic ?? 'transactional', domain)
      const result = await useMailer()({ from: { name: sender.name, email: sender.email }, to: address, replyTo: sender.replyTo, ...message, headers: { 'X-Entity-Ref-ID': row.id } })
      await (await settle(row.id, { state: 'sent', providerRef: result.messageId, templateId: words.templateId })).commit()
      counts.sent++
    }
    catch (error) {
      const code = error instanceof MailError ? error.code : 'E_UNKNOWN'
      const mayPass = error instanceof MailError ? (error.retryable || DOMAIN_CODES.has(code)) && !RECIPIENT_CODES.has(code) : true
      if (mayPass && attempt < maxAttempts) {
        const wait = firstRetry * 4 ** (attempt - 1) // not-policy: the specification fixes each wait at four times the last
        await (await settle(row.id, { state: 'retrying', error: code, nextAttemptAt: nowMs() + wait * 1000 })).commit() // not-policy: seconds to milliseconds
        retries.set(wait, [...(retries.get(wait) ?? []), row.id])
        counts.retrying++
      }
      else {
        const outcome = await settle(row.id, { state: 'failed', error: code, reason: RECIPIENT_CODES.has(code) ? 'suppressed_address' : undefined })
        if (type.category === 'transactional')
          outcome.announce('core.delivery.failed', { notificationId: row.notification_id, typeKey: row.type_key, channel: 'email' })
        await outcome.commit()
        counts.failed++
      }
    }
  }
  for (const [wait, ids] of retries) unit.enqueue('core.send-notifications', { deliveryIds: ids }, { delay: wait })
  return counts
}
