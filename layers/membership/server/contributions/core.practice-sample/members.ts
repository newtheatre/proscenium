// Sample set membership.members (Practice mode, part 4): the first three practice people hold a
// current membership of every scheme the theatre has open, started today and welcomed by nobody,
// so a member price at the desk has someone whose card to check.
import { definePracticeSample, localDate } from '#kit'
import { listSchemes } from '../../schemes'
import { writeActive } from '../../memberships'

export default definePracticeSample({
  after: ['core.people'],
  async seed(unit, { results, startedAt, staffId }) {
    const people = [results.person1, results.person2, results.person3].filter((id): id is string => !!id)
    const schemes = await listSchemes(['open'])
    if (!people.length || !schemes.length) return undefined
    const startsOn = await localDate(startedAt)
    for (const scheme of schemes) {
      for (const accountId of people) await writeActive(unit, { scheme, accountId, origin: 'added', lengthOptionId: null, count: 1, startsOn, addedBy: staffId, welcome: false })
    }
    return { member: people[0]! }
  },
})
