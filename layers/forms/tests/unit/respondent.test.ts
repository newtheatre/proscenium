// The respondent item: a form that records who answers asks somebody signed out for their address
// as an item of the form, once, wherever the author puts it, and nothing may hide or skip it.
import { describe, expect, it } from 'vitest'
import { checkDefinition, evaluate, issuesOnPage, parseDefinition, respondentAddress, withRespondent, withoutRespondent } from '../../shared/engine'
import type { Definition, Item, Page, Question } from '../../shared/engine'

const today = '2026-12-01'
const q = (id: string, more: Partial<Question> = {}): Question => ({ kind: 'question', id, key: id, type: 'text.short', label: id, dataClass: 'internal', ...more })
const who: Item = { kind: 'respondent', id: 'who' }
const page = (id: string, items: Item[], more: Partial<Page> = {}): Page => ({ id, title: id, items, ...more })
const form = (pages: Page[], more: Partial<Definition> = {}): Definition => ({ format: 1, pages, ...more })
const codes = (def: Definition, respondent?: boolean) => checkDefinition(def, { respondent }).map(p => `${p.code}@${p.at}`)

describe('reading a respondent item', () => {
  it('is a kind of item with an id, and optionally the author\'s own words', () => {
    expect(parseDefinition(form([page('p', [{ kind: 'respondent', id: 'who', label: 'Your email', help: 'For the receipt' }])])).ok).toBe(true)
  })
  it('takes no condition and no required, so nothing in the definition can hide it', () => {
    expect(parseDefinition(form([page('p', [{ ...who, visibleWhen: { left: { today: true }, op: 'answered' } } as never])])).ok).toBe(false)
    expect(parseDefinition(form([page('p', [{ ...who, required: false } as never])])).ok).toBe(false)
  })
  it('shares the definition\'s ids', () => {
    expect(parseDefinition(form([page('p', [who, q('who')])])).ok).toBe(false)
  })
})

describe('answering', () => {
  const def = form([page('p', [q('name', { required: true }), who])])
  it('is asked of a guest, required, and must be an address', () => {
    const missing = evaluate(def, { name: 'Sam' }, { today, guest: true })
    expect(missing.visible.who).toBe(true)
    expect(missing.issues.who).toEqual([{ rule: 'required' }])
    expect(issuesOnPage(def, missing, 'p').who).toEqual([{ rule: 'required' }])
    expect(evaluate(def, { name: 'Sam', who: 'not an address' }, { today, guest: true }).issues.who).toEqual([{ rule: 'type' }])
    const given = evaluate(def, { name: 'Sam', who: ' Sam@Example.org ' }, { today, guest: true })
    expect(given.valid).toBe(true)
    expect(respondentAddress(def, given.answers)).toBe('sam@example.org')
  })
  it('is not shown to anybody else, and what they send for it is dropped', () => {
    const signedIn = evaluate(def, { name: 'Sam', who: 'sneaky@example.org' }, { today })
    expect(signedIn.visible.who).toBe(false)
    expect(signedIn.valid).toBe(true)
    expect(signedIn.answers).toEqual({ name: 'Sam' })
  })
  it('is never stored as an answer', () => {
    expect(withoutRespondent(def, { name: 'Sam', who: 'sam@example.org' })).toEqual({ name: 'Sam' })
  })
  it('passes over a page that asks nothing else for somebody signed in, and still follows its routes', () => {
    const paged = form([
      page('one', [q('a')]),
      page('ask', [who], { routes: [{ when: { left: { answer: 'a' }, op: 'is', right: { value: 'skip' } }, to: { page: 'last' } }] }),
      page('middle', [q('b')]),
      page('last', [q('c')]),
    ])
    expect(evaluate(paged, { a: 'skip' }, { today }).route).toEqual(['one', 'last'])
    expect(evaluate(paged, { a: 'no' }, { today }).route).toEqual(['one', 'middle', 'last'])
    expect(evaluate(paged, { a: 'skip' }, { today, guest: true }).route).toEqual(['one', 'ask', 'last'])
  })
})

