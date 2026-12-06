// Signing in by email (ID-01, ID-10): a link and a code, sent together. Asking for them reveals
// nothing about whether an account exists, writes no account, and is limited per address without
// saying so. The link works once; the code works once, only in the browser that asked, and dies
// after a few wrong tries. Neither can make a session strong.
import type { RequestEvent } from 'nuxt/server'
import { all, first, newId, nowMs, refuse, useContext, useSetting, siteUrl, type UnitView } from '#kit'
import { countAgainstRate, waitRemedy } from '#kit/ratelimit'
import { digest, randomCode, randomToken, sealValue, sameText } from './crypto'
import { addressRow, accountById, accountForProvenAddress, normaliseAddress } from './accounts'
import { BROWSER_COOKIE, readCookie, setShortCookie } from './web'
import { startSession } from './sessions'
import { useEnrolmentLink } from './recovery'
import { checkClaimable } from './claim'
import { labelOf, managingProvider } from './providers'
import { linkPendingIdentity } from './oidc'
import { holdsPrivileged } from './privileged'
import { LIVE } from './grants'

export interface TokenRow {
  id: string
  purpose: string
  token_hash: string
  code_hash: string | null
  browser_hash: string | null
  account_id: string | null
  address: string | null
  next_path: string | null
  attempts: number
  expires_at: number
  used_at: number | null
}

export type RequestOutcome = { sent: true } | { provider: string, label: string, to: string }

/**
 * Asks for a link and code. Whatever happens, the caller shows the same "check your email" screen;
 * only a managed domain is sent to its provider, which says something about the domain and nothing
 * about any account.
 */
export async function requestEmailSignIn(unit: UnitView, event: RequestEvent, input: { address: string, next: string | null }): Promise<RequestOutcome> {
  const address = normaliseAddress(input.address)
  const provider = await managingProvider(address)
  if (provider) {
    const query = new URLSearchParams({ login_hint: address, ...(input.next ? { next: input.next } : {}) })
    return { provider: provider.id, label: await labelOf(provider), to: `/api/core/sign-in/${provider.id}?${query}` }
  }
  const quiet = { sent: true } as const
  if (!(await useSetting('core.sign-in.email-link'))) return quiet
  // The per-address limit: over it, the same screen and no email.
  if (!(await countAgainstRate('sign-in-link', `address:${address}`)).allowed) return quiet

  const existing = await addressRow(address)
  if (!existing && !(await useSetting('core.sign-in.open-sign-up'))) return quiet

  let browser = readCookie(event, BROWSER_COOKIE)
  const lifetime = await useSetting('core.sign-in.link-lifetime') as number
  if (!browser || browser.length > 100) { // not-policy: a browser token is 43 characters
    browser = randomToken()
    setShortCookie(event, BROWSER_COOKIE, browser, lifetime)
  }
  const token = randomToken()
  const code = randomCode()
  const id = newId('tok', { random: true })
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO core_account_tokens (id, purpose, token_hash, code_hash, browser_hash, account_id, address, next_path, attempts, created_at, expires_at)
          VALUES (?, 'sign_in', ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    params: [id, await digest('link', token), await digest('code', `${id}:${code}`), await digest('browser', browser), existing?.account_id ?? null, address, input.next, at, at + lifetime * 1000], // not-policy: seconds to milliseconds
  })
  unit.enqueue('core.send-sign-in-link', { tokenId: id, sealed: await sealValue('sign-in-mail', { address, link: await siteUrl(`/sign-in/link#${token}`), code }) })
  return quiet
}

async function tokenByHash(hash: string): Promise<TokenRow | null> {
  // A staff-issued enrolment link lands on the same page and opens a recovery session (ID-08).
  // An invitation's link signs in exactly as a sign-in link does, and so claims the account.
  // A claim link from a guest's confirmation email does the same, while the account is unclaimed.
  return first<TokenRow>('SELECT * FROM core_account_tokens WHERE token_hash = ? AND purpose IN (\'sign_in\', \'enrol_passkey\', \'invite\', \'claim\')', hash)
}

