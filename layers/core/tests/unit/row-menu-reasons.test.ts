// A menu item that cannot be chosen now says why (UI review): its reason is drawn under its label.
import { expect, it } from 'vitest'
import { withReasons } from '../../app/utils/row-menu'

it('disables an item with a reason and draws the reason as its description, in flat and grouped menus', () => {
  const flat = withReasons([{ label: 'Edit' }, { label: 'Delete', reason: 'This slot has a booking.' }])
  expect(flat).toEqual([{ label: 'Edit' }, { label: 'Delete', reason: 'This slot has a booking.', disabled: true, description: 'This slot has a booking.' }])
  const grouped = withReasons([[{ label: 'Edit' }], [{ label: 'Delete', reason: 'This slot has a booking.' }]])
  expect(grouped).toEqual([[{ label: 'Edit' }], [expect.objectContaining({ disabled: true, description: 'This slot has a booking.' })]])
})

it('leaves an item without a reason as it was', () => {
  const item = { label: 'Retire', disabled: true }
  expect(withReasons([item])[0]).toBe(item)
})
