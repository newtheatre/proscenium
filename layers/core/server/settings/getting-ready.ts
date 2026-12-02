// "Get your theatre ready" on Admin's overview: the first things a new theatre does after setup, each
// done or not, with where it is done. Core's eight come first, then each switched-on module's own
// (core.setup-step); an item is done when what it asks for is there, so it stays done however it was done. Email has its own warning card as well, because
// until a domain is verified nothing is sent at all.
import { all, first, log, nowMs, usePoint, useSetting } from '#kit'
import { enabledModules } from '#kit/modules-store'
import { useRegistry } from '#kit/registry'
import { LIVE } from '../identity/grants'
import type { SetupStep } from '../points/setup-step'

export const READY_ITEMS = ['name', 'time-zone', 'contact', 'email', 'branding', 'venue', 'modules', 'staff'] as const
export type ReadyItem = typeof READY_ITEMS[number]

const WHERE: Record<ReadyItem, string> = {
  'name': '/admin/theatre?setting=core.site.name',
  'time-zone': '/admin/theatre?setting=core.locale.time-zone',
  'contact': '/admin/theatre?setting=core.organisation.contact-email',
  'email': '/admin/email',
  'branding': '/admin/branding',
  'venue': '/admin/modules/core/venues',
  'modules': '/admin/modules',
  'staff': '/console/people/grants',
}

/** Whether email can be sent: a sending domain has passed its test message. */
export async function emailVerified(): Promise<boolean> {
  return !!await useSetting('core.notifications.verified-domain')
}

async function done(item: ReadyItem): Promise<boolean> {
  switch (item) {
    case 'name': return !!await useSetting('core.site.name')
    case 'time-zone': return !!await useSetting('core.locale.time-zone')
    case 'contact': return !!await useSetting('core.organisation.contact-email')
    case 'email': return emailVerified()
    case 'branding': return !!await useSetting('core.brand.logo')
    case 'venue': return !!await first('SELECT 1 AS one FROM core_venues WHERE state = \'active\' LIMIT 1')
    case 'modules': {
      const registry = useRegistry()
      // One that setup switches on itself (maintenance mode) is not one the theatre chose.
      return [...await enabledModules()].some(id => id !== 'core' && registry.modules.get(id)?.manifest.switchable !== false && !registry.modules.get(id)?.manifest.onAtSetup)
    }
    case 'staff': {
      // Someone besides the Owner who set the site up holds a role.
      const at = nowMs()
      const holders = await all<{ account_id: string }>(`SELECT DISTINCT g.account_id FROM core_grants g WHERE ${LIVE} LIMIT 2`, at, at)
      return holders.length > 1
    }
  }
}

export interface ReadyStep { id: string, done: boolean, to: string, required: boolean, label: string }

/** A module's step, done or not; a check that fails counts as not done rather than hiding the step. */
async function moduleStep(id: string, step: SetupStep): Promise<ReadyStep> {
  let isDone = false
  try {
    isDone = await step.done()
  }
  catch (error) {
    log.warn('core.setup-step.check-failed', { step: id, error: String((error as Error)?.message ?? error) })
  }
  const [module, ...rest] = id.split('.')
  return { id, done: isDone, to: step.to, required: step.required, label: `${module}.setup-steps.${rest.join('.')}` }
}

export async function gettingReady(): Promise<ReadyStep[]> {
  const out: ReadyStep[] = []
  for (const id of READY_ITEMS) out.push({ id, done: await done(id), to: WHERE[id], required: true, label: `core.getting-ready.items.${id}` })
  for (const { id, value } of await usePoint<SetupStep>('core.setup-step')) out.push(await moduleStep(id, value))
  return out
}