export interface SignedIn {
  accountId: string
  next: string | null
  offerPasskey: boolean
  created: boolean
  /** The account has no name yet, so the welcome step asks for one. */
  welcome: boolean
  /** For an invitation's link: who invited the person, and to which roles, for the landing to say. */
  invitation?: { by: string | null, roles: string[] }
}

/** Who sent an invitation and the roles waiting on the account it claims (AC-9). */
async function invitationOf(row: TokenRow & { issued_by?: string | null }, accountId: string): Promise<{ by: string | null, roles: string[] }> {
  const issuer = row.issued_by ? await accountById(row.issued_by) : null
  const at = nowMs()
  const roles = await all<{ name: string }>(
    // exact-account: the account the invitation was written for, just claimed by this sign-in
    `SELECT DISTINCT r.name FROM core_grants g JOIN core_roles r ON r.id = g.role_id WHERE g.account_id = ? AND ${LIVE} ORDER BY r.name`,
    accountId, at, at,
  )
  return { by: issuer?.name || null, roles: roles.map(r => r.name) }
}

/**
 * Whether to send the person to the passkey screen after an email sign-in: only somebody with no
 * passkey whose roles reach the console, which needs one. Everyone else is offered a passkey by a
 * notice on My account instead (Matt, 21 November), so a buyer goes straight to what they came for.
 */
async function shouldOfferPasskey(accountId: string): Promise<boolean> {
  if (await first('SELECT 1 AS one FROM core_passkeys WHERE account_id = ? LIMIT 1', accountId)) return false
  return holdsPrivileged(accountId)
}

async function finish(unit: UnitView, event: RequestEvent, row: TokenRow, method: 'link' | 'code'): Promise<SignedIn> {
  const address = row.address!
  const existing = await addressRow(address)
  if (!existing && !(await useSetting('core.sign-in.open-sign-up')))
    refuse('core.sign-in.closed', 'This theatre is not taking new accounts at the moment.', { status: 403, remedy: 'If you were expecting an account, ask the theatre to add you.' })
  if (existing) {
    const account = await accountById(existing.account_id)
    if (account?.disabled_at) refuse('core.account.disabled', 'This account is disabled.', { status: 403, remedy: 'Contact the theatre to find out why.' })
    if (account?.merged_into_id || account?.anonymised_at) refuse('core.sign-in.link-unknown', 'This link is not valid.', { status: 410, remedy: 'Ask for a new email.' })
  }
  // Any other link or code still waiting for this address is spent too.
  unit.add({ sql: 'UPDATE core_account_tokens SET used_at = ? WHERE purpose = \'sign_in\' AND address = ? AND used_at IS NULL AND id <> ?', params: [nowMs(), address, row.id] })
  const { accountId, created, emailId } = await accountForProvenAddress(unit, address, 'self')
  await linkPendingIdentity(unit, event, { address, accountId, emailId })
  await startSession(unit, event, { accountId, methods: [method], assurance: 'basic' })
  unit.audit({ action: 'sign-in', record: ['core.account', accountId], detail: { method } })
  const account = await accountById(accountId)
  const invitation = row.purpose === 'invite' ? await invitationOf(row, accountId) : undefined
  return { accountId, next: row.next_path, offerPasskey: await shouldOfferPasskey(accountId), created, welcome: !account?.name, ...(invitation ? { invitation } : {}) }
}

/** Uses an emailed link. A second use, even a moment later in a race, signs nobody in. */
export async function useLink(unit: UnitView, event: RequestEvent, token: string): Promise<SignedIn> {
  const row = await tokenByHash(await digest('link', token))
  if (!row) refuse('core.sign-in.link-unknown', 'This link is not valid.', { status: 410, remedy: 'Ask for a new email.' })
  if (row.used_at) refuse('core.sign-in.link-used', 'This link has been used.', { status: 410, remedy: 'Ask for a new email if you need to sign in again.' })
  if (row.expires_at <= nowMs()) refuse('core.sign-in.link-expired', 'This link has expired.', { status: 410, remedy: 'Ask for a new email.' })
  if (row.purpose === 'claim') await checkClaimable(row)
  unit.add({ sql: 'UPDATE core_account_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL', params: [nowMs(), row.id] })
    .expect(1, { code: 'core.sign-in.link-used', reason: 'This link has been used.', remedy: 'Ask for a new email if you need to sign in again.' })
  if (row.purpose === 'enrol_passkey') return { ...(await useEnrolmentLink(unit, event, row)), offerPasskey: true, created: false, welcome: false }
  return finish(unit, event, row, 'link')
}

