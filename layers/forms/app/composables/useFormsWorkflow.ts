// The form's stages and the moves between them (FB-403), as the Stages window edits them. Every change
// is an edit to the draft like any other: it saves itself, can be undone, and is checked with the rest.
import { reviewWorkflow } from '../../shared/engine'
import type { Definition, Stage, Transition, Workflow } from '../../shared/engine'

const fresh = (taken: string[], prefix: string) => {
  let n = taken.length + 1
  while (taken.includes(`${prefix}_${n}`)) n++
  return `${prefix}_${n}`
}

export function useFormsWorkflow() {
  const { t } = useT()
  const builder = useBuilder()
  const flow = computed<Workflow | null>(() => builder.definition.value.workflow?.stages.length ? builder.definition.value.workflow : null)

  function write(change: (flow: Workflow) => void, merge?: string) {
    const next = JSON.parse(JSON.stringify(builder.definition.value)) as Definition
    next.workflow ??= { stages: [], transitions: [] }
    change(next.workflow)
    if (!next.workflow.stages.length) delete next.workflow
    builder.apply(next, merge)
  }
  /** Received, In review, Returned for changes, Approved and Declined, with their moves, in the theatre's words. */
  function start() {
    const word = (key: string) => t(`forms.screens.stages.starting.${key}`)
    write((f) => {
      Object.assign(f, reviewWorkflow({ received: word('received'), review: word('review'), returned: word('returned'), approved: word('approved'), declined: word('declined'), start: word('start'), back: word('back'), resubmit: word('resubmit'), approve: word('approve'), decline: word('decline') }))
    })
  }
  const clear = () => write((f) => {
    f.stages = []
    f.transitions = []
  })

  const addStage = () => write((f) => { f.stages.push({ key: fresh(f.stages.map(s => s.key), 'stage'), name: '', kind: 'pending' }) })
  const setStage = (key: string, change: Partial<Stage>, merge?: string) => write((f) => {
    const stage = f.stages.find(s => s.key === key)!
    Object.assign(stage, change)
    if (!stage.status?.trim()) delete stage.status
    if (!stage.review || stage.kind !== 'in_review') delete stage.review
  }, merge)
  /** Removing a stage removes the moves to and from it. */
  const removeStage = (key: string) => write((f) => {
    f.stages = f.stages.filter(s => s.key !== key)
    f.transitions = f.transitions.filter(m => m.from !== key && m.to !== key)
  })
  const shiftStage = (index: number, by: number) => write((f) => { f.stages.splice(index + by, 0, ...f.stages.splice(index, 1)) })

  const addMove = () => write((f) => { f.transitions.push({ key: fresh(f.transitions.map(m => m.key), 'move'), from: f.stages[0]!.key, to: (f.stages[1] ?? f.stages[0]!).key, label: '', who: 'staff' }) })
  const setMove = (key: string, change: Partial<Transition>, merge?: string) => write((f) => {
    const move = f.transitions.find(m => m.key === key)!
    Object.assign(move, change)
    const to = f.stages.find(s => s.key === move.to)?.kind
    if (!move.needsReason || move.who !== 'staff' || (to !== 'approved' && to !== 'declined')) delete move.needsReason
    if (move.who !== 'system' || !move.when) delete move.when
    if (!move.actions?.length) delete move.actions
  }, merge)
  const removeMove = (key: string) => write((f) => { f.transitions = f.transitions.filter(m => m.key !== key) })
  /** A move staff make to an approved or declined stage is a decision, and may ask for a reason. */
  const decides = (move: Transition) => move.who === 'staff' && ['approved', 'declined'].includes(flow.value?.stages.find(s => s.key === move.to)?.kind ?? '')

  const stageItems = computed(() => (flow.value?.stages ?? []).map((s, i) => ({ value: s.key, label: s.name.trim() || t('forms.screens.stages.stage-n', { n: i + 1 }) })))
  const problemsAt = (at: string) => builder.problems.value.filter(p => p.at === at)
  /** How many problems the stages or the moves hold, as a badge, so one on the tab not shown is not missed. */
  function problemBadge(kind: 'stage' | 'move') {
    const found = builder.problems.value.filter(p => p.at.startsWith(`${kind}:`))
    return found.length ? { label: String(found.length), color: found.some(p => p.level === 'error') ? 'error' as const : 'warning' as const, variant: 'subtle' as const } : undefined
  }

  return { builder, flow, start, clear, addStage, setStage, removeStage, shiftStage, addMove, setMove, removeMove, decides, stageItems, problemsAt, problemBadge }
}
