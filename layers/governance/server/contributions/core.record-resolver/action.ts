// An action reads as its body's action, never its words (personal free text); its parent is the body.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ bodyId: string, name: string }>('SELECT x.body_id AS bodyId, b.name FROM governance_actions x JOIN governance_bodies b ON b.id = x.body_id WHERE x.id = ?', id)
    return row ? { title: `${row.name} action`, to: '/console/governance/actions', parent: { type: 'governance.body', id: row.bodyId } } : null
  },
}
