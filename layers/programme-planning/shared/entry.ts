// Screen 6's read of one entry.
import type { EntryKind, EntryShape, EntryState, NEED_LEVELS, PersonRole, PlanState, RIGHTS, WINDOW_KINDS } from './plans'

export type WindowKind = typeof WINDOW_KINDS[number]
export type NeedLevel = typeof NEED_LEVELS[number]

export interface EntryDetail {
  entry: {
    id: string
    planId: string
    seasonSlug: string
    seasonName: string
    title: string
    kind: EntryKind
    shape: EntryShape
    state: EntryState
    source: string
    productionId: string | null
    minutes: number | null
    getInMinutes: number
    getOutMinutes: number
    performancesWanted: number
    rightsStatus: typeof RIGHTS[number]
    staffNote: string | null
    /** Whoever put it forward through the call, or null for one added by hand. */
    applicantName: string | null
    /** Where a call's entry is in its form's stages (PP-36); null for one added by hand. */
    stageName: string | null
    stageKind: string | null
  }
  windows: { id: string, kind: WindowKind, startsAt: number, endsAt: number }[]
  needs: { termId: string, label: string, level: NeedLevel }[]
  /** The offered slots the proposer chose, first choice first (PP-17). */
  choices: { id: string, label: string, space: string }[]
  /** Its contacts, told about its slots while `told`, and members (N2, W7). */
  people: { accountId: string, name: string | null, role: PersonRole, told: boolean }[]
  /** Its placements and pencils, soonest first; a pencil's state is its option, such as `option-2`. */
  placed: { kind: 'placement' | 'pencil', id: string, space: string, startsAt: number, endsAt: number, state: string }[]
  /** Its own collections, and its production's once it has one. */
  collections: { id: string, label: string }[]
  plan: { version: number, state: PlanState }
  may: { manage: boolean, decide: boolean }
  needOptions: { id: string, label: string }[]
  /** Empty once its production owns its collections. */
  collectionOptions: { id: string, label: string }[]
}
