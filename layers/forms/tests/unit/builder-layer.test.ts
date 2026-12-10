// Closing the builder's layer (part 17): the last change is saved first, a change that cannot be
// saved is sent again rather than forgotten, and closing without it needs the person's word.
import { shallowRef } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp, type Refusal } from '../../../../tests/unit/app-stubs'
import { useFormBuilder, type BuilderData } from '../../app/composables/useFormBuilder'
import { useFormsLayerLeave } from '../../app/composables/useFormsLayerLeave'
import type { Definition } from '../../shared/engine'

const definition: Definition = { format: 1, pages: [{ id: 'p1', title: 'One', items: [] }] }
const data = { today: null, places: [], form: { id: 'frm_1', slug: 'f', title: 'Feedback', mode: 'submission', status: 'draft', anonymous: false, allowEdits: false, retentionDays: null, retentionDeclinedDays: null, liveVersion: null, archivedAt: null }, draft: { definition, editRevision: 1, editedBy: null, updatedAt: 0 }, fields: [], versions: [] } satisfies BuilderData
const edited = (label: string): Definition => ({ ...definition, pages: [{ id: 'p1', title: label, items: [] }] })

function stub(fail: () => (Refusal & { code?: string }) | undefined, answer = true) {
  const app = stubApp(null, { fail: (path, method) => method === 'PUT' ? fail() : undefined, reply: () => ({ editRevision: 2 }) })
  vi.stubGlobal('shallowRef', shallowRef)
  const asked: unknown[] = []
  vi.stubGlobal('useConfirm', () => ({ confirm: async (what: unknown) => {
    asked.push(what)
    return answer
  } }))
  const builder = useFormBuilder(data, () => [], () => false)
  return { ...app, builder, asked, leave: useFormsLayerLeave(builder, () => 'Feedback').leave }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('closing the layer', () => {
  it('saves the last change and closes without asking', async () => {
    vi.useFakeTimers()
    const { builder, calls, asked, leave } = stub(() => undefined)
    builder.apply(edited('Changed'))
    expect(builder.state.value).toBe('waiting')
    expect(await leave()).toBe(true)
    expect(calls.filter(c => c.options?.method === 'PUT')).toHaveLength(1)
    expect(builder.state.value).toBe('saved')
    expect(asked).toEqual([])
  })

  it('sends a failed change again, and closes once it is saved', async () => {
    vi.useFakeTimers()
    let down = true
    const { builder, calls, leave } = stub(() => down ? { reason: 'Offline' } : undefined)
    builder.apply(edited('Changed'))
    await builder.flush()
    expect(builder.state.value).toBe('failed')
    down = false
    expect(await leave()).toBe(true)
    expect(calls.filter(c => c.options?.method === 'PUT')).toHaveLength(2)
  })

  it('asks before closing without a change that cannot be saved, and stays open if told to', async () => {
    vi.useFakeTimers()
    const { builder, asked, leave } = stub(() => ({ reason: 'Offline' }), false)
    builder.apply(edited('Changed'))
    expect(await leave()).toBe(false)
    expect(asked).toHaveLength(1)
    expect(asked[0]).toMatchObject({ consequence: 'forms.screens.layer.unsaved-failed' })
  })

  it('says so when somebody else has changed the form', async () => {
    vi.useFakeTimers()
    const { builder, asked, leave } = stub(() => ({ reason: 'Changed', code: 'forms.draft.stale' }), true)
    builder.apply(edited('Changed'))
    expect(await leave()).toBe(true)
    expect(builder.state.value).toBe('stale')
    expect(asked[0]).toMatchObject({ consequence: 'forms.screens.layer.unsaved-stale' })
  })
})
