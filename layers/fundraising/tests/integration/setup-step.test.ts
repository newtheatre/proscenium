// Fundraising's step on "Get your theatre ready" (spec 05, core.setup-step): Gift Aid, which is optional.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSettings, createUnit, usePoint } from '#kit'
import type { SetupStep } from '../../../core/server/points/setup-step'
import { inContext, setModule } from '../../../../tests/integration/helpers'

const find = async () => (await usePoint<SetupStep>('core.setup-step')).find(s => s.id === 'fundraising.gift-aid')?.value
const step = () => inContext(find)
const done = () => inContext(async () => (await find())!.done())

beforeAll(async () => {
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
})

describe('setting up Gift Aid', () => {
  it('is optional, and done once Gift Aid is switched on', async () => {
    expect(await step()).toMatchObject({ required: false, to: '/admin/modules/fundraising?setting=fundraising.gift-aid.enabled' })
    expect(await done()).toBe(false)
    await inContext(async () => {
      const unit = createUnit()
      await changeSettings(unit.view(), [
        { key: 'fundraising.gift-aid.charity-name', value: 'The New Theatre' },
        { key: 'fundraising.gift-aid.hmrc-reference', value: 'AB12345' },
        { key: 'fundraising.gift-aid.enabled', value: true },
      ], { confirm: true })
      await unit.commit()
    })
    expect(await done()).toBe(true)
  })
})
