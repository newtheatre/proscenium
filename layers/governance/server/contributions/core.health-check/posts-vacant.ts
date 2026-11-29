// GV-20: posts of live bodies with an empty seat today.
import { vacantPosts } from '../../health'

export default {
  async check() {
    const n = await vacantPosts()
    if (!n) return { state: 'ok', sentence: 'Every seat on every post is filled.' }
    return { state: 'warning', sentence: `${n === 1 ? 'One post has' : `${n} posts have`} an empty seat.`, remedy: 'Record a term for each, or reduce its seats.', to: '/console/governance' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
