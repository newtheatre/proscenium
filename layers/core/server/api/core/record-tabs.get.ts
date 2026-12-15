// The tabs other modules add to a record page (UI-12), for the person asking: only those they hold
// the ability for, in order, after the record owner's own. A module that is off adds none. One with
// `within` is drawn as a section of the owner's tab of that id (UI-46); one with `replaces` stands
// in the place of the owner's tab of that id (UI-47).
import { z } from 'zod'
import { can, defineRoute, usePoint, type Actor } from '#kit'
import { abilityList } from '../../../shared/navigation'
import { holds, mayOpen } from '../../interface/navigation'
import { countOf } from '../../interface/counts'

interface Tab { id: string, record: string, ability: string | string[], onRecord?: boolean, component: string, order: number, count?: string, within?: string, replaces?: string }

async function shows(actor: Actor, tab: Tab, id: string | undefined): Promise<boolean> {
  if (!tab.onRecord) return holds(await mayOpen(actor, { ability: tab.ability }))
  for (const ability of id ? abilityList(tab.ability) : []) if (holds(await can(actor, ability as never, [tab.record, id!]))) return true
  return false
}

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
  input: z.object({ record: z.string().max(100), id: z.string().max(100).optional() }), // not-policy: sane lengths for a record type and id
}, async (_event, { input, actor }) => {
  const found: { order: number, tab: { id: string, labelKey: string, component: string, count?: number, within?: string, replaces?: string } }[] = []
  for (const { module, value } of await usePoint<Tab>('core.record-tab')) {
    if (value.record !== input.record || !(await shows(actor, value, input.id))) continue
    const name = value.id.slice(value.id.indexOf('.') + 1)
    found.push({ order: value.order, tab: { id: value.id, labelKey: `${module}.record-tabs.${name}.label`, component: value.component, count: value.count ? await countOf(value.count, actor) : undefined, ...(value.within ? { within: value.within } : {}), ...(value.replaces ? { replaces: value.replaces } : {}) } })
  }
  return { tabs: found.sort((a, b) => a.order - b.order).map(f => f.tab) }
})
