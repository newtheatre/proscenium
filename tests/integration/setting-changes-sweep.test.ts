// Keeping settings history for core.retention.setting-changes: the daily sweep deletes older rows,
// but never a key's newest, which says where its current value came from.
import { describe, expect, it } from 'vitest'
import { createUnit, newId } from '#kit'
import sweep from '../../layers/core/server/tasks/sweep-setting-changes'
import { env, inContext, rows } from './helpers'

const DAY = 86_400_000
const runSweep = () => inContext(async () => {
  const unit = createUnit()
  await (sweep as unknown as (unit: unknown) => Promise<void>)(unit.view())
  await unit.commit()
}, { kind: 'job' })

async function changeAged(key: string, days: number) {
  const id = newId('sch')
  await env.DB.prepare('INSERT INTO core_setting_changes (id, key, old_value, new_value, at) VALUES (?, ?, NULL, \'1\', ?)').bind(id, key, Date.now() - days * DAY).run()
  return id
}
const kept = async (id: string) => (await rows('SELECT 1 FROM core_setting_changes WHERE id = ?', id)).length === 1

describe('the settings history sweep', () => {
  it('deletes changes older than the retention setting, except each key\'s newest', async () => {
    const superseded = await changeAged('test.sweep.a', 8 * 365)
    const latest = await changeAged('test.sweep.a', 1)
    const onlyChange = await changeAged('test.sweep.b', 8 * 365)
    const withinRetention = await changeAged('test.sweep.c', 2 * 365)
    await changeAged('test.sweep.c', 1)
    await runSweep()
    expect(await kept(superseded)).toBe(false)
    expect(await kept(latest)).toBe(true)
    expect(await kept(onlyChange)).toBe(true)
    expect(await kept(withinRetention)).toBe(true)
  })

  it('cannot delete a change younger than the floor, whatever asks', async () => {
    const young = await changeAged('test.sweep.d', 300)
    await expect(env.DB.prepare('DELETE FROM core_setting_changes WHERE id = ?').bind(young).run()).rejects.toThrow(/append-only: core_setting_changes/)
    expect(await kept(young)).toBe(true)
  })
})
