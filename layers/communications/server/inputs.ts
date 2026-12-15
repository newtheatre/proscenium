// Request bodies for Communications' routes, checked before anything is read (part 4).
import { z } from 'zod'
import { BASES, JOIN_MODES, LIST_KEY, NOTICE_REASONS, SIDES } from '../shared/codes'
import { BODY_MAX, SUBJECT_MAX } from '../shared/content'

const NAME_MAX = 80 // not-policy: as the table's CHECK
const DESCRIPTION_MAX = 300 // not-policy: as the table's CHECK
const WORDING_MAX = 400 // not-policy: as the table's CHECK
const KEY_MAX = 60 // not-policy: a key short enough to type into a page's markup

const listFields = {
  name: z.string().trim().min(1).max(NAME_MAX),
  description: z.string().trim().max(DESCRIPTION_MAX).nullable().default(null),
  doubleOptIn: z.boolean().nullable().default(null),
  offerAtSignup: z.boolean().default(false),
}

export const listInput = z.object({
  key: z.string().trim().min(1).max(KEY_MAX).regex(LIST_KEY),
  side: z.enum(SIDES),
  joinMode: z.enum(JOIN_MODES),
  basis: z.enum(BASES).default('consent'),
  sourceKey: z.string().min(1).nullable().default(null),
  sourceParams: z.record(z.string(), z.union([z.string(), z.number()])).nullable().default(null),
  ...listFields,
})
export type ListInput = z.infer<typeof listInput>

export const listChangeInput = z.object({ ...listFields, basis: z.enum(BASES).optional(), side: z.enum(SIDES).optional() })
export type ListChangeInput = z.infer<typeof listChangeInput>

const LOCALE_MAX = 10 // not-policy: a BCP 47 tag such as en-GB or pt-BR

export const wordingInput = z.object({ locale: z.string().min(2).max(LOCALE_MAX).default('en-GB'), text: z.string().trim().min(1).max(WORDING_MAX) })

const TOKEN_MAX = 300 // not-policy: longer than any link token or signed manage token
const SIGNUP_LISTS_MAX = 10 // not-policy: lists one sign-up box may name
const PREFERENCE_CHANGES_MAX = 50 // not-policy: more lists than one side ever offers
const EMAIL_MAX = 254 // not-policy: the longest address RFC 5321 allows
const ID_MAX = 40 // not-policy: longer than any row id

export const tokenInput = z.object({ token: z.string().min(1).max(TOKEN_MAX) }).strict()

export const signupInput = z.object({
  email: z.email().max(EMAIL_MAX).optional(),
  lists: z.array(z.string().trim().min(1).max(KEY_MAX)).min(1).max(SIGNUP_LISTS_MAX),
  locale: z.string().min(2).max(LOCALE_MAX).default('en-GB'),
})
export type SignupInput = z.infer<typeof signupInput>

export const preferencesInput = z.object({ changes: z.array(z.object({ listId: z.string().min(1).max(ID_MAX), on: z.boolean() })).max(PREFERENCE_CHANGES_MAX) }).strict()

export const mineInput = z.object({ on: z.boolean(), locale: z.string().min(2).max(LOCALE_MAX).default('en-GB') }).strict()

const STATEMENT_MAX = 500 // not-policy: as the consent record's CHECK

export const imageInput = z.object({ fileId: z.string().min(1).max(ID_MAX) }).strict()

export const subscriberInput = z.object({ accountId: z.string().min(1).max(ID_MAX), statement: z.string().trim().max(STATEMENT_MAX).nullable().default(null) }).strict()

const CAMPAIGN_NAME_MAX = 120 // not-policy: as the table's CHECK
const PARAMS_MAX = 10 // not-policy: more parameters than any source takes

/** S5's first step: one audience source that allows notices, with its record, and why. */
export const noticeInput = z.object({
  name: z.string().trim().min(1).max(CAMPAIGN_NAME_MAX),
  source: z.string().min(1).max(KEY_MAX),
  params: z.record(z.string().max(KEY_MAX), z.union([z.string().max(ID_MAX), z.number().int()])).refine(p => Object.keys(p).length <= PARAMS_MAX).default({}),
  reason: z.enum(NOTICE_REASONS),
}).strict()
export type NoticeInput = z.infer<typeof noticeInput>

/** A draft's words. Each field left out stays as it is. */
export const campaignChangeInput = z.object({
  name: z.string().trim().min(1).max(CAMPAIGN_NAME_MAX).optional(),
  subject: z.string().trim().max(SUBJECT_MAX).nullable().optional(),
  preheader: z.string().trim().max(SUBJECT_MAX).nullable().optional(),
  body: z.string().max(BODY_MAX).nullable().optional(),
  reason: z.enum(NOTICE_REASONS).optional(),
}).strict()
export type CampaignChangeInput = z.infer<typeof campaignChangeInput>

/** Send now, or at a time; a notice's sender ticks that it promotes nothing (S5). */
export const scheduleInput = z.object({ at: z.number().int().positive().nullable().default(null), confirmed: z.literal(true) }).strict()

/** The words as typed in the editor, for the preview. */
export const previewInput = z.object({
  subject: z.string().max(SUBJECT_MAX).default(''),
  preheader: z.string().max(SUBJECT_MAX).default(''),
  body: z.string().max(BODY_MAX).default(''),
  campaignId: z.string().max(ID_MAX).nullable().default(null),
}).strict()
