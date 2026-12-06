// Audit words: a change put into a sentence, with a fallback wherever a code has no label of its own.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { useModuleWords } from '../../../core/app/composables/useModuleWords'
import type { Activity } from '../../shared/activity'
import { useAuditWords } from '../../app/composables/useAuditWords'

afterEach(() => vi.unstubAllGlobals())

const catalogue: Record<string, string> = {
  'audit.actor.system': 'The system',
  'audit.actions.update': 'Changed',
  'audit.entry': '{action}: {type} {record}',
  'audit.entry-changes': '{entry} ({changes})',
  'audit.change.empty': 'nothing',
  'audit.change.from-to': '{field} from {from} to {to}',
  'audit.refused': 'Refused {ability}',
  'audit.allowed-by.none': 'No grant',
  'audit.no-module': 'No module',
  'audit.source-kinds.job': 'A scheduled job',
  'audit.verbs.i': 'added',
  'audit.verbs.u': 'changed',
  'productions.records.production': 'Production',
  'productions.abilities.edit.label': 'Edit productions',
  'productions.history-fields.title': 'name',
  'productions.module.name': 'Productions',
}

function words() {
  const t = (key: string, values?: Record<string, unknown>) => (catalogue[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => String(values?.[k]))
  vi.stubGlobal('useT', () => ({ t, te: (key: string) => key in catalogue }))
  vi.stubGlobal('useDates', () => ({ language: computed(() => 'en-GB') }))
  vi.stubGlobal('useModuleWords', useModuleWords)
  return useAuditWords()
}

const change = (over: Partial<Activity> = {}): Activity => ({ id: 'u1', at: 0, who: null, actorKind: 'system', sourceKind: 'job', source: null, moduleId: null, ability: null, allowedBy: null, writes: [], entries: [], originId: null, ...over })

describe('who, actions and codes', () => {
  it('names the person, else the kind of actor, else the kind as it is', () => {
    const w = words()
    expect(w.who({ who: { id: 'p', name: 'Sam' }, actorKind: 'person' })).toBe('Sam')
    expect(w.who({ who: null, actorKind: 'system' })).toBe('The system')
    expect(w.who({ who: null, actorKind: 'robot' })).toBe('robot')
  })

  it('falls back to the code where there is no label', () => {
    const w = words()
    expect(w.action('update')).toBe('Changed')
    expect(w.action('burn')).toBe('burn')
    expect(w.ability('productions.edit')).toBe('Edit productions')
    expect(w.ability('productions.other')).toBe('productions.other')
    expect(w.sourceKind('job')).toBe('A scheduled job')
    expect(w.sourceKind('route')).toBe('route')
    expect(w.allowedBy(null)).toBe('No grant')
    expect(w.allowedBy('role.admin')).toBe('role.admin')
    expect(w.moduleName(null)).toBe('No module')
    expect(w.moduleName('productions')).toBe('Productions')
    expect(w.verbs('iu')).toBe('added and changed')
  })

  it('names a record type from its module, or tidies the code', () => {
    const w = words()
    expect(w.recordType('productions.production')).toBe('Production')
    expect(w.recordType('productions.stage-plot')).toBe('Stage-plot')
    expect(w.recordType('people')).toBe('People')
  })
})

describe('changes and entries', () => {
  it('words a changed field, with its values only where the kit kept them', () => {
    const w = words()
    expect(w.changes('productions.production', [{ field: 'title', from: 'Hamlet', to: 'Macbeth' }, { field: 'startsAt' }])).toBe('name from Hamlet to Macbeth and starts at')
    expect(w.changes(null, [{ field: 'status', from: null, to: '' }])).toBe('status from nothing to nothing')
  })

  it('says an entry with its record, and its changes after it', () => {
    const w = words()
    expect(w.entry({ action: 'update', recordType: 'productions.production', recordId: 'x', title: 'Hamlet' })).toBe('Changed: Production Hamlet')
    expect(w.entry({ action: 'update', recordType: 'productions.production', recordId: 'x' })).toBe('Changed: Production x')
    expect(w.entry({ action: 'update', recordType: 'productions.production', recordId: null })).toBe('Changed: Production ')
    expect(w.entry({ action: 'burn', recordType: null, recordId: null })).toBe('burn')
    expect(w.entry({ action: 'update', recordType: 'productions.production', recordId: 'x', title: 'Hamlet', changes: [{ field: 'title' }] })).toBe('Changed: Production Hamlet (name)')
  })
})

describe('headline', () => {
  const entry = { action: 'update', recordType: 'productions.production', recordId: 'x', title: 'Hamlet' }

  it('leads with the first entry that names a record', () => {
    const w = words()
    expect(w.headline(change({ entries: [{ action: 'touch', recordType: null, recordId: null }, entry] }))).toBe('Changed: Production Hamlet')
    expect(w.headline(change({ entries: [{ action: 'touch', recordType: null, recordId: null }] }))).toBe('touch')
  })

  it('says a refusal by the ability it was refused', () => {
    const w = words()
    expect(w.headline(change({ ability: 'productions.edit', entries: [{ action: 'refuse', recordType: null, recordId: null }] }))).toBe('Refused Edit productions')
  })

  it('falls back to the ability, then the source, then the kind of source', () => {
    const w = words()
    expect(w.headline(change({ ability: 'productions.edit' }))).toBe('Edit productions')
    expect(w.headline(change({ source: 'POST /api/x' }))).toBe('POST /api/x')
    expect(w.headline(change())).toBe('A scheduled job')
  })
})
