// The command palette's searches (core.search-source): products and stock items by name, a bar sale by
// its reference. Each answers ids for its record resolver, newest or alphabetical first.
import type { RequestEvent } from 'nuxt/server'
import { getQuery } from 'nuxt/server'
import { all } from '#kit'

const MOST = 20 // not-policy: one page of palette results
const LEAST = 2 // not-policy: two letters before a search, as the palette sends

const typed = (event: RequestEvent) => String(getQuery(event).q ?? '').slice(0, 120).trim() // not-policy: shape bound
const like = (q: string) => q.replace(/[\\%_]/g, m => `\\${m}`)

/** Active products, or stock items, whose name holds the words typed. */
export async function byName(event: RequestEvent, table: 'bar_products' | 'bar_stock_items'): Promise<{ ids: string[] }> {
  const q = typed(event).toLowerCase()
  if (q.length < LEAST) return { ids: [] }
  const rows = await all<{ id: string }>(`SELECT id FROM ${table} WHERE lower(name) LIKE ?1 ESCAPE '\\' ORDER BY active DESC, lower(name), id LIMIT ${MOST}`, `%${like(q)}%`)
  return { ids: rows.map(r => r.id) }
}

/** Bar sales whose reference starts with what was typed, newest first. */
export async function byReference(event: RequestEvent): Promise<{ ids: string[] }> {
  const q = typed(event).toUpperCase()
  if (q.length < LEAST) return { ids: [] }
  const rows = await all<{ id: string }>(`SELECT id FROM bar_sales WHERE reference LIKE ?1 ESCAPE '\\' ORDER BY created_at DESC, id LIMIT ${MOST}`, `${like(q)}%`)
  return { ids: rows.map(r => r.id) }
}
