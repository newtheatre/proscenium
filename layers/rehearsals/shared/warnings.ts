// Warnings on a call (part 3, rules W1 to W7): what a save reports and never refuses on.
export type WarningRule = 'W1' | 'W2' | 'W3' | 'W4' | 'W5' | 'W6' | 'W7'

export interface CallWarning {
  rule: WarningRule
  /** The person it is about; null for the call's own time (W1, W5). */
  accountId: string | null
  /** W2: stated busy, which sets clash, or maybe, which does not. */
  level?: 'busy' | 'maybe'
  /** W3: the kind of commitment as a translation key, never its details. */
  labelKey?: string
  /** W2 and W3: the span it covers. */
  from?: number
  to?: number
  /** W4: the hours the person is called that day, this call included. */
  hours?: number
}
