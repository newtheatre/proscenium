// C-31: a theatre's own wording for a notification type. A draft is edited in place; publishing
// copies it into a new version, and going back to the shipped wording is a version too (part 3).
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { all, first, isEnabled, newId, nowMs, refuse, siteUrl, useContext, useSetting } from '#kit'
import { useRegistry } from '#kit/registry'
import type { UnitView } from '#kit'
import { RESERVED, variablesIn, type VariableKind } from './render'
import type { NotificationType } from './send'

export interface Words { subject: string, body: string, action?: string }

export const wordsInput = z.object({
  subject: z.string().trim().min(1).max(200), // not-policy: the table's limits on a message's parts
  body: z.string().trim().min(1).max(10_000), // not-policy: as above
  action: z.string().trim().min(1).max(60).optional(), // not-policy: as above
}).strict()

export interface TemplateVersion { id: string, version: number, useShipped: boolean, subject: string | null, body: string | null, action: string | null, publishedBy: string | null, createdAt: number }

const CHANGED = { code: 'core.template.changed', reason: 'Someone published this message while you were editing it.', remedy: 'Reload the page and try again.' }

/** The variables wording names that its type does not declare; core's own are always allowed. */
export function undeclared(words: Words, declared: Record<string, VariableKind>): string[] {
  const named = new Set([words.subject, words.body, words.action ?? ''].flatMap(variablesIn))
  return [...named].filter(name => !(name in declared) && !(RESERVED as readonly string[]).includes(name))
}

/** The theatre's language where the type is written in it, else en-GB: the locale its messages are sent in. */
async function editedLocale(type: NotificationType): Promise<string> {
  const language = await useSetting('core.locale.language') as string | null
  return language && type.wording?.[language] ? language : 'en-GB'
}

/** A type whose shipped wording a theatre may replace: every declared type, except one whose words a person writes each time (N1). */
export async function editableType(typeKey: string): Promise<{ type: NotificationType, module: string, locale: string }> {
  return await findEditable(typeKey) ?? refuse('core.template.not-found', 'There is no such message type, or its words are written by a person each time.', { status: 404 })
}

async function findEditable(typeKey: string): Promise<{ type: NotificationType, module: string, locale: string } | null> {
  for (const entry of useRegistry().modules.values()) {
    const found = (entry.manifest.contributes?.['core.notification-type'] as NotificationType[] | undefined)?.find(t => t.id === typeKey)
    if (found && found.wording) return { type: found, module: entry.manifest.id, locale: await editedLocale(found) }
  }
  return null
}

export interface MessageTypeView { id: string, module: string, category: NotificationType['category'], side: NotificationType['side'], channels: NotificationType['channels'], subject: string, own: boolean, draft: boolean }

/** Every editable type of a module that is on, with whether the theatre's own words are in use. */
export async function messageTypes(): Promise<MessageTypeView[]> {
  const types: { type: NotificationType, module: string, locale: string }[] = []
  for (const entry of useRegistry().modules.values()) {
    if (!await isEnabled(entry.manifest.id)) continue
    for (const type of (entry.manifest.contributes?.['core.notification-type'] as NotificationType[] | undefined) ?? []) if (type.wording) types.push({ type, module: entry.manifest.id, locale: await editedLocale(type) })
  }
  const own = new Map((await all<{ key: string, subject: string }>(`SELECT t.type_key || ' ' || t.locale AS key, t.subject FROM core_notification_templates t
    WHERE t.use_shipped = 0 AND t.version = (SELECT max(version) FROM core_notification_templates WHERE type_key = t.type_key AND locale = t.locale)`)).map(r => [r.key, r.subject]))
  const drafts = new Set((await all<{ key: string }>('SELECT type_key || \' \' || locale AS key FROM core_notification_template_drafts')).map(r => r.key))
  return types.map(({ type, module, locale }) => {
    const key = `${type.id} ${locale}`
    return { id: type.id, module, category: type.category, side: type.side, channels: type.channels, subject: own.get(key) ?? type.wording![locale]!.subject, own: own.has(key), draft: drafts.has(key) }
  })
}

/** The version in use for a type and locale, or null for the shipped wording. */
export async function templateInUse(typeKey: string, locale: string): Promise<TemplateVersion | null> {
  const row = await first<TemplateVersion>(`SELECT id, version, use_shipped AS useShipped, subject, body, action, published_by AS publishedBy, created_at AS createdAt
    FROM core_notification_templates WHERE type_key = ? AND locale = ? ORDER BY version DESC LIMIT 1`, typeKey, locale)
  return row && !row.useShipped ? { ...row, useShipped: false } : null
}

/** What the editor shows: the shipped words, the draft, and every published version, newest first. */
export async function templateFor(typeKey: string) {
  const { type, module, locale } = await editableType(typeKey)
  const shipped = type.wording![locale]!
  const draft = await first<Words & { updatedAt: number }>('SELECT subject, body, action, updated_at AS updatedAt FROM core_notification_template_drafts WHERE type_key = ? AND locale = ?', typeKey, locale)
  const versions = (await all<TemplateVersion>(`SELECT id, version, use_shipped AS useShipped, subject, body, action, published_by AS publishedBy, created_at AS createdAt
    FROM core_notification_templates WHERE type_key = ? AND locale = ? ORDER BY version DESC`, typeKey, locale)).map(v => ({ ...v, useShipped: !!v.useShipped }))
  const inUse = versions[0] && !versions[0].useShipped ? versions[0] : null
  return {
    id: type.id,
    module,
    category: type.category,
    side: type.side,
    channels: type.channels,
    variables: type.variables,
    locale,
    shipped,
    draft: draft ? { subject: draft.subject, body: draft.body, action: draft.action ?? undefined, updatedAt: draft.updatedAt } : null,
    inUse: inUse ? { subject: inUse.subject!, body: inUse.body!, action: inUse.action ?? undefined } : null,
    versions,
  }
}

