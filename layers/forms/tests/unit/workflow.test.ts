// The Stages window (FB-403): stages and moves edited as one draft, each change one step, with the
// problems counted for each tab. Nuxt's auto-imports are stood in for.
import { computed, shallowRef } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import type { FormBuilder } from '../../app/composables/useFormBuilder'
import { useFormsWorkflow } from '../../app/composables/useFormsWorkflow'
import type { Definition, Problem } from '../../shared/engine'

function stubBuilder(problems: Problem[] = []) {
  stubApp(null)
  const definition = shallowRef<Definition>({ format: 1, pages: [{ id: 'p1', title: '', items: [] }] })
  const merges: (string | undefined)[] = []
  const apply = (next: Definition, merge?: string) => {
    merges.push(merge)
    definition.value = next
  }
  vi.stubGlobal('useBuilder', () => ({ definition, apply, problems: computed(() => problems) }) as unknown as FormBuilder)
  return { definition, merges }
}

afterEach(() => vi.unstubAllGlobals())

describe('useFormsWorkflow', () => {
  it('starts from the review stages in the theatre\'s words, and clears them all', () => {
    const { definition } = stubBuilder()
    const flow = useFormsWorkflow()
    expect(flow.flow.value).toBeNull()
    flow.start()
    expect(flow.flow.value?.stages.map(s => s.name)).toEqual(['forms.screens.stages.starting.received', 'forms.screens.stages.starting.review', 'forms.screens.stages.starting.returned', 'forms.screens.stages.starting.approved', 'forms.screens.stages.starting.declined'])
    expect(flow.stageItems.value[0]).toEqual({ value: flow.flow.value!.stages[0]!.key, label: 'forms.screens.stages.starting.received' })
    flow.clear()
    expect(definition.value.workflow).toBeUndefined()
  })

  it('adds, orders and removes stages, and a removed stage takes its moves with it', () => {
    const { merges } = stubBuilder()
    const flow = useFormsWorkflow()
    flow.addStage()
    flow.addStage()
    const [a, b] = flow.flow.value!.stages.map(s => s.key)
    expect([a, b]).toEqual(['stage_1', 'stage_2'])
    expect(flow.stageItems.value.map(s => s.label)).toEqual(['forms.screens.stages.stage-n {"n":1}', 'forms.screens.stages.stage-n {"n":2}'])
    flow.setStage(a!, { name: 'New', status: ' ' }, 'stage-name:a')
    expect(merges.at(-1)).toBe('stage-name:a')
    expect(flow.flow.value!.stages[0]).toEqual({ key: 'stage_1', name: 'New', kind: 'pending' })
    flow.setStage(a!, { review: { mode: 'vote', reviewers: {}, pass: 'majority', quorum: 1 } })
    expect(flow.flow.value!.stages[0]!.review).toBeUndefined()
    flow.addMove()
    expect(flow.flow.value!.transitions[0]).toMatchObject({ key: 'move_1', from: a, to: b, who: 'staff' })
    flow.shiftStage(0, 1)
    expect(flow.flow.value!.stages.map(s => s.key)).toEqual([b, a])
    flow.removeStage(a!)
    expect(flow.flow.value!.transitions).toEqual([])
  })

  it('keeps a reason, a condition and actions only where a move can have them', () => {
    stubBuilder()
    const flow = useFormsWorkflow()
    flow.addStage()
    flow.addStage()
    const [a, b] = flow.flow.value!.stages.map(s => s.key)
    flow.setStage(b!, { kind: 'approved' })
    flow.addMove()
    flow.setMove('move_1', { needsReason: true, actions: [] })
    const move = () => flow.flow.value!.transitions[0]!
    expect(move().needsReason).toBe(true)
    expect(move()).not.toHaveProperty('actions')
    expect(flow.decides(move())).toBe(true)
    flow.setMove('move_1', { who: 'system', when: { all: [] } })
    expect(move()).not.toHaveProperty('needsReason')
    expect(move().when).toEqual({ all: [] })
    expect(flow.decides(move())).toBe(false)
    flow.setMove('move_1', { who: 'staff', to: a })
    expect(move()).not.toHaveProperty('when')
    flow.removeMove('move_1')
    expect(flow.flow.value!.transitions).toEqual([])
  })

  it('counts the problems on each tab, as an error where any is one', () => {
    stubBuilder([
      { level: 'warning', code: 'stage-unreached', at: 'stage:s1' },
      { level: 'error', code: 'move-no-label', at: 'move:m1' },
      { level: 'warning', code: 'move-x', at: 'move:m2' },
    ] as Problem[])
    const flow = useFormsWorkflow()
    expect(flow.problemBadge('stage')).toEqual({ label: '1', color: 'warning', variant: 'subtle' })
    expect(flow.problemBadge('move')).toEqual({ label: '2', color: 'error', variant: 'subtle' })
    expect(flow.problemsAt('move:m1')).toHaveLength(1)
  })

  it('shows no badge where there is no problem', () => {
    stubBuilder()
    expect(useFormsWorkflow().problemBadge('stage')).toBeUndefined()
  })
})
