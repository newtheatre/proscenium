// Setup ("Who runs your theatre"): done once a body that is not archived has a post that is not archived.
import { first } from '#kit'

export default {
  to: '/console/governance',
  required: false,
  order: 95, // not-policy: its place on the checklist
  done: async () => !!await first('SELECT 1 AS one FROM governance_posts p JOIN governance_bodies b ON b.id = p.body_id WHERE p.archived_at IS NULL AND b.archived_at IS NULL LIMIT 1'),
}
