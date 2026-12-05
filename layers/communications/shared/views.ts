// What the Lists screens are sent (S6, S7): the shapes the list routes answer.
import type { Basis, JoinMode, Side, SubscriptionState } from './codes'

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

export interface ListPage {
  list: ListDetail
  locked: boolean
  canManage: boolean
  canSeeSubscribers: boolean
  canManageSubscribers: boolean
  canExport: boolean
  wordings: Wording[]
  /** The languages a wording may be in: the site's, and any a wording is in already. */
  languages: string[]
}

/** A source's parameter, as the picker draws it. */
export type SourceParameter
  = | { kind: 'record', type: string, optional?: boolean, label?: string }
    | { kind: 'number', min: number, max: number, optional?: boolean, label?: string }
    | { kind: 'ability', optional?: boolean, label?: string }
    | { kind: 'code', optional?: boolean, label?: string }

export interface SourceOption { key: string, label: string, side: Side | null, parameters: Record<string, SourceParameter>, notices: boolean }

/** The bases a list may have (part 3): an open audience list is always consent-based; existing-customer comes with mailings. */
export function basesFor(side: Side): Basis[] {
  return side === 'members' ? ['consent', 'membership'] : ['consent']
}

/** S15: what a manage link shows. Never a name or an address. */
export interface ManageView {
  list: string
  side: Side
  state: SubscriptionState
}

/** One line on the preferences page. */
export interface PreferenceLine {
  listId: string
  name: string
  description: string | null
  wording: string | null
  on: boolean
}

export interface PreferencesView {
  side: Side
  lists: PreferenceLine[]
}

/** One of the person's lists in My account (S12, S13). */
export interface MyListLine {
  listId: string
  name: string
  description: string | null
  wording: string | null
  state: SubscriptionState | null
  /** False for a staff-only list the person is on: it can be left here, not joined. */
  canJoin: boolean
  /** On because of who they are (an automatic list): the switch opts out and back in. */
  automatic: boolean
}

/** A list joined signed out with an address now verified on the account. */
export interface MyAddressLine {
  subscriptionId: string
  listId: string
  name: string
  address: string
}

export interface MyListsView {
  sides: { side: Side, lists: MyListLine[], addresses: MyAddressLine[] }[]
}

/** One list as the sign-up component shows it. */
export interface SignupList {
  key: string
  name: string
  description: string | null
  side: Side
  wording: string | null
}

/** One row of S8 Subscribers. */
export interface SubscriberRow {
  id: string
  accountId: string | null
  /** The account's name, or for someone who joined signed out, the address. */
  name: string
  byAddress: boolean
  state: SubscriptionState
  source: string
  since: number
}

/** COM-17: what happened to a campaign's recipients. Delivery states are core's. */
export interface CampaignResults {
  handed: number
  excluded: Record<string, number>
  deliveries: Record<string, number>
}

export type CampaignStateCode = 'draft' | 'in-review' | 'scheduled' | 'preparing' | 'sending' | 'paused' | 'sent' | 'cancelled'

/** S2: one campaign as its page shows it. The audience is named in words; counts only, never people. */
export interface CampaignView {
  id: string
  kind: 'mailing' | 'notice'
  side: Side
  name: string
  state: CampaignStateCode
  reason: string | null
  subject: string | null
  preheader: string | null
  body: string | null
  source: { key: string, label: string | null, params: Record<string, string | number | undefined> }
  about: { type: string, id: string, title: string | null } | null
  scheduledFor: number | null
  startedAt: number | null
  finishedAt: number | null
  recipientsTotal: number
  handedCount: number
  excludedCount: number
  problems: string[]
  canSend: boolean
}

/** S4: one notice in the list. */
export interface NoticeLine {
  id: string
  name: string
  state: CampaignStateCode
  reason: string | null
  aboutTitle: string | null
  when: number
  handed: number
}

/** S2's preview: what core would send, and the checks the words fail now. */
export interface NoticePreview { subject: string, html: string, text: string, inbox: string, problems: string[] }

/** COM-21: one way to start a notice from a Messages tab; `startsAt` names a performance. */
export interface NoticeChoice { sourceKey: string, label: string, params: Record<string, string>, startsAt: number | null }
/** What a Messages tab is about: a production (with its performances) or one performance. */
export type NoticesAbout = { production: string } | { performance: string }
export interface RecordMessages { notices: NoticeLine[], canSend: boolean, choices: NoticeChoice[] }
