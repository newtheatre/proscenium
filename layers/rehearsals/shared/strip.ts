// The planner's unavailable strip (P1; rule F2): a person busy over a day's usual call time, worded
// against it: out for all of it, late until a time, leaving at one, or away between two.
export type StripWord = 'out' | 'late' | 'leaves' | 'away'
export interface StripPerson { accountId: string, name: string, word: StripWord, from: number | null, until: number | null }
export interface StripWeek { days: { day: string, people: StripPerson[] }[], hidden: number }
