// Erasure: someone else's inbox message or notification that names the person keeps its words, with
// the name and addresses replaced (docs/kit/README.md, "The erasure scan").
import { all, wordsFrom } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { ErasureHandler } from '../../points/erasure-handler'
import { redactJson, redactor } from '../../identity/mentions'
import en from '../../../i18n/en-GB.json'

const t = wordsFrom(en)
const TITLE_MAX = 120 // not-policy: core_inbox_items_title
const BODY_MAX = 500 // not-policy: core_inbox_items_body

const MATCH = (column: string) => `EXISTS (SELECT 1 FROM json_each(?1) n WHERE instr(lower(${column}), lower(n.value)) > 0)`

export default {
  async erase(unit, subject) {
    // Every name in the scope: an account merged away keeps its own until the undo window closes.
    const names = subject.accountId ? (await all<{ name: string | null }>(`SELECT name FROM core_accounts WHERE id IN (${accountScopeSql('?1')}) AND anonymised_at IS NULL`, subject.accountId)).map(r => r.name?.trim()) : []
    // Every address on the account, verified or not: in someone else's message it can only point to them.
    const typed = subject.accountId ? (await all<{ address: string }>(`SELECT address FROM core_account_emails WHERE account_id IN (${accountScopeSql('?1')})`, subject.accountId)).map(r => r.address) : []
    const needles = [...new Set([...names, ...subject.emails, ...typed].filter((n): n is string => !!n))]
    if (!needles.length) return
    const redact = redactor(needles, t('core.erasure.named-elsewhere'))
    const list = JSON.stringify(needles)

    const items = await all<{ id: string, title: string, body: string | null }>(`SELECT id, title, body FROM core_inbox_items WHERE ${MATCH('title')} OR ${MATCH('coalesce(body, \'\')')}`, list)
    const changedItems = items.map(i => ({ id: i.id, title: redact(i.title).slice(0, TITLE_MAX), body: i.body === null ? null : redact(i.body).slice(0, BODY_MAX) }))
      .filter((i, n) => i.title !== items[n]!.title || i.body !== items[n]!.body)
    if (changedItems.length) {
      unit.add({
        sql: `UPDATE core_inbox_items SET title = (SELECT value ->> '$.title' FROM json_each(?1) WHERE value ->> '$.id' = core_inbox_items.id),
          body = (SELECT value ->> '$.body' FROM json_each(?1) WHERE value ->> '$.id' = core_inbox_items.id)
          WHERE id IN (SELECT value ->> '$.id' FROM json_each(?1))`,
        params: [JSON.stringify(changedItems)],
      })
    }

    const notes = await all<{ id: string, payload: string }>(`SELECT id, payload FROM core_notifications WHERE payload IS NOT NULL AND ${MATCH('payload')}`, list)
    const changedNotes = notes.map(n => ({ id: n.id, payload: JSON.stringify(redactJson(JSON.parse(n.payload), redact)) })).filter((n, i) => n.payload !== notes[i]!.payload)
    if (changedNotes.length) {
      unit.add({
        sql: `UPDATE core_notifications SET payload = (SELECT value ->> '$.payload' FROM json_each(?1) WHERE value ->> '$.id' = core_notifications.id)
          WHERE id IN (SELECT value ->> '$.id' FROM json_each(?1))`,
        params: [JSON.stringify(changedNotes)],
      })
    }
  },
} satisfies ErasureHandler
