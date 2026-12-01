export type Role = 'exec' | 'venue-manager' | 'venue-tech' | 'steward' | 'tech' | 'streaming' | 'photography' | 'catering' | 'liaison' | 'welfare' | 'performer' | 'audience'

export interface Person {
  key: string
  name: string
  email: string
  role: Role
  /** The venue a venue team member or most stewards belong to. */
  venue?: string
  company?: string
  /** Categories the person prefers, for audience choices. */
  likes: string[]
  /** 0 to 1: how likely they are to reserve rather than walk in. */
  planner: number
  /** 0 to 1: chance a reservation of theirs becomes a no-show. */
  flake: number
  under18?: boolean
  accessNeeds?: 'companion' | 'aisle' | 'step-free'
  /** Crew who drop out after sign-up without saying so. */
  silentDropout?: boolean
  /** Also performs, so the rota must not clash with their slot. */
  alsoPerforms?: string
}

export interface Session {
  ref: string
  title: string
  category: string
  venue: string
  start: string | null
  minutes: number
  company: string | null
  summary: string | null
  warnings: string | null
}
