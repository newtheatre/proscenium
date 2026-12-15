// The meeting desk practice's tasks (EL-27 to EL-29): a paper handed over, papers entered, and a show of hands recorded.
import { all, definePracticeChecks } from '#kit'

const any = async (sql: string) => (await all(sql)).length > 0

export default definePracticeChecks({
  'hand-over': () => any('SELECT 1 FROM elections_register WHERE channel = \'in-person\' LIMIT 1'),
  'papers': () => any('SELECT 1 FROM elections_ballots WHERE source = \'paper\' LIMIT 1'),
  'hands': () => any('SELECT 1 FROM elections_tallies LIMIT 1'),
})
