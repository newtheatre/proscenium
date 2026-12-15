// The election a record belongs to, for the facts: undefined for none given (any election), null for a
// record of some other kind (the fact does not hold).
import { first } from '#kit'

const SQL: Record<string, string> = {
  'elections.contest': 'SELECT election_id AS id FROM elections_contests WHERE id = ?',
  'elections.nomination': 'SELECT c.election_id AS id FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id WHERE n.id = ?',
  'elections.result': 'SELECT c.election_id AS id FROM elections_results r JOIN elections_contests c ON c.id = r.contest_id WHERE r.id = ?',
}

export async function electionOf(record?: { type: string, id: string }): Promise<string | null | undefined> {
  if (!record) return undefined
  if (record.type === 'elections.election') return record.id
  const sql = SQL[record.type]
  if (!sql) return null
  return (await first<{ id: string }>(sql, record.id))?.id ?? null
}
