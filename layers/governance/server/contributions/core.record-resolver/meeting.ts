// A meeting reads as its title; its parent is the body, so a grant or a fact on the body reaches it.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string, bodyId: string }>('SELECT title, body_id AS bodyId FROM governance_meetings WHERE id = ?', id)
    return row ? { title: row.title, to: `/console/governance/meetings/${id}`, parent: { type: 'governance.body', id: row.bodyId } } : null
  },
}
