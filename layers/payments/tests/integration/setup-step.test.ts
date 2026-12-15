// Payments' step on "Get your theatre ready" (spec 05, core.setup-step): a live way to take money.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId, usePoint } from '#kit'
import type { SetupStep } from '../../../core/server/points/setup-step'
import { env, inContext, setModule } from '../../../../tests/integration/helpers'

const add = (mode: 'live' | 'test', active: number) => env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'attested-card', 'Card machine', '[\"desk\"]', ?, ?, 1, 1)").bind(newId('ppa'), mode, active).run()
const find = async () => (await usePoint<SetupStep>('core.setup-step')).find(s => s.id === 'payments.first-provider')?.value
const step = () => inContext(find)
const done = () => inContext(async () => (await find())!.done())

beforeAll(async () => {
  for (const id of ['finance', 'payments']) await setModule(id, true)
})

describe('adding a way to take payments', () => {
  it('is a required step, not done by a test-mode account or one out of use, done by a live one', async () => {
    expect(await step()).toMatchObject({ required: true, to: '/admin/modules/payments/providers' })
    expect(await done()).toBe(false)
    await add('test', 1)
    await add('live', 0)
    expect(await done()).toBe(false)
    await add('live', 1)
    expect(await done()).toBe(true)
  })
})
