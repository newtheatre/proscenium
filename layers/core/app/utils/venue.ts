// What a venue's page reads (GET /api/core/venues/:id), shared by the page and its parts.
export interface VenueOption { id: string, label: string, icon: string | null, retired: boolean }
export interface VenueSpace { id: string, name: string, kindTermId: string, defaultCapacity: number | null, doorsBeforeMinutes: number | null, runPresetId: string | null, performable: boolean, exclusive: boolean, description: string | null, accessInfo: string | null, managed: boolean, findingIt: string | null, archived: boolean }
export interface Venue {
  id: string
  name: string
  addressLines: string | null
  locality: string | null
  postcode: string | null
  country: string | null
  description: string | null
  accessInfo: string | null
  gettingHere: string | null
  archived: boolean
  spaces: VenueSpace[]
  access: { spaceId: string | null, termId: string, note: string | null }[]
}

/** The page's calls, which its parts share: one route of the venue's, and a change that refreshes and offers Undo. */
export interface VenueCalls {
  base: string
  api: (path: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: object) => Promise<unknown>
  run: <T>(fn: () => Promise<T>, done?: string, undo?: (result: T) => Promise<unknown>) => Promise<boolean>
}
