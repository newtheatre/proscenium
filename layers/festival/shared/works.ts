// An exhibition's works (FE-10, WK-1 to WK-9): the words the console and the public section share.

export const WORK_STATES = ['draft', 'shown', 'withdrawn'] as const
export type WorkState = typeof WORK_STATES[number]
export const SALE_STATES = ['not-for-sale', 'for-sale', 'sold'] as const
export type SaleState = typeof SALE_STATES[number]
export const ENQUIRIES = ['none', 'email'] as const
export const ORDER_BY = ['manual', 'artist', 'title'] as const

/** WK-2 to WK-5: the moves a work may make. */
export const WORK_MOVES: Record<WorkState, WorkState[]> = { draft: ['shown'], shown: ['withdrawn'], withdrawn: ['shown'] }

export interface WorkFields {
  title: string
  artistName: string
  medium: string | null
  dimensions: string | null
  year: number | null
  description: string | null
  location: string | null
  sale: SaleState
  price: number | null
  imageShown: boolean
  imageCredit: string | null
  /** WK-8: the artist's own account, when staff have linked it, for My works and the takedown. */
  artistAccountId: string | null
}

export interface Work extends WorkFields {
  id: string
  state: WorkState
  sort: number
  /** The linked account's name, as the person picker shows it. */
  artistLabel: string | null
  image: { id: string, url: string, altText: string | null } | null
}

export interface ExhibitionSettings {
  worksFrom: number | null
  showPrices: boolean
  enquiries: typeof ENQUIRIES[number]
  enquiriesEmail: string | null
  orderBy: typeof ORDER_BY[number]
}

export interface WorksView { productionId: string, title: string, currency: string, exhibition: (ExhibitionSettings & { id: string }) | null, works: Work[] }

/** P6 and P7: a work as everyone sees it (WK-6, WK-7). */
export interface PublicWork {
  id: string
  title: string
  artistName: string
  medium: string | null
  dimensions: string | null
  year: number | null
  description: string | null
  sale: SaleState
  price: number | null
  image: { url: string, altText: string | null, credit: string | null } | null
}

export interface PublicWorks { currency: string, enquiriesEmail: string | null, works: PublicWork[] }

/** WK-8: what a linked artist may do to their work at once. */
export const TAKE_DOWNS = ['hide-image', 'withdraw'] as const
export type TakeDown = typeof TAKE_DOWNS[number]

/** A2: a work credited to the person asking, with what they may still take down. */
export interface MyWork {
  id: string
  title: string
  productionTitle: string
  state: WorkState
  imageShown: boolean
  hasImage: boolean
}