describe('keeping a definition to its form\'s setting', () => {
  const plain = form([page('p', [q('name')]), page('q', [q('more')])])
  it('adds the item at the top of the first page when the form records who answers', () => {
    const added = withRespondent(plain, true)
    expect(added.pages[0]!.items[0]).toEqual({ kind: 'respondent', id: 'respondent' })
    expect(added.pages[1]).toBe(plain.pages[1])
    expect(withRespondent(added, true)).toBe(added)
  })
  it('takes an id nothing else uses', () => {
    expect(withRespondent(form([page('respondent', [q('respondent-2')])]), true).pages[0]!.items[0]!.id).toBe('respondent-3')
  })
  it('leaves an item the author placed where it is, and takes it away from an anonymous form', () => {
    const placed = form([page('p', [q('name')]), page('q', [who])])
    expect(withRespondent(placed, true)).toBe(placed)
    expect(withRespondent(placed, false).pages[1]!.items).toEqual([])
    expect(withRespondent(plain, false)).toBe(plain)
  })
})

describe('the checks before publishing', () => {
  it('want the item once on a form that records who answers, and never on an anonymous one', () => {
    expect(codes(form([page('p', [q('a')])]), true)).toContain('respondent-missing@settings')
    expect(codes(form([page('p', [who, { kind: 'respondent', id: 'again' }])]), true)).toEqual(['respondent-twice@again'])
    expect(codes(form([page('p', [who])]), false)).toEqual(['respondent-anonymous@who'])
    expect(codes(form([page('p', [q('a'), who])]), true)).toEqual([])
  })
  it('refuse a condition on its page', () => {
    const def = form([page('p', [q('a')]), page('q', [who], { visibleWhen: { left: { answer: 'a' }, op: 'answered' } })])
    expect(codes(def, true)).toEqual(['respondent-page-hidden@q'])
  })
  it('refuse a route from an earlier page past it, or to an ending that sends', () => {
    const when = { left: { answer: 'a' }, op: 'is' as const, right: { value: 'x' } }
    const past = form([page('p', [q('a')], { routes: [{ when, to: { page: 'r' } }] }), page('q', [who]), page('r', [q('b')])])
    expect(codes(past, true)).toEqual(['respondent-skipped@p'])
    const sends = form([page('p', [q('a')], { routes: [{ when, to: { ending: 'done' } }] }), page('q', [who])], { endings: [{ id: 'done', title: 'Done', submits: true }] })
    expect(codes(sends, true)).toEqual(['respondent-skipped@p'])
  })
  it('allow a route that stops without sending, one that cannot hold, and any route from its own page or later', () => {
    const when = { left: { answer: 'a' }, op: 'is' as const, right: { value: 'x' } }
    const stops = form([page('p', [q('a')], { routes: [{ when, to: { ending: 'sorry' } }] }), page('q', [who])], { endings: [{ id: 'sorry', title: 'Sorry', submits: false }] })
    expect(codes(stops, true)).toEqual([])
    const never = { all: [{ left: { answer: 'a' }, op: 'answered' as const }, { left: { answer: 'a' }, op: 'empty' as const }] }
    const dead = form([page('p', [q('a')], { routes: [{ when: never, to: { page: 'r' } }] }), page('q', [who]), page('r', [q('b')])])
    expect(codes(dead, true)).not.toContain('respondent-skipped@p')
    const own = form([page('p', [q('a'), who], { routes: [{ when, to: { ending: 'done' } }] })], { endings: [{ id: 'done', title: 'Done', submits: true }] })
    expect(codes(own, true)).toEqual([])
  })
  it('leave nothing able to read its answer: a condition on it names nothing the form knows', () => {
    const def = form([page('p', [who, q('a', { visibleWhen: { left: { answer: 'who' }, op: 'answered' } })])])
    expect(codes(def, true)).toContain('unknown-reference@a')
  })
})
