// The checks before publishing (part 3). The builder lists these as problems as the author works;
// an error blocks Publish and a warning does not. Each problem names the item it belongs to, so the
// list can link to it. Checks that need more than the definition (retention, who may answer, which
// modules are on) are added by the platform to the same list.
import { OTHER, PATTERNS } from './types'
import { certainty, unreached } from './reach'
import { respondentsOf } from './respondent'
import { isDecision, isFinal } from './workflow'
import { isMarkable, totalPoints } from './marking'
import type { Comparison, Condition, Correct, Definition, Expression, Operand, Question, Rule, RuleName, Transition } from './types'
import { calculationsRead } from './calculations'
import { conditionsOf, questionsOf } from './definition'
import type { Index, ValueKind } from './values'
import { indexOf, kindOfQuestion, operatorsFor } from './values'

/** What an outcome action asks for, as the check needs it: a question that fills it must be of one of these types. */
interface ActionSlot { key: string, required?: boolean, types?: readonly string[] }
const fits = (slot: ActionSlot, type: string): boolean => !slot.types || slot.types.includes(type)

type ActionProblem = ['action-unmapped' | 'action-wrong-question', string]

/** An input filled by a repeating group: the group, then each field from a question inside it. A field's name is `<input>.<field>`. */
function groupProblems(inside: Question[], map: Record<string, string>, input: ActionSlot & { fields: readonly ActionSlot[] }): ActionProblem[] {
  if (!inside.length) return [['action-wrong-question', input.key]]
  return input.fields.flatMap((field): ActionProblem[] => {
    const name = `${input.key}.${field.key}`
    if (!map[name]) return field.required ? [['action-unmapped', name]] : []
    const found = inside.find(q => q.id === map[name])
    return !found || !fits(field, found.type) ? [['action-wrong-question', name]] : []
  })
}

/** Each input of an action on a move left unfilled or filled wrongly, by the input's name. */
function actionProblems(def: Definition, map: Record<string, string>, inputs: readonly (ActionSlot & { fields?: readonly ActionSlot[] })[]): ActionProblem[] {
  const questions = questionsOf(def)
  return inputs.flatMap((input): ActionProblem[] => {
    const mapped = map[input.key]
    if (!mapped) return input.required ? [['action-unmapped', input.key]] : []
    // An answer inside a repeating group is many answers, so it fills only an input made of fields.
    if (input.fields) return groupProblems(questions.filter(q => q.group?.id === mapped).map(q => q.question), map, { ...input, fields: input.fields })
    const found = questions.find(q => q.question.id === mapped)
    return !found || found.group || !fits(input, found.question.type) ? [['action-wrong-question', input.key]] : []
  })
}
export type ProblemCode
  = | 'no-label' | 'no-options' | 'no-source' | 'unknown-source' | 'no-scale'
    | 'unknown-reference' | 'later-reference' | 'outside-group' | 'unknown-option' | 'unknown-fact'
    | 'wrong-comparison' | 'incomplete-comparison'
    | 'unknown-target' | 'unknown-page' | 'route-back' | 'circular'
    | 'wrong-rule' | 'unsafe-pattern' | 'not-a-number'
    | 'never-reached' | 'never-shown' | 'required-never-shown' | 'shown-before-answered'
    | 'empty-condition' | 'no-questions'
    | 'stage-no-name' | 'stage-duplicate' | 'move-no-label' | 'move-duplicate' | 'move-unknown-stage' | 'move-nowhere'
    | 'returned-no-way-back' | 'stage-unreachable' | 'stage-dead-end'
    | 'review-wrong-kind' | 'review-no-reviewers' | 'review-no-criteria' | 'criterion-no-label' | 'review-quorum' | 'reason-not-decision'
    | 'unknown-action' | 'action-unmapped' | 'action-wrong-question'
    | 'answer-wrong-type' | 'answer-in-group' | 'answer-special' | 'answer-empty' | 'answer-unknown-option' | 'answer-range' | 'answer-never-right'
    | 'pass-mark-over' | 'marking-no-answers'
    | 'system-no-condition' | 'condition-not-system' | 'system-loop' | 'marking-unmarked'
    | 'respondent-missing' | 'respondent-twice' | 'respondent-anonymous' | 'respondent-page-hidden' | 'respondent-skipped'
