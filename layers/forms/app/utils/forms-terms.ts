// The terms a form is offered on, by its own link or in a place on another module's record (part 17):
// what the sharing and publishing windows edit, what is sent, and what they come to at a moment.

export interface FormsTerms { audience: 'anyone' | 'signed_in', opensAt: number | null, closesAt: number | null, responseCap: number | null, onePerPerson: boolean, taking: boolean }
export interface FormsStoredTerms { audience: 'anyone' | 'signed_in', opensAt: number | null, closesAt: number | null, responseCap: number | null, onePerPerson: boolean, status: 'active' | 'paused' | 'ended' }
/** Where a form is used: a slot's label (a translation key), the record, and the record's name where its source gives one. */
export interface FormsPlace { slot: string, label: string, subject: string, name: string | null }
export type FormsTermsState = 'open' | 'not-yet' | 'paused' | 'closed'

/** What the window starts from: the stored terms, or for a new link anyone, and in a place people signed in. */
export function formsTermsFrom(stored: FormsStoredTerms | null, place: boolean): FormsTerms {
  if (!stored) return { audience: place ? 'signed_in' : 'anyone', opensAt: null, closesAt: null, responseCap: null, onePerPerson: false, taking: true }
  return { audience: stored.audience, opensAt: stored.opensAt, closesAt: stored.closesAt, responseCap: stored.responseCap, onePerPerson: stored.onePerPerson, taking: stored.status === 'active' }
}

/** The body of a PUT to a link or a place. Only a place can be paused from here; a link's own control does that. */
export function formsTermsBody(terms: FormsTerms, place: boolean): Omit<FormsStoredTerms, 'status'> & { status: 'active' | 'paused' } {
  return { audience: terms.audience, opensAt: terms.opensAt, closesAt: terms.closesAt, responseCap: terms.responseCap, onePerPerson: terms.onePerPerson, status: place && !terms.taking ? 'paused' : 'active' }
}

/** What terms come to at `now` for a published form: paused, not open yet, past closing, or open. */
export function formsTermsState(terms: Pick<FormsStoredTerms, 'opensAt' | 'closesAt'> & { status: string }, now: number): FormsTermsState {
  if (terms.status !== 'active') return 'paused'
  if (terms.closesAt !== null && terms.closesAt <= now) return 'closed'
  if (terms.opensAt !== null && terms.opensAt > now) return 'not-yet'
  return 'open'
}

/** The one place whose terms a form's first publish asks: a draft started for a record holds exactly one. Custom fields have none. */
export function formsPlaceToAsk(places: FormsPlace[], input: { first: boolean, record: boolean }): FormsPlace | null {
  if (!input.first || input.record || places.length !== 1) return null
  return places[0]!.subject === '*' ? null : places[0]!
}

/** A place by name: the slot's label, and the record's name after it where there is one. */
export function formsPlaceName(place: Pick<FormsPlace, 'label' | 'name'>, t: (key: string, params?: Record<string, string | number>) => string): string {
  return place.name ? t('forms.screens.places.named', { label: t(place.label), name: place.name }) : t(place.label)
}
