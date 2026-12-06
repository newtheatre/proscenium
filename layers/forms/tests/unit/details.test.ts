// The builder's details panel (FB-201, FB-203): what its parts share in turning an edit into a new
// definition, with Nuxt's auto-imports stood in for.
import { computed, ref, shallowRef } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFormsDetails, type FormBuilder } from '../../app/composables/useFormBuilder'
import { FORMS_MEGABYTE, formsKeyText, formsRelabel, formsRequiredMode, formsRetype, formsRouteTarget, formsStartingRule, formsTargetOf, formsText } from '../../app/utils/forms-details'
import type { Definition, Question } from '../../shared/engine'

const q = (id: string, more: Partial<Question> = {}): Question => ({ kind: 'question', id, key: id, type: 'text.short', label: id, dataClass: 'internal', ...more })
const two = (): Definition => ({ format: 1, pages: [
  { id: 'p1', title: 'One', items: [q('a'), q('b')] },
  { id: 'p2', title: 'Two', items: [q('c')] },
] })

afterEach(() => vi.unstubAllGlobals())

describe('the details panel helpers', () => {
  it('reads a box as text and an export name as letters, digits and _', () => {
    expect(formsText(undefined)).toBe('')
    expect(formsText(3)).toBe('3')
    expect(formsKeyText('Your Name!')).toBe('your_name_')
  })

  it('lets the export name follow the label until the question is published or named by hand', () => {
    const def = two()
    const fresh = q('x', { label: '', key: 'text_short' })
    formsRelabel(def, fresh, 'Favourite show', false)
    expect(fresh).toMatchObject({ label: 'Favourite show', key: 'favourite_show' })
    const named = q('y', { label: 'Old', key: 'my_own' })
    formsRelabel(def, named, 'New', false)
    expect(named.key).toBe('my_own')
    const published = q('z', { label: 'Old', key: 'old' })
    formsRelabel(def, published, 'New', true)
    expect(published.key).toBe('old')
  })

  it('keeps what a new type can use and drops the rest', () => {
    const question = q('a', { allowOther: true, validation: [{ rule: 'maxLength', value: 10 }] })
    formsRetype(question, 'choice.single')
    expect(question.options).toHaveLength(2)
    expect(question.allowOther).toBe(true)
    expect(question.validation).toBeUndefined()
    formsRetype(question, 'scale')
    expect(question.options).toBeUndefined()
    expect(question.allowOther).toBeUndefined()
    expect(question.scale).toEqual({ min: 1, max: 5 })
    formsRetype(question, 'rating')
    expect(question.scale).toEqual({ max: 5 })
    const record = q('r', { type: 'record', source: 'people', peopleInvolved: true, multiple: true })
    formsRetype(record, 'number')
    expect(record).not.toHaveProperty('source')
    expect(record).not.toHaveProperty('multiple')
    expect(record).not.toHaveProperty('scale')
  })

  it('starts each check from a value the author then changes', () => {
    expect(formsStartingRule('whole')).toBeUndefined()
    expect(formsStartingRule('pattern')).toBe('letters')
    expect(formsStartingRule('minDate')).toEqual({ today: 0 })
    expect(formsStartingRule('fileTypes')).toEqual(['.pdf', 'image/*'])
    expect(formsStartingRule('maxFileSize')).toBe(5 * FORMS_MEGABYTE)
    expect(formsStartingRule('minLength')).toBe(1)
  })

  it('turns a route destination into one choice and back', () => {
    expect(formsTargetOf({ when: { all: [] }, to: { page: 'p2' } })).toBe('page:p2')
    expect(formsTargetOf({ when: { all: [] }, to: { ending: 'e1' } })).toBe('ending:e1')
    expect(formsRouteTarget('page:p2')).toEqual({ page: 'p2' })
    expect(formsRouteTarget('ending:e1')).toEqual({ ending: 'e1' })
  })

  it('says whether a question is never, always or sometimes required', () => {
    expect(formsRequiredMode(q('a'))).toBe('never')
    expect(formsRequiredMode(q('a', { required: true }))).toBe('always')
    expect(formsRequiredMode(q('a', { required: { all: [] } }))).toBe('when')
  })
})

describe('useFormsDetails', () => {
  function stubBuilder(selected: string | null) {
    const definition = shallowRef(two())
    const applied: { next: Definition, merge?: string }[] = []
    const apply = (next: Definition, merge?: string) => {
      applied.push({ next, merge })
      definition.value = next
    }
    const builder = { definition, selected: ref(selected), apply } as unknown as FormBuilder
    vi.stubGlobal('computed', computed)
    vi.stubGlobal('inject', () => builder)
    vi.stubGlobal('formsConditionSentence', () => 'when a is answered')
    return { applied }
  }

  it('edits the selected question as one undo step per box', () => {
    const { applied } = stubBuilder('b')
    const { found, before, setQ, condition } = useFormsDetails()
    expect(found.value?.kind).toBe('item')
    expect(before.value.map(x => x.id)).toEqual(['a'])
    setQ('help', 'Say more', true)
    expect(applied[0]!.merge).toBe('b:help')
    expect(applied[0]!.next.pages[0]!.items[1]).toMatchObject({ help: 'Say more' })
    setQ('help', undefined)
    expect(applied[1]!.merge).toBeUndefined()
    expect(applied[1]!.next.pages[0]!.items[1]).not.toHaveProperty('help')
    expect(condition(undefined)).toBe('')
    expect(condition({ all: [] })).toBe('when a is answered')
  })

  it('does nothing when nothing is selected', () => {
    const { applied } = stubBuilder(null)
    const { found, before, edit } = useFormsDetails()
    edit<Question>((x) => { x.label = 'Never' })
    expect(applied).toHaveLength(0)
    expect(found.value).toBeNull()
    expect(before.value).toEqual([])
  })
})
