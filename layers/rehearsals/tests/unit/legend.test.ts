// The key to the rehearsal calendars' colours: one line naming red as a room still to settle.
import { describe, expect, it } from 'vitest'
import { rehearsalsLegend } from '../../app/utils/legend'

describe('rehearsalsLegend', () => {
  it('names each colour the calendars use, red as a room not yet confirmed or lost', () => {
    expect(rehearsalsLegend(key => `[${key}]`)).toEqual([
      { colour: 1, label: '[rehearsals.legend.settled]' },
      { colour: 5, label: '[rehearsals.legend.unsettled]' },
      { colour: 8, label: '[rehearsals.legend.cancelled]' },
    ])
  })
})
