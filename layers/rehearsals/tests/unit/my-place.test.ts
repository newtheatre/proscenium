// What a person called sees as the place (M1, M2): the room only once it is held for the call.
import { describe, expect, it } from 'vitest'
import { roomToConfirm } from '../../shared/mine'

describe('the place a person called sees', () => {
  it('waits for a room still requested or lost, and shows a confirmed room or a place in words', () => {
    expect(['none', 'requested', 'confirmed', 'lost'].filter(s => roomToConfirm(s as never))).toEqual(['requested', 'lost'])
  })
})
