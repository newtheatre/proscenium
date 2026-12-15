// A term reads as its post and first day, with the post's page; it names no person.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ name: string, postId: string, startsOn: string }>(
      'SELECT p.name, p.id AS postId, t.starts_on AS startsOn FROM governance_terms t JOIN governance_posts p ON p.id = t.post_id WHERE t.id = ?', id)
    return row ? { title: `${row.name} from ${row.startsOn}`, to: `/console/governance/posts/${row.postId}` } : null
  },
}
