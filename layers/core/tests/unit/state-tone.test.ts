// One state, one colour (UI review, core-kit 3): the kit's map that StatusBadge and PageRecord read.
import { expect, it } from 'vitest'
import { stateTone } from '../../app/utils/state-tone'

it('colours the same state the same way, whichever module names it', () => {
  expect(stateTone('draft')).toBe('neutral')
  expect(stateTone('scheduled')).toBe('info')
  expect(stateTone('cancelled')).toBe('neutral')
  expect(stateTone('published')).toBe('success')
  expect(stateTone('on-sale')).toBe('success')
  expect(stateTone('requested')).toBe('warning')
  expect(stateTone('declined')).toBe('danger')
})

it('leaves a state it does not know neutral rather than guessing', () => {
  expect(stateTone('somewhere-new')).toBe('neutral')
  expect(stateTone('')).toBe('neutral')
})
