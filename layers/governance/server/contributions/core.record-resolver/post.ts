// A post's name, with its body when two bodies share a post name, and its page on the console.
import { all, first } from '#kit'

const SELECT = 'SELECT p.id, p.name || \' (\' || b.name || \')\' AS title FROM governance_posts p JOIN governance_bodies b ON b.id = p.body_id'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string }>(`${SELECT} WHERE p.id = ?`, id)
    return row ? { title: row.title, to: `/console/governance/posts/${id}` } : null
  },
  async choices(limit: number) {
    return all<{ id: string, title: string }>(`${SELECT} WHERE p.archived_at IS NULL ORDER BY b.sort_order, p.sort_order, lower(p.name) LIMIT ?`, limit)
  },
}
