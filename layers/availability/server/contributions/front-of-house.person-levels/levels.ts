// To front-of-house.person-levels (FH-48): the levels() read, for people the viewer may plan for (A7),
// without reasons, which the rota never shows.
import type { Actor } from '#kit'
import { levels } from '../../reading'

export default {
  async levels(accountIds: string[], from: number, to: number, viewer: Actor) {
    const { blocks, hidden } = await levels({ accountIds }, from, to, viewer)
    return { blocks: blocks.map(({ accountId, from, to, level }) => ({ accountId, from, to, level })), hidden }
  },
}
