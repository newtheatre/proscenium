// E5 with F-18: a module switched on hears its own core.module.enabled, so what it makes on being
// switched on (Finance's accounts, Fundraising's general fund) is made from Admin as well as in tests.
// One switched off in the same unit as the event is not called.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit } from '#kit'
import { setModuleEnabled } from '#kit/modules-store'
import { inContext, rows, setModule } from './helpers'

async function switchModule(id: string, on: boolean): Promise<void> {
  await inContext(async () => {
    const unit = createUnit()
    await setModuleEnabled(unit.view(), id, on)
    await unit.commit()
  })
}
const jobs = (name: string, moduleId: string) => rows<{ state: string }>(
  "SELECT j.state FROM core_jobs j JOIN core_events e ON e.id = json_extract(j.payload, '$.eventId') WHERE j.name = ? AND e.name = 'core.module.enabled' AND json_extract(e.payload, '$.moduleId') = ?", name, moduleId)

beforeAll(async () => {
  await setModule('finance', false)
})

describe('switching a module on', () => {
  it('queues the module\'s own listener for its being switched on', async () => {
    await switchModule('finance', true)
    expect(await jobs('finance.create-accounts', 'finance')).toHaveLength(1)
  })

  it('does not call a module switched off for the event of its own switching off', async () => {
    await switchModule('finance', false)
    expect(await rows("SELECT 1 FROM core_jobs WHERE name = 'finance.create-accounts' AND json_extract(payload, '$.eventId') IN (SELECT id FROM core_events WHERE name = 'core.module.disabled')")).toEqual([])
  })
})
