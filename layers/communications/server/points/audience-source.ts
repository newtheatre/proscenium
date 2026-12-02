// Contract for communications.audience-source (part 4, COM-19): a way of choosing people that
// another module understands. A resolver is a read: subjects only, never a name or an address.

export type AudienceSide = 'audience' | 'members'

/** One person a source chooses: an account, or an address that subscribed without one. */
export type AudienceSubject = { accountId: string } | { email: string }

/**
 * A parameter the composer asks for: a record of a type, a number in a range, an ability chosen from
 * the site's, or a code. `label` is the i18n key the composer names it by, in the contributing module.
 */
export type AudienceParameter
  = | { kind: 'record', type: string, optional?: boolean, label?: string }
    | { kind: 'number', min: number, max: number, optional?: boolean, label?: string }
    | { kind: 'ability', optional?: boolean, label?: string }
    | { kind: 'code', optional?: boolean, label?: string }

export type AudienceParams = Record<string, string | number | undefined>

export interface AudiencePage { subjects: AudienceSubject[], next: string | null }

export interface AudienceSource {
  /** The i18n key of the source's name, such as `box-office.audience.ticket-holders`. */
  label: string
  side: AudienceSide
  /** For a source whose side is its record's, such as a list's subscribers: the side those parameters choose. */
  sideOf?: (params: AudienceParams) => Promise<AudienceSide>
  parameters: Record<string, AudienceParameter>
  /** Being chosen is itself a reason to be told something; only such a source can receive a notice. */
  notices: boolean
  /** The ability a person needs to use the source, checked on the record named by `abilityOn` where given. */
  ability: string
  abilityOn?: string
  count: (params: AudienceParams) => Promise<number>
  /** A page at a time, stable for the length of a snapshot; `cursor` is null for the first page. */
  page: (params: AudienceParams, cursor: string | null) => Promise<AudiencePage>
  /** Whether one account is among those chosen (My account's automatic lists); without it, Communications pages through. */
  includes?: (params: AudienceParams, accountId: string) => Promise<boolean>
}
