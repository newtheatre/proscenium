// The catalogues and their lookup. Every string a person reads goes through t() (useT), which is
// `translate` here. One catalogue per language per module, merged here: `<module>.<area>.<name>`.
// A module's catalogue is i18n/en-GB.json plus any parts in i18n/en-GB/, as the conformance check
// reads it. British English is the source language.
import { shallowReactive } from 'vue'

// Filled by plugins/catalogues.server.ts and .client.ts: a browser holds only what its pages need.
// Reactive, so words fetched after a render replace their keys.
const messages = shallowReactive<Record<string, string>>({})

let onLookup: ((module: string) => void) | undefined

/** Tells the server render which module each key it looks up belongs to. */
export function watchLookups(watch: (module: string) => void): void {
  onLookup = watch
}

/** Adds catalogues: the plugins' and the unit tests' (module folders), and the browser tests' fixture module. */
export function addMessages(catalogue: Record<string, string>): void {
  Object.assign(messages, catalogue)
}

export type Params = Record<string, string | number>

export function translate(key: string, params: Params = {}): string {
  if (import.meta.server) onLookup?.(key.slice(0, key.indexOf('.')))
  let text = messages[key]
  if (typeof params.count === 'number') text = messages[`${key}.${params.count === 1 ? 'one' : 'other'}`] ?? text
  if (text === undefined) return key
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`))
}

/** Whether a catalogue has this key, so a server's refusal text can be told from a key. */
export function hasMessage(key: string): boolean {
  return key in messages
}
