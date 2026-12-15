import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { rowEnding, rowMenu } from '../../layers/core/app/utils/row-menu'

const edit = { label: 'Edit' }
const remove = { label: 'Remove' }

describe('a row\'s right-click menu', () => {
  it('offers what the ellipsis menu offers, then Open in a new tab for a row that is a link', () => {
    expect(rowMenu([edit, remove], '/console/things/1', 'Open in a new tab')).toEqual([
      [edit, remove],
      [{ label: 'Open in a new tab', icon: 'i-lucide-external-link', to: '/console/things/1', target: '_blank' }],
    ])
  })
  it('keeps the groups the ellipsis menu has', () => {
    expect(rowMenu([[edit], [remove]], undefined, 'Open')).toEqual([[edit], [remove]])
  })
  it('is empty for a row with no actions, link or not', () => {
    expect(rowMenu(undefined, '/console/things/1', 'Open')).toEqual([])
    expect(rowMenu([], '/console/things/1', 'Open')).toEqual([])
    expect(rowMenu([[]], undefined, 'Open')).toEqual([])
  })
})

describe('rowEnding', () => {
  const Menu = { name: 'RowActions' }
  const Badge = { name: 'StatusBadge' }

  it('takes the row\'s menu out of what may wrap, keeping the order of the rest', () => {
    const badge = h(Badge)
    const note = h('span', 'note')
    const menu = h(Menu)
    expect(rowEnding([badge, menu, note], Menu)).toEqual({ rest: [badge, note], menu: [menu] })
  })
  it('leaves a row without a menu as it is', () => {
    const badge = h(Badge)
    expect(rowEnding([badge], Menu)).toEqual({ rest: [badge], menu: [] })
    expect(rowEnding([], Menu)).toEqual({ rest: [], menu: [] })
  })
})