export type TemplateView = Awaited<ReturnType<typeof templateFor>>

function checkWords(type: NotificationType, words: Words) {
  const unknown = undeclared(words, type.variables)
  if (unknown.length) refuse('core.template.unknown-variable', `This message has no ${unknown.map(n => `{{ ${n} }}`).join(', ')} to fill in.`, { status: 422, remedy: 'Use only the variables listed beside the editor.', fields: { body: unknown.join(', ') } })
}

/** Saves the draft, refusing a variable the type does not declare (C-31). */
export async function saveDraft(unit: UnitView, typeKey: string, words: Words): Promise<void> {
  const { type, locale } = await editableType(typeKey)
  checkWords(type, words)
  unit.add(sql`INSERT INTO core_notification_template_drafts (id, type_key, locale, subject, body, action, updated_by, updated_at)
    VALUES (${newId('ntd')}, ${typeKey}, ${locale}, ${words.subject}, ${words.body}, ${words.action ?? null}, ${useContext().actor.accountId ?? null}, ${nowMs()})
    ON CONFLICT (type_key, locale) DO UPDATE SET subject = excluded.subject, body = excluded.body, action = excluded.action, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
}

async function nextVersion(typeKey: string, locale: string): Promise<number> {
  const row = await first<{ last: number | null }>('SELECT max(version) AS last FROM core_notification_templates WHERE type_key = ? AND locale = ?', typeKey, locale)
  return (row?.last ?? 0) + 1
}

/** Publishes the draft as the next version and clears it; a version written meanwhile refuses. */
export async function publishDraft(unit: UnitView, typeKey: string): Promise<{ id: string, version: number }> {
  const { type, locale } = await editableType(typeKey)
  const draft = await first<Words>('SELECT subject, body, action FROM core_notification_template_drafts WHERE type_key = ? AND locale = ?', typeKey, locale)
  if (!draft) return refuse('core.template.no-draft', 'There is no draft to publish.', { status: 409, remedy: 'Save a draft first.' })
  checkWords(type, { ...draft, action: draft.action ?? undefined })
  const version = await nextVersion(typeKey, locale)
  const id = newId('ntt')
  unit.add(sql`INSERT INTO core_notification_templates (id, type_key, locale, version, use_shipped, subject, body, action, published_by, created_at)
    SELECT ${id}, type_key, locale, ${version}, 0, subject, body, action, ${useContext().actor.accountId ?? null}, ${nowMs()} FROM core_notification_template_drafts
    WHERE type_key = ${typeKey} AND locale = ${locale} AND NOT EXISTS (SELECT 1 FROM core_notification_templates WHERE type_key = ${typeKey} AND locale = ${locale} AND version >= ${version})`).expect(1, CHANGED)
  unit.add(sql`DELETE FROM core_notification_template_drafts WHERE type_key = ${typeKey} AND locale = ${locale}`)
  unit.audit({ action: 'create', record: ['core.template', id], detail: { type: typeKey, locale, version, shipped: false } })
  return { id, version }
}

/** Goes back to the shipped wording with a new version, so the log keeps what was sent before. */
export async function useShipped(unit: UnitView, typeKey: string): Promise<{ id: string, version: number }> {
  const { locale } = await editableType(typeKey)
  const version = await nextVersion(typeKey, locale)
  const id = newId('ntt')
  unit.add(sql`INSERT INTO core_notification_templates (id, type_key, locale, version, use_shipped, published_by, created_at)
    SELECT ${id}, ${typeKey}, ${locale}, ${version}, 1, ${useContext().actor.accountId ?? null}, ${nowMs()}
    WHERE NOT EXISTS (SELECT 1 FROM core_notification_templates WHERE type_key = ${typeKey} AND locale = ${locale} AND version >= ${version})`).expect(1, CHANGED)
  unit.audit({ action: 'create', record: ['core.template', id], detail: { type: typeKey, locale, version, shipped: true } })
  return { id, version }
}

/** Throws the draft away; the words in use stay as they are. */
export async function discardDraft(unit: UnitView, typeKey: string): Promise<void> {
  const { locale } = await editableType(typeKey)
  unit.add(sql`DELETE FROM core_notification_template_drafts WHERE type_key = ${typeKey} AND locale = ${locale}`)
}

/** Sample values for the preview: a word in brackets for text, the site's own address for a link. */
export function sampleValues(variables: Record<string, VariableKind>, origin: string): Record<string, string> {
  return Object.fromEntries(Object.entries(variables).map(([name, kind]) => [name, kind === 'text' ? `[${name}]` : `${origin}/`]))
}

/** What a test of a message says: its draft, else the words in use, else the shipped words; null once the type has gone. */
export async function testWords(typeKey: string): Promise<(Words & { values: Record<string, string> }) | null> {
  const found = await findEditable(typeKey)
  if (!found) return null
  const { type, locale } = found
  const draft = await first<Words>('SELECT subject, body FROM core_notification_template_drafts WHERE type_key = ? AND locale = ?', typeKey, locale)
  const inUse = await templateInUse(typeKey, locale)
  const words: Words = draft ?? (inUse ? { subject: inUse.subject!, body: inUse.body! } : type.wording![locale]!)
  const origin = await siteUrl('/').then(url => url.slice(0, -1), () => '')
  return { subject: words.subject, body: words.body, values: sampleValues(type.variables, origin) }
}
