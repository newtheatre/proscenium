// What the Lists screens are sent (S6, S7): the shapes the list routes answer.
import type { Basis, JoinMode, Side } from './codes'

export interface ListCounts { pending: number, subscribed: number, unsubscribed: number }

export interface ListSummary {
  id: string
  key: string
  name: string
  description: string | null
  side: Side
  joinMode: JoinMode
  basis: Basis
  state: 'active' | 'archived'
  counts: ListCounts
}

export interface ListDetail extends ListSummary {
  sourceKey: string | null
  doubleOptIn: boolean | null
  offerAtSignup: boolean
}

export interface Wording { id: string, locale: string, version: number, text: string, createdAt: number }

export interface ListPage { list: ListDetail, locked: boolean, canManage: boolean, wordings: Wording[] }

/** A source's parameter, as the picker draws it. */
export type SourceParameter
  = | { kind: 'record', type: string, optional?: boolean }
    | { kind: 'number', min: number, max: number, optional?: boolean }
    | { kind: 'code', optional?: boolean }

export interface SourceOption { key: string, label: string, side: Side | null, parameters: Record<string, SourceParameter>, notices: boolean }

/** The bases a list may have (part 3): an open audience list is always consent-based; existing-customer comes with mailings. */
export function basesFor(side: Side): Basis[] {
  return side === 'members' ? ['consent', 'membership'] : ['consent']
}
