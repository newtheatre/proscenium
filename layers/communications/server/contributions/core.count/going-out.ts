// Notices scheduled or on their way, for the console home card. Every holder of campaign.read sees them all (S4).
import { first } from '#kit'

export default {
  async value() {
    return (await first<{ n: number }>('SELECT count(*) AS n FROM communications_campaigns WHERE state IN (\'scheduled\', \'preparing\', \'sending\')'))!.n
  },
}
