// What the console's Companies list and a company's record page are sent (part 5), shared by the server and the screens.
import type { CallKind, DepositState, EngagementKind, EngagementState, Receives } from './companies'

export interface CompanyRow {
  id: string
  name: string
  publicName: string | null
  archived: boolean
  live: number
  kinds: EngagementKind[]
  primaryContact: string | null
  lastDate: number | null
}

export interface ContactRow {
  id: string
  accountId: string
  name: string
  email: string | null
  role: string | null
  isPrimary: boolean
  receives: Receives[]
  dayPhone: string | null
  unclaimed: boolean
}

export interface EngagementRow { id: string, title: string, kind: EngagementKind, state: EngagementState, productionId: string | null, lastDate: number | null }

export interface CompanyDetail {
  id: string
  name: string
  publicName: string | null
  legalName: string | null
  registration: string | null
  taxNumber: string | null
  address: string | null
  postcode: string | null
  invoiceEmail: string | null
  website: string | null
  description: string | null
  notes: string | null
  individual: boolean
  archived: boolean
  createdAt: number
  canManage: boolean
  canMerge: boolean
  canOpenEngagement: boolean
  canManageContacts: boolean
  contacts: ContactRow[]
  engagements: EngagementRow[]
}

/** Something a contact owes on an engagement: guests to name (with how many and by when), an agreement to answer, a settlement to agree. */
export interface ToDo { kind: 'name-guests' | 'answer-agreement' | 'add-people' | 'agree-settlement', count: number, due: number | null }

/** One entry under Your engagement's Dates (CO-20): a performance, a call or a hire booking. */
export interface VisitDate { kind: 'performance' | 'call' | 'booking', title: string, place: string | null, startsAt: number, endsAt: number, cancelled: boolean }

/** Your engagement's To do, Dates and, where the theatre allows it, Sales (part 5, CO-20). */
export interface EngagementVisit {
  toDo: ToDo[]
  dates: VisitDate[]
  sales: { sold: number | null, grossMinor: number | null, currency: string } | null
}

export interface MyEngagement {
  id: string
  title: string
  kind: EngagementKind
  state: EngagementState
  companyId: string
  company: string
  firstDate: number | null
  lastDate: number | null
  toDo: ToDo[]
}

export interface EngagementListRow {
  id: string
  title: string
  kind: EngagementKind
  state: EngagementState
  productionId: string | null
  companyId: string
  company: string
  firstDate: number | null
  lastDate: number | null
  waiting: Waiting | null
}

/** What a live engagement waits on: staff answer a query, approve or prepare a settlement; the company names guests or answers terms. */
export type Waiting = 'query' | 'approve' | 'settle' | 'guests' | 'agreement'

export interface EngagementDetail {
  id: string
  title: string
  kind: EngagementKind
  state: EngagementState
  cancelReason: string | null
  currency: string
  productionId: string | null
  production: string | null
  seasonId: string | null
  companyId: string
  company: string
  createdAt: number
  firstDate: number | null
  lastDate: number | null
  canManage: boolean
  history: { id: string, kind: string, fromState: EngagementState | null, toState: EngagementState | null, at: number, actor: string | null }[]
}

/** One version of an engagement's agreement as the screens show it; durations in seconds. */
export interface AgreementVersion {
  id: string
  version: number
  dealType: 'split' | 'guarantee' | 'guarantee-or-split' | 'hire' | 'none'
  companyShareBp: number | null
  shareBasis: 'net-of-fees' | 'gross' | null
  guaranteeMinor: number | null
  hireFeeMinor: number | null
  hireFeeBasis: 'flat' | 'per-performance' | 'per-hour' | null
  depositMinor: number
  guestPlaces: number
  guestNamesDue: number
  settleWithin: number
  clauses: string | null
  state: 'draft' | 'sent' | 'accepted' | 'declined' | 'superseded' | 'withdrawn'
  sentAt: number | null
  createdAt: number
  answer: 'accepted' | 'declined' | null
  answeredAt: number | null
  onPaper: boolean
  responder: string | null
}

/** One call on an engagement's schedule (D1); `space` is the space's name. */
export interface CallRow {
  id: string
  kind: CallKind
  spaceId: string | null
  space: string | null
  startsAt: number
  endsAt: number
  label: string | null
  notes: string | null
}

/** Someone from the company who will be in the building (D3). */
export interface PersonRow { id: string, name: string, role: string | null, under18: boolean }

/** An engagement's calls and people, with what the viewer may change. */
export interface Schedule {
  calls: CallRow[]
  people: PersonRow[]
  spaces: { value: string, label: string }[]
  canManageCalls: boolean
  canManagePeople: boolean
  started: boolean
}

/** A guest named on one performance's places (L2). */
export interface GuestRow { id: string, name: string, places: number, state: 'named' | 'issued' | 'withdrawn' }