export interface Problem { level: 'error' | 'warning', code: ProblemCode, at: string, params?: Record<string, string> }

export interface CheckOptions {
  /** Sources that modules switched on now contribute. Left out, sources are not checked. */
  sources?: readonly string[]
  /** Outcome actions that modules switched on now contribute, with what each asks for. Left out, actions are not checked. */
  actions?: readonly { key: string, inputs: readonly (ActionSlot & { fields?: readonly ActionSlot[] })[] }[]
  /** Facts declared now. Left out, facts are not checked. */
  facts?: readonly string[]
  attributes?: readonly string[]
  /** Whether a free regular expression may be used (a setting). */
  allowRegex?: boolean
  /** Whether the form records who answers, and so must ask a guest's address once. Left out, only the item's placing is checked. */
  respondent?: boolean
}

const CHOICES = ['choice.single', 'choice.multiple', 'choice.dropdown', 'choice.ranking']
export const RULES_FOR: Record<RuleName, string[]> = {
  minLength: ['text.short', 'text.long'], maxLength: ['text.short', 'text.long'],
  min: ['number', 'money', 'rating', 'scale'], max: ['number', 'money', 'rating', 'scale'], whole: ['number'],
  minDate: ['date', 'datetime'], maxDate: ['date', 'datetime'],
  minChosen: ['choice.multiple', 'choice.dropdown', 'record'], maxChosen: ['choice.multiple', 'choice.dropdown', 'record'],
  pattern: ['text.short'], regex: ['text.short', 'text.long'],
  fileTypes: ['file'], maxFileSize: ['file'], maxFiles: ['file'],
}
/** A cheap guard against patterns that can take for ever: a repeat of a group that itself repeats. */
const runaway = (source: string): boolean => /\([^)]*[+*}][^)]*\)\s*[+*{]/.test(source) || source.length > 200

export function checkDefinition(def: Definition, options: CheckOptions = {}): Problem[] {
  const problems: Problem[] = []
  const index = indexOf(def)
  const error = (code: ProblemCode, at: string, params?: Record<string, string>) => problems.push({ level: 'error', code, at, ...(params ? { params } : {}) })

  // ---- wording, options, sources, rules ----
  def.pages.forEach((page) => {
    // A form of one page goes by the form's own title; pages need names once there are several.
    if (def.pages.length > 1 && !page.title.trim()) error('no-label', page.id)
    for (const it of page.items) {
      if (it.kind === 'group' && !it.label.trim()) error('no-label', it.id)
      if (it.kind === 'group' && !it.items.length) error('no-questions', it.id)
      if (it.kind === 'content' && !it.text.trim()) error('no-label', it.id)
    }
  })
  for (const { question: q } of questionsOf(def)) {
    if (!q.label.trim()) error('no-label', q.id)
    if (CHOICES.includes(q.type)) {
      if (!q.options?.length) error('no-options', q.id)
      for (const o of q.options ?? []) if (!o.label.trim()) error('no-label', q.id, { option: o.id })
    }
    if (q.type === 'record') {
      if (!q.source) error('no-source', q.id)
      else if (options.sources && !options.sources.includes(q.source)) error('unknown-source', q.id, { source: q.source })
    }
    if (q.type === 'scale' && (!q.scale || (q.scale.min ?? 0) >= q.scale.max)) error('no-scale', q.id)
    for (const rule of q.validation ?? []) checkRule(rule, q)
  }
  function checkRule(rule: Rule, q: Question) {
    if (!RULES_FOR[rule.rule].includes(q.type)) return error('wrong-rule', q.id, { rule: rule.rule })
    const v = rule.value
    const numeric = ['minLength', 'maxLength', 'min', 'max', 'minChosen', 'maxChosen', 'maxFileSize', 'maxFiles'].includes(rule.rule)
    if (numeric && typeof v !== 'number') error('wrong-rule', q.id, { rule: rule.rule })
    if (rule.rule === 'pattern' && !(typeof v === 'string' && v in PATTERNS)) error('wrong-rule', q.id, { rule: rule.rule })
    if (rule.rule === 'fileTypes' && !Array.isArray(v)) error('wrong-rule', q.id, { rule: rule.rule })
    if ((rule.rule === 'minDate' || rule.rule === 'maxDate') && !(typeof v === 'string' || (v && typeof v === 'object' && 'today' in v))) error('wrong-rule', q.id, { rule: rule.rule })
    if (rule.rule === 'regex') {
      if (!options.allowRegex || typeof v !== 'string') return error('wrong-rule', q.id, { rule: rule.rule })
      try { new RegExp(v, 'u') }
      catch { return error('unsafe-pattern', q.id) }
      if (runaway(v)) error('unsafe-pattern', q.id)
    }
  }

  // ---- conditions: what they refer to, and whether the comparison suits it ----
  const pageOfOwner = (owner: string): number | null => index.questions.get(owner)?.page ?? index.groups.get(owner)?.page ?? index.pageOf.get(owner) ?? null
  const contentPage = new Map<string, number>()
  def.pages.forEach((page, p) => page.items.forEach(it => it.kind === 'content' && contentPage.set(it.id, p)))

  for (const { condition, owner } of conditionsOf(def)) {
    const ownerPage = pageOfOwner(owner) ?? contentPage.get(owner) ?? null // null: a calculation, which may read any page
    const ownerGroup = index.questions.get(owner)?.group?.id
    walk(condition, c => checkComparison(c, owner, ownerPage, ownerGroup))
    if (hollow(condition)) error('empty-condition', owner)
  }
  /** Whether a condition has a group with nothing in it, which says nothing an author can have meant. */
  function hollow(c: Condition): boolean {
    const parts = 'all' in c ? c.all : 'any' in c ? c.any : 'none' in c ? c.none : null
    return parts !== null && (!parts.length || parts.some(hollow))
  }
  function walk(c: Condition, each: (c: Comparison) => void): void {
    if ('all' in c) return c.all.forEach(x => walk(x, each))
    if ('any' in c) return c.any.forEach(x => walk(x, each))
    if ('none' in c) return c.none.forEach(x => walk(x, each))
    each(c)
  }
  function kindOf(o: Operand, at: string, ownerPage: number | null, ownerGroup?: string): ValueKind | null {
    if ('answer' in o) {
      const q = index.questions.get(o.answer)
      const g = index.groups.get(o.answer)
      if (!q && !g) return error('unknown-reference', at, { reference: o.answer }), null
      if (ownerPage !== null && (q ?? g)!.page > ownerPage) return error('later-reference', at, { reference: o.answer }), null
      if (q?.group && q.group.id !== ownerGroup) return error('outside-group', at, { reference: o.answer }), null
      return q ? kindOfQuestion(q.question) : 'group'
    }
    if ('calculation' in o) {
      const c = index.calculations.get(o.calculation)
      if (!c) return error('unknown-reference', at, { reference: o.calculation }), null
      return c.type === 'date' ? 'date' : c.type === 'text' ? 'text' : 'number'
    }
    if ('fact' in o) {
      if (options.facts && !options.facts.includes(o.fact)) return error('unknown-fact', at, { reference: o.fact }), null
      return 'any'
    }
    if ('attribute' in o) {
      if (options.attributes && !options.attributes.includes(o.attribute)) return error('unknown-fact', at, { reference: o.attribute }), null
      return 'any'
    }
    if ('today' in o) return 'date'
    if ('marking' in o) {
      if (!totalPoints(def)) return error('marking-unmarked', at), null
      return o.marking === 'passed' ? 'any' : 'number'
    }
    return 'any'
  }
  function checkComparison(c: Comparison, at: string, ownerPage: number | null, ownerGroup?: string) {
    const kind = kindOf(c.left, at, ownerPage, ownerGroup)
    const rights = c.right === undefined ? [] : Array.isArray(c.right) ? c.right : [c.right]
    for (const r of rights) kindOf(r, at, ownerPage, ownerGroup)
    if (kind === null) return
    if (kind !== 'any' && !operatorsFor(kind).includes(c.op)) return error('wrong-comparison', at, { comparison: c.op })
    const needs = c.op === 'answered' || c.op === 'empty' ? 0 : c.op === 'between' ? 2 : 1
    if (rights.length < needs || (c.op === 'within-days' && c.days === undefined)) return error('incomplete-comparison', at, { comparison: c.op })
    // An option named on the right must be one of the left question's own.
    if ('answer' in c.left) {
      const q = index.questions.get(c.left.answer)?.question
      const own = new Set([...(q?.options ?? []).map(o => o.id), ...(q?.allowOther ? [OTHER] : [])])
      for (const r of rights) if ('option' in r && !own.has(r.option)) error('unknown-option', at, { reference: c.left.answer, option: r.option })
    }
  }

  // ---- routes only go forward, to something that exists ----
  def.pages.forEach((page, p) => {
    for (const route of page.routes ?? []) {
      if ('ending' in route.to) {
        const id = route.to.ending
        if (!def.endings?.some(e => e.id === id)) error('unknown-target', page.id, { reference: id })
      }
      else {
        const target = index.pageOf.get(route.to.page)
        if (target === undefined) error('unknown-target', page.id, { reference: route.to.page })
        else if (target <= p) error('route-back', page.id, { reference: route.to.page })
      }
    }
  })

  // ---- calculations: what they read, where they are shown, and no circles ----
  const NUMERIC = new Set(['number', 'money', 'percent'])
  for (const c of def.calculations ?? []) {
    const shownOn = c.page === undefined ? null : index.pageOf.get(c.page)
    checkExpression(c.expression, c.id, index, NUMERIC.has(c.type), shownOn ?? null)
    if (c.page === undefined) continue
    if (shownOn === undefined) error('unknown-page', c.id, { reference: c.page })
    // Somebody answering reads it on its page, so it needs words of its own there.
    if (!c.label?.trim()) error('no-label', c.id)
  }
  /**
   * `numeric`: the value is used as a number, so an answer read here must be one. `shownOn`: the
   * page the calculation is shown on, where an answer from a later page has not been given yet.
   */
  function checkExpression(e: Expression, at: string, index: Index, numeric: boolean, shownOn: number | null): void {
    const later = (page: number, reference: string) => {
      if (shownOn !== null && page > shownOn) problems.push({ level: 'warning', code: 'shown-before-answered', at, params: { reference } })
    }
    if (!('fn' in e)) {
      if ('answer' in e) {
        const q = index.questions.get(e.answer)
        if (!q) error('unknown-reference', at, { reference: e.answer })
        else if (q.group) error('outside-group', at, { reference: e.answer })
        else {
          if (numeric && kindOfQuestion(q.question) !== 'number') error('not-a-number', at, { reference: e.answer })
          later(q.page, e.answer)
        }
      }
      else if ('calculation' in e && !index.calculations.has(e.calculation)) error('unknown-reference', at, { reference: e.calculation })
      return
    }
    if (e.fn === 'sum' || e.fn === 'count') {
      const g = index.groups.get(e.group)
      if (!g) return void error('unknown-reference', at, { reference: e.group })
      later(g.page, e.group)
      if (e.fn === 'sum') {
        const q = g.group.items.find(i => i.id === e.of)
        if (!q) error('unknown-reference', at, { reference: e.of })
        else if (kindOfQuestion(q) !== 'number') error('not-a-number', at, { reference: e.of })
      }
      return
    }
    if (e.fn === 'choose') {
      checkExpression(e.then, at, index, numeric, shownOn)
      return checkExpression(e.else, at, index, numeric, shownOn)
    }
    // Arithmetic works on numbers; the other functions read dates and text as well.
    const arithmetic = ['add', 'subtract', 'multiply', 'divide', 'round'].includes(e.fn)
    e.args.forEach(a => checkExpression(a, at, index, arithmetic, shownOn))
  }
  const reads = new Map((def.calculations ?? []).map(c => [c.id, calculationsRead(c.expression)]))
  const state = new Map<string, 'open' | 'done'>()
  const circular = new Set<string>()
  const visit = (id: string, trail: string[]): void => {
    if (state.get(id) === 'done') return
    if (state.get(id) === 'open') return void trail.slice(trail.indexOf(id)).forEach(x => circular.add(x))
    state.set(id, 'open')
    for (const next of reads.get(id) ?? []) if (reads.has(next)) visit(next, [...trail, id])
    state.set(id, 'done')
  }
  for (const id of reads.keys()) visit(id, [])
  for (const id of circular) error('circular', id)

  // ---- stages: each problem is at `stage:<key>` or `move:<key>` ----
  if (def.workflow?.stages.length) {
    const { stages, transitions } = def.workflow
    const seen = new Set<string>()
    for (const stage of stages) {
      if (seen.has(stage.key)) error('stage-duplicate', `stage:${stage.key}`)
      seen.add(stage.key)
      if (!stage.name.trim()) error('stage-no-name', `stage:${stage.key}`)
      const review = stage.review
      if (!review) continue
      const at = `stage:${stage.key}`
      if (stage.kind !== 'in_review') error('review-wrong-kind', at)
      const people = review.reviewers.people?.length ?? 0
      if (!review.reviewers.role && !people) error('review-no-reviewers', at)
      if (review.mode === 'scores') {
        if (!review.criteria?.length) error('review-no-criteria', at)
        else if (review.criteria.some(c => !c.label.trim())) error('criterion-no-label', at)
      }
      // A named panel smaller than the least number who must vote could never reach it.
      else if (!review.reviewers.role && people < (review.quorum ?? 1)) error('review-quorum', at)
    }
    const moves = new Set<string>()
    for (const move of transitions) {
      const at = `move:${move.key}`
      if (moves.has(move.key)) error('move-duplicate', at)
      moves.add(move.key)
      if (!move.label.trim()) error('move-no-label', at)
      if (!seen.has(move.from) || !seen.has(move.to)) error('move-unknown-stage', at)
      else if (move.from === move.to) error('move-nowhere', at)
      else if (move.needsReason && !isDecision(def, move)) error('reason-not-decision', at)
      // AT1: the system moves only on its condition, and nobody else's move has one.
      if (move.who === 'system' && !move.when) error('system-no-condition', at)
      if (move.who !== 'system' && move.when) error('condition-not-system', at)
      for (const use of move.actions ?? []) {
        const action = options.actions?.find(a => a.key === use.action)
        if (options.actions && !action) error('unknown-action', at, { action: use.action })
        for (const [code, input] of actionProblems(def, use.map, action?.inputs ?? [])) error(code, at, { action: use.action, input })
      }
    }
    for (const key of systemLoop(transitions)) error('system-loop', `move:${key}`)
    // Somebody sent back must be able to send their changes in again.
    for (const stage of stages) if (stage.kind === 'returned' && !transitions.some(t => t.from === stage.key && t.who === 'submitter' && seen.has(t.to))) error('returned-no-way-back', `stage:${stage.key}`)
    const reached = new Set([stages[0]!.key])
    for (let grew = true; grew;) {
      grew = false
      for (const t of transitions) if (reached.has(t.from) && seen.has(t.to) && !reached.has(t.to)) grew = !!reached.add(t.to)
    }
    for (const stage of stages) {
      const at = `stage:${stage.key}`
      if (!reached.has(stage.key)) problems.push({ level: 'warning', code: 'stage-unreachable', at })
      else if (!isFinal(stage.kind) && stage.kind !== 'returned' && !transitions.some(t => t.from === stage.key)) problems.push({ level: 'warning', code: 'stage-dead-end', at })
    }
  }

  // ---- correct answers and the pass mark (FB-513) ----
  for (const { question: q, group } of questionsOf(def)) {
    const key = q.answer
    if (!key) continue
    if (!isMarkable(q)) error('answer-wrong-type', q.id)
    else if (group) error('answer-in-group', q.id)
    // Marking reads the answer and says whether it was right, which would tell of a sealed answer.
    else if (q.dataClass === 'special') error('answer-special', q.id)
    else checkAnswer(q, key.correct)
  }
  function checkAnswer(q: Question, correct: Correct) {
    if (q.type === 'yesno') return void (typeof correct !== 'boolean' && error('answer-wrong-type', q.id))
    if (q.type === 'number') {
      if (typeof correct !== 'object' || Array.isArray(correct)) return error('answer-wrong-type', q.id)
      if (correct.min === undefined && correct.max === undefined) return error('answer-empty', q.id)
      if (correct.min !== undefined && correct.max !== undefined && correct.min > correct.max) error('answer-range', q.id)
      return
    }
    if (!Array.isArray(correct)) return error('answer-wrong-type', q.id)
    if (!correct.some(c => c.trim())) return error('answer-empty', q.id)
    if (q.type === 'text.short') return
    const own = new Set((q.options ?? []).map(o => o.id))
    for (const id of correct) if (!own.has(id)) error('answer-unknown-option', q.id, { option: id })
    // One choice can never hold two options, so a key naming two could never be right.
    const single = q.type === 'choice.single' || (q.type === 'choice.dropdown' && !q.multiple)
    if (single && new Set(correct).size > 1) error('answer-never-right', q.id)
  }
  if (def.marking) {
    const total = totalPoints(def)
    if (total === 0) problems.push({ level: 'warning', code: 'marking-no-answers', at: 'form:end' })
    if (def.marking.passMark !== undefined && def.marking.passMark > total) error('pass-mark-over', 'form:end', { total: String(total) })
  }

  // ---- the respondent item: once, and nothing may hide it or route anybody past it ----
  const asked = respondentsOf(def)
  for (const extra of asked.slice(1)) error('respondent-twice', extra.item.id)
  // `settings`: the problem is the form's setting, which the builder opens.
  if (options.respondent === true && !asked.length) error('respondent-missing', 'settings')
  if (options.respondent === false) for (const r of asked) error('respondent-anonymous', r.item.id)
  const home = asked[0] ? def.pages[asked[0].page]! : null
  if (home?.visibleWhen) error('respondent-page-hidden', home.id)
  if (home) {
    def.pages.slice(0, asked[0]!.page).forEach((page) => {
      for (const route of page.routes ?? []) {
        if (certainty(route.when) === 'never') continue
        const to = route.to
        // Past its page, or to an ending that sends: either way the address is never asked.
        const past = 'page' in to ? (index.pageOf.get(to.page) ?? -1) > asked[0]!.page : !!def.endings?.find(e => e.id === to.ending)?.submits
        if (past) error('respondent-skipped', page.id, { reference: home.id })
      }
    })
  }

  // ---- what can never be reached or shown (warnings: they do not stop a publish) ----
  for (const u of unreached(def)) problems.push({ level: 'warning', code: u.why === 'route' ? 'never-reached' : u.required ? 'required-never-shown' : 'never-shown', at: u.at })

  return problems
}

/** Whether a definition may be published: it has no error. Warnings do not block. */
/** The system moves that can lead back to where they started (AT3), which the builder refuses: each could go round for ever. */
function systemLoop(transitions: readonly Transition[]): string[] {
  const system = transitions.filter(t => t.who === 'system' && t.from !== t.to)
  const leadsBack = (start: string, first: Transition): boolean => {
    const seen = new Set<string>()
    const queue = [first.to]
    while (queue.length) {
      const at = queue.shift()!
      if (at === start) return true
      if (seen.has(at)) continue
      seen.add(at)
      queue.push(...system.filter(t => t.from === at).map(t => t.to))
    }
    return false
  }
  return system.filter(t => leadsBack(t.from, t)).map(t => t.key)
}

export const publishable = (problems: Problem[]): boolean => !problems.some(p => p.level === 'error')