// Uses a link as its page opens, only in the browser that asked (docs/specs/identity/12-link-without-a-press.md).
// Any other opening answers null and spends nothing: a scanner, another browser, an unknown or lapsed link.
export async function useLinkHere(unit: UnitView, event: RequestEvent, token: string): Promise<SignedIn | null> {
  const browser = readCookie(event, BROWSER_COOKIE)
  if (!browser || browser.length > 100) return null // not-policy: a browser token is 43 characters
  const row = await tokenByHash(await digest('link', token))
  // Only a sign-in the person asked for here: never an invitation, a claim or a staff-issued link.
  if (!row || row.purpose !== 'sign_in' || row.used_at || row.expires_at <= nowMs() || !row.browser_hash) return null
  if (!sameText(await digest('browser', browser), row.browser_hash)) return null
  return useLink(unit, event, token)
}

const WRONG = { code: 'core.sign-in.code-wrong', reason: 'That code is not right, or it has expired.', remedy: 'Check the code in the email, or ask for a new one.' }

/**
 * Uses an emailed code. It works only in the browser that asked for it; a wrong code, or the right
 * code from another browser, counts as a try, and the count is saved even though the request is
 * refused.
 */
export async function useCode(unit: UnitView, event: RequestEvent, input: { address: string, code: string }): Promise<SignedIn> {
  const address = normaliseAddress(input.address)
  // Tries for one address, counted apart from asking for links, so asking again never spends them.
  const rate = await countAgainstRate('sign-in-code', `address:${address}`)
  if (!rate.allowed) refuse('core.rate-limit.reached', 'Too many codes were tried for this address.', { status: 429, remedy: waitRemedy(rate.retryAfter) })
  const at = nowMs()
  const browser = readCookie(event, BROWSER_COOKIE)
  const mine = browser ? await digest('browser', browser) : null
  // This browser's own token first, so a link asked for elsewhere cannot spoil its code (I2).
  const row = await first<TokenRow>(
    'SELECT * FROM core_account_tokens WHERE purpose = \'sign_in\' AND address = ?1 AND used_at IS NULL AND expires_at > ?2 ORDER BY coalesce(browser_hash = ?3, 0) DESC, created_at DESC LIMIT 1',
    address, at, mine,
  )
  if (!row) refuse(WRONG.code, WRONG.reason, { status: 422, remedy: WRONG.remedy })
  const allowed = await useSetting('core.sign-in.code-attempts') as number
  if (row.attempts >= allowed) refuse('core.sign-in.code-spent', 'Too many wrong codes were tried.', { status: 422, remedy: 'Ask for a new email.' })
  const browserOk = !!mine && !!row.browser_hash && sameText(mine, row.browser_hash)
  const codeOk = !!row.code_hash && sameText(await digest('code', `${row.id}:${input.code.trim()}`), row.code_hash)
  if (!browserOk || !codeOk) {
    // Saved now, outside the request's unit, which a refusal never commits.
    await useContext().env.DB.prepare('UPDATE core_account_tokens SET attempts = attempts + 1 WHERE id = ?').bind(row.id).run() // outside-unit: a wrong code counts even when the attempt is refused
    refuse(WRONG.code, WRONG.reason, { status: 422, remedy: WRONG.remedy })
  }
  unit.add({ sql: 'UPDATE core_account_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL AND attempts < ?', params: [at, row.id, allowed] })
    .expect(1, WRONG)
  return finish(unit, event, row, 'code')
}
