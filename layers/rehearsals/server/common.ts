// Small helpers the Rehearsals server shares: an id list for json_each, a rule's refusal and a duration setting in milliseconds.
import { refuse, useSetting } from '#kit'
import type { SettingKey } from '#kit/registry-types'

export const ids = (list: string[]) => JSON.stringify(list)

/** A refusal under one of part 3's rules, naming the rule, and the field or detail it concerns. */
export const rule = (id: string, reason: string, about: { field?: string, detail?: Record<string, string> } = {}): never =>
  refuse('rehearsals.rule', reason, { status: 422, detail: { rule: id, ...about.detail }, fields: about.field ? { [about.field]: reason } : undefined })

/** A duration setting, stored in seconds, as milliseconds. */
export const settingMs = async (key: SettingKey): Promise<number> => (await useSetting(key) as number) * 1000 // not-policy: seconds to milliseconds
