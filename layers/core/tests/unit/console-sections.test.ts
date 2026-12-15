// The console's sections (UI-50): which section each group is in, a theatre's own group included,
// and when the sidebar heads them.
import { describe, expect, it } from 'vitest'
import { CONSOLE_GROUP_ORDER, type NavGroup, type NavItem } from '../../shared/navigation'
import { bySection, sectionOf } from '../../shared/navigation-sections'
import { consoleSidebar, withoutHeadings } from '../../app/utils/sidebar'

const item = (id: string, extra: Partial<NavItem> = {}): NavItem => ({ id, label: `label:${id}`, to: `/console/${id.replace('.', '/')}`, icon: `icon:${id}`, order: 10, ...extra })
const group = (id: string, entries: NavItem[], section = sectionOf(id, [])): NavGroup => ({ id, label: `label:${id}`, icon: `icon:${id}`, everyday: entries, setup: [], section })
const options = { t: (key: string) => key, path: '/console', onSelect: () => {} }
const headings = (items: ReturnType<typeof consoleSidebar>) => items.flat().filter(i => i.type === 'label').map(i => i.label)

describe('the sections of the console\'s groups (UI-50)', () => {
  it('orders the platform groups section by section', () => {
    expect(CONSOLE_GROUP_ORDER).toEqual([
      'tonight', 'programme', 'box-office', 'front-of-house', 'bar',
      'people', 'membership', 'training', 'governance',
      'venues', 'spaces', 'inventory',
      'money', 'communications', 'forms', 'reports', 'system',
    ])
  })

  it('puts each platform group in its own section', () => {
    expect(['tonight', 'bar', 'people', 'governance', 'spaces', 'inventory', 'money', 'system'].map(id => sectionOf(id, [])))
      .toEqual(['shows', 'shows', 'people', 'people', 'building', 'building', 'office', 'office'])
  })

  it('gives a theatre\'s own group the section of the group it is placed beside', () => {
    const declared = [{ id: 'rehearsals', after: 'bar' }, { id: 'welfare', before: 'people' }, { id: 'workshop', after: 'rehearsals' }]
    expect(sectionOf('rehearsals', declared)).toBe('shows')
    expect(sectionOf('welfare', declared)).toBe('people')
    expect(sectionOf('workshop', declared)).toBe('shows')
  })

  it('puts a theatre\'s group placed nowhere, or beside nothing, in Office', () => {
    const declared = [{ id: 'spare' }, { id: 'lost', after: 'absent-group' }, { id: 'a', after: 'b' }, { id: 'b', before: 'a' }]
    expect(['spare', 'lost', 'a', 'undeclared'].map(id => sectionOf(id, declared))).toEqual(['office', 'office', 'office', 'office'])
  })

  it('collects the groups by section in the sections\' order, leaving out a section with none', () => {
    const sections = bySection([{ id: 'money', section: 'office' }, { id: 'bar', section: 'shows' }, { id: 'rehearsals', section: 'shows' }])
    expect(sections.map(s => [s.section, s.groups.map(g => g.id)])).toEqual([['shows', ['bar', 'rehearsals']], ['office', ['money']]])
  })
})

describe('the sidebar\'s headings (UI-50)', () => {
  it('heads each section when the viewer\'s groups fall in two or more', () => {
    const drawn = consoleSidebar([group('box-office', [item('box-office.sell'), item('box-office.orders')]), group('people', [item('core.people')]), group('money', [item('payments.payments')])], options)
    expect(headings(drawn)).toEqual(['core.console.sections.shows', 'core.console.sections.people', 'core.console.sections.office'])
    // Each section is a list of its own, its heading first.
    expect(drawn.map(list => (list as { label?: string }[]).map(i => i.label))).toEqual([
      ['core.console.sections.shows', 'label:box-office'],
      ['core.console.sections.people', 'label:core.people'],
      ['core.console.sections.office', 'label:payments.payments'],
    ])
  })

  it('draws no heading for someone whose groups are all in one section', () => {
    const drawn = consoleSidebar([group('box-office', [item('box-office.sell')]), group('front-of-house', [item('front-of-house.rota')])], options)
    expect(headings(drawn)).toEqual([])
    expect(drawn.map(i => (i as { label?: string }).label)).toEqual(['label:box-office.sell', 'label:front-of-house.rota'])
  })

  it('draws no heading for a section whose groups hold nothing to draw', () => {
    const drawn = consoleSidebar([group('bar', [item('bar.sell')]), group('people', [item('core.merges', { unlisted: true })]), group('inventory', [item('inventory.items')])], options)
    expect(headings(drawn)).toEqual(['core.console.sections.shows', 'core.console.sections.building'])
    expect(headings(consoleSidebar([group('bar', [item('bar.sell')]), group('people', [item('core.merges', { unlisted: true })])], options))).toEqual([])
  })

  it('places a theatre\'s own group under the heading of its section', () => {
    const drawn = consoleSidebar([group('bar', [item('bar.sell')]), group('rehearsals', [item('x-rehearsals.calls')], 'shows'), group('money', [item('payments.payments')])], options)
    expect((drawn[0] as { label?: string }[]).map(i => i.label)).toEqual(['core.console.sections.shows', 'label:bar.sell', 'label:x-rehearsals.calls'])
  })

  it('keeps the sections\' lists and drops the headings when the sidebar is collapsed to icons', () => {
    const drawn = consoleSidebar([group('bar', [item('bar.sell')]), group('money', [item('payments.payments')])], options)
    expect(withoutHeadings(drawn).map(list => (list as { label?: string }[]).map(i => i.label))).toEqual([['label:bar.sell'], ['label:payments.payments']])
  })
})
