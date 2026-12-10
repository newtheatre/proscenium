// UI-48: what the performance page's Rota tab and night report section count and show.
import { describe, expect, it } from 'vitest'
import { rotaFilling } from '../../app/utils/rota'
import { nightReportCounts, nightTimings } from '../../app/utils/night-report'

const shift = (places: number, placesTaken: number, state: 'draft' | 'published' | 'completed' | 'cancelled' = 'published') => ({ places, placesTaken, state })

describe('rotaFilling', () => {
  it('adds up places filled and still wanted across the night\'s shifts', () => {
    expect(rotaFilling([shift(3, 2), shift(1, 1), shift(2, 0, 'draft')])).toEqual({ filled: 3, places: 6, wanted: 3 })
  })
  it('leaves out a cancelled shift and never counts an overfilled one as wanting a negative number', () => {
    expect(rotaFilling([shift(2, 3), shift(4, 1, 'cancelled')])).toEqual({ filled: 3, places: 2, wanted: 0 })
  })
  it('is nothing for a night with no shifts', () => {
    expect(rotaFilling([])).toEqual({ filled: 0, places: 0, wanted: 0 })
  })
})

describe('nightTimings', () => {
  it('always lists the four that bound the night, in order, with those not recorded left empty', () => {
    expect(nightTimings([{ kind: 'curtain_up', at: 2 }, { kind: 'house_open', at: 1 }])).toEqual([
      { kind: 'house_open', at: 1 },
      { kind: 'curtain_up', at: 2 },
      { kind: 'curtain_down', at: undefined },
      { kind: 'house_clear', at: undefined },
    ])
  })
  it('adds the interval\'s two when either was recorded', () => {
    expect(nightTimings([{ kind: 'interval_end', at: 5 }]).map(x => x.kind)).toEqual(['house_open', 'curtain_up', 'interval_start', 'interval_end', 'curtain_down', 'house_clear'])
  })
})

describe('nightReportCounts', () => {
  it('counts incidents, checklist problems and notes', () => {
    const report = {
      report: { incidents: [{ id: 'i1' }, { id: 'i2' }], checklists: [{ exceptions: [{}, {}] }, { exceptions: [] }, { exceptions: [{}] }] },
      notes: [{ id: 'n1' }],
    }
    expect(nightReportCounts(report)).toEqual({ incidents: 2, problems: 3, notes: 1 })
  })
})