/** One performance's guest places for an engagement (L1). */
export interface AllocationRow {
  id: string
  performanceId: string
  startsAt: number
  places: number
  named: number
  state: 'open' | 'closed' | 'released'
  namesDueAt: number
  guests: GuestRow[]
}

/** An engagement's guest places, with what the viewer may do. */
export interface GuestPlaces {
  allocations: AllocationRow[]
  canName: boolean
  canManage: boolean
  issuer: boolean
}

/** One line of a settlement version (S2); a split line keeps the rate and what it was of (S4). */
export interface SettlementLineRow { id: string, kind: string, label: string, amountMinor: number, rateBp: number | null, ofMinor: number | null }

/** A payment recorded against an approved settlement while Invoices is off (M4). */
export interface SettlementPaymentRow { id: string, direction: 'out' | 'in', amountMinor: number, method: string, reference: string | null, createdAt: number }

/** One version of an engagement's settlement as the screens show it. */
export interface SettlementVersion {
  id: string
  version: number
  state: 'draft' | 'proposed' | 'agreed' | 'queried' | 'approved' | 'paid' | 'superseded' | 'void'
  statementAsOf: number
  grossMinor: number
  refundsMinor: number
  feesMinor: number
  basisMinor: number
  balanceMinor: number
  currency: string
  proposedAt: number | null
  answeredAt: number | null
  queryNote: string | null
  preparer: string | null
  /** Its invoice or bill has been issued (S10): with Invoices on, it is then corrected by crediting that. */
  invoiced: boolean
  lines: SettlementLineRow[]
  payments: SettlementPaymentRow[]
  outstandingMinor: number
  /** What is left goes to the company (true) or comes from it (false), counting payments against earlier versions (S10). */
  paysOut: boolean
  /** The approved version this one corrects (S10), if it is a correction. */
  corrects: number | null
  canApprove: boolean
  canRecordPayment: boolean
}

/** CO-35: an engagement's deposit (M2, M3), with what the next step would keep and give back. */
export interface DepositView {
  amountMinor: number
  state: DepositState
  currency: string
  keptMinor: number
  returnMinor: number
  /** A return asked for and not yet made, as Payments has it. */
  returning: { amountMinor: number, state: string } | null
  canTake: boolean
  canReturn: boolean
  canKeep: boolean
  /** Where money taken outside the site can be recorded as arriving. */
  accounts: { id: string, label: string }[]
}

export interface SettlementPage {
  versions: SettlementVersion[]
  canPrepare: boolean
  canAnswer: boolean
  invoicing: boolean
  /** Other modules' notes, such as Budgets' awards (companies.settlement-note): never posted; links for staff only. */
  notes: { label: string, amountMinor: number, currency: string, link: string | null }[]
}

/** What merging one company into another would move (G5). */
export interface MergePreview { engagements: number, contacts: number, ended: number }

/** CO-14: the room bookings a hire is for, as their owner has them now; `inUse` is false while no module offers bookings. */
export interface HireBookingRow { bookingId: string, place: string, title: string, startsAt: number, endsAt: number, state: string }
export interface HireBookings { inUse: boolean, bookings: HireBookingRow[], canManage: boolean }

/** A company's complimentary tickets arrangement for its record tab (part 13). */
export interface CompArrangementView {
  arrangement: {
    reasonTermId: string
    reason: string | null
    places: number
    needsApproval: boolean
    endsOn: string | null
    note: string | null
    endedAt: number | null
    live: boolean
  } | null
  canManage: boolean
  defaults: { places: number, endsOn: string | null }
  /** Whether a selling module gives the tickets; with Box office off nothing can be asked for. */
  issuer: boolean
  asks: CompAsk[]
}

/** A live arrangement ending soon, for the console home card (CT10). */
export interface CompArrangementEnding { companyId: string, name: string, endsOn: string }

export type CompAskState = 'requested' | 'approved' | 'declined' | 'issued' | 'withdrawn'

/** A production on sale the company may ask for, with what it has used of its allowance there. */
export interface CompOffer {
  productionId: string
  title: string
  used: number
  performances: { id: string, startsAt: number, label: string | null }[]
}

/** One ask made for the company, newest first in a list. */
export interface CompAsk {
  requestId: string
  state: CompAskState
  quantity: number
  forName: string
  performanceId: string
  productionId: string
  title: string
  startsAt: number
  reference: string | null
  askedBy: string
  askedById: string
  createdAt: number
  /** Whether the company may still withdraw it or cancel its tickets (CT9). */
  cancellable: boolean
}

/** A company the person may ask complimentary tickets for, on My account (CO-49). */
export interface MyCompTickets { companyId: string, company: string, places: number, needsApproval: boolean, endsOn: string | null }

/** A company's complimentary tickets as its contacts see them (CO-49). */
export interface CompTickets {
  company: string
  places: number
  needsApproval: boolean
  endsOn: string | null
  note: string | null
  issuer: boolean
  offers: (CompOffer & { left: number })[]
  asks: CompAsk[]
}
