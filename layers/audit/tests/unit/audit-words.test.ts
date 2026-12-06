// How the audit screens put a change into words, falling back to the code where nothing names it.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAuditWords } from '../../app/composables/useAuditWords'
import type { Activity } from '../../shared/activity'

afterEach(() => vi.unstubAllGlobals())

const known = new Set(['audit.actor.system', 'audit.actions.update', 'bar.records.product', 'bar.abilities.sell.label', 'bar.history-fields.price', 'audit.source-kinds.job', 'audit.allowed-by.role'])

function words() {
  vi.stubGlobal('useT', () => ({
    t: (key: string, values?: Record<string, unknown>) => (values ? `${key} ${JSON.stringify(values)}` : key),
    te: (key: string) => known.has(key),
  }))
  vi.stubGlobal('useModuleWords', () => ({ nameOf: (id: string) => `module ${id}`, listOf: (items: string[]) => items.join(' + ') }))
  return useAuditWords()
}

const change = (over: Partial<Activity>): Activity => ({ id: 'u1', at: 1, who: null, actorKind: 'system', sourceKind: 'job', source: null, moduleId: null, ability: null, allowedBy: null, writes: [], entries: [], originId: null, ...over })

describe('useAuditWords', () => {
  it('names who, what and which record, or shows the code', () => {
    const w = words()
    expect(w.who({ who: { id: 'p', name: 'Sam' }, actorKind: 'person' })).toBe('Sam')
    expect(w.who({ who: null, actorKind: 'system' })).toBe('audit.actor.system')
    expect(w.who({ who: null, actorKind: 'robot' })).toBe('robot')
    expect(w.action('update')).toBe('audit.actions.update')
    expect(w.action('poke')).toBe('poke')
    expect(w.recordType('bar.product')).toBe('bar.records.product')
    expect(w.recordType('bar.stock.unit')).toBe('Stock unit')
    expect(w.recordType('loose')).toBe('Loose')
    expect(w.ability('bar.sell')).toBe('bar.abilities.sell.label')
    expect(w.ability('bar.count')).toBe('bar.count')
  })

  it('says which fields changed, with values only where they were kept', () => {
    const w = words()
    expect(w.changes('bar.product', [{ field: 'price', from: 100, to: null }, { field: 'shortName' }])).toBe('audit.change.from-to {"field":"bar.history-fields.price","from":"100","to":"audit.change.empty"} + short name')
    expect(w.changes(null, [{ field: 'title' }])).toBe('title')
    const entry = w.entry({ action: 'update', recordType: 'bar.product', recordId: 'p1', changes: [{ field: 'title' }] })
    expect(entry).toContain('audit.entry-changes')
    expect(entry).toContain('"changes":"title"')
    expect(w.entry({ action: 'login', recordType: null, recordId: null })).toBe('login')
    expect(w.entry({ action: 'update', recordType: 'bar.product', recordId: null, title: 'Gin' })).toContain('"record":"Gin"')
    expect(w.entry({ action: 'update', recordType: 'bar.product', recordId: null })).toContain('"record":""')
  })

  it('gives a change one headline: its record, a refusal, the ability, or what ran it', () => {
    const w = words()
    expect(w.headline(change({ entries: [{ action: 'login', recordType: null, recordId: null }, { action: 'update', recordType: 'bar.product', recordId: 'p1' }] }))).toContain('"record":"p1"')
    expect(w.headline(change({ ability: 'bar.sell', entries: [{ action: 'refuse', recordType: null, recordId: null }] }))).toBe('audit.refused {"ability":"bar.abilities.sell.label"}')
    expect(w.headline(change({ entries: [{ action: 'refuse', recordType: null, recordId: null }] }))).toBe('refuse')
    expect(w.headline(change({ ability: 'bar.sell' }))).toBe('bar.abilities.sell.label')
    expect(w.headline(change({ source: 'nightly-close' }))).toBe('nightly-close')
    expect(w.headline(change({}))).toBe('audit.source-kinds.job')
  })

  it('names sources, grants, modules and verbs', () => {
    const w = words()
    expect([w.sourceKind('job'), w.sourceKind('cli')]).toEqual(['audit.source-kinds.job', 'cli'])
    expect([w.allowedBy('role'), w.allowedBy('shift'), w.allowedBy(null)]).toEqual(['audit.allowed-by.role', 'shift', 'audit.allowed-by.none'])
    expect([w.moduleName('bar'), w.moduleName(null)]).toEqual(['module bar', 'audit.no-module'])
    expect(w.verbs('iu')).toBe('audit.verbs.i + audit.verbs.u')
  })
})
