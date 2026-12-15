// Finance's step on "Get your theatre ready" (spec 05, core.setup-step): the financial year and VAT, checked once.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, usePoint } from '#kit'
import type { SetupStep } from '../../../core/server/points/setup-step'
import { inContext, setModule } from '../../../../tests/integration/helpers'

const find = async () => (await usePoint<SetupStep>('core.setup-step')).find(s => s.id === 'finance.year-and-vat')?.value
const step = () => inContext(find)
const done = () => inContext(async () => (await find())!.done())
const save = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), key, value, { confirm: true })
  await unit.commit()
})

beforeAll(() => setModule('finance', true))

describe('checking the financial year and VAT', () => {
  it('is optional, and done once either has been saved, whatever was chosen', async () => {
    expect(await step()).toMatchObject({ required: false, to: '/admin/modules/finance?setting=finance.year.starts' })
    expect(await done()).toBe(false)
    await save('finance.year.starts', '08-01')
    expect(await done()).toBe(true)
  })
})
