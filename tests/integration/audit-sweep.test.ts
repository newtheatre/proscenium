// Keeping the audit trail for core.retention.audit (docs/specs/audit): the daily sweep deletes older
// entries and unit records, and their delete triggers refuse any row younger than the setting's floor.
import { describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import sweepAudit from '../../layers/core/server/tasks/sweep-audit'
import { env, inContext, rows } from './helpers'

const DAY = 86_400_000
const runSweep = () => inContext(async () => {
  const unit = createUnit()
  await (sweepAudit as unknown as (unit: unknown) => Promise<void>)(unit.view())
  await unit.commit()
}, { kind: 'job' })

async function entryAged(days: number) {
  const id = newId('aud')
  const unitId = newId('unt')
  const at = Date.now() - days * DAY
  await env.DB.prepare('INSERT INTO core_audit (id, at, actor_kind, action, unit_id) VALUES (?, ?, \'system\', \'update\', ?)').bind(id, at, unitId).run()
  await env.DB.prepare('INSERT INTO core_audit_units (id, at, actor_kind, source_kind, writes) VALUES (?, ?, \'system\', \'task\', \'{}\')').bind(unitId, at).run()
  return { id, unitId }
}
const kept = async ({ id, unitId }: { id: string, unitId: string }) => ({
  entry: (await rows('SELECT 1 FROM core_audit WHERE id = ?', id)).length === 1,
  unit: (await rows('SELECT 1 FROM core_audit_units WHERE id = ?', unitId)).length === 1,
})

describe('the audit sweep', () => {
  it('deletes what is older than the retention setting and keeps the rest', async () => {
    const old = await entryAged(8 * 365)
    const twoYears = await entryAged(2 * 365)
    const recent = await entryAged(1)
    await runSweep()
    expect(await kept(old)).toEqual({ entry: false, unit: false })
    expect(await kept(twoYears)).toEqual({ entry: true, unit: true })
    expect(await kept(recent)).toEqual({ entry: true, unit: true })

    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'core.retention.audit', '365d', { confirm: true })
      await unit.commit()
    })
    await runSweep()
    expect(await kept(twoYears)).toEqual({ entry: false, unit: false })
    expect(await kept(recent)).toEqual({ entry: true, unit: true })
  })

  it('records that it ran', async () => {
    await runSweep()
    const [entry] = await rows<{ detail: string }>('SELECT detail FROM core_audit WHERE action = \'delete\' AND json_extract(detail, \'$.sweptBefore\') IS NOT NULL ORDER BY at DESC LIMIT 1')
    expect(JSON.parse(entry!.detail).sweptBefore).toBeLessThan(Date.now() - 364 * DAY)
  })

  it('cannot delete a row younger than the floor, whatever asks', async () => {
    const young = await entryAged(300)
    await expect(env.DB.prepare('DELETE FROM core_audit WHERE id = ?').bind(young.id).run()).rejects.toThrow(/append-only: core_audit/)
    await expect(env.DB.prepare('DELETE FROM core_audit_units WHERE id = ?').bind(young.unitId).run()).rejects.toThrow(/append-only: core_audit_units/)
    expect(await kept(young)).toEqual({ entry: true, unit: true })
  })
})
