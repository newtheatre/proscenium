// FH-54 (R3-27): each person's shifts worked on shifts, read only by Reports, audited.
import { definePersonMeasure } from '#kit'
import { PERFORMANCE_BREAKDOWNS } from '#modules/core'
import { readWorked } from '../../person-measures'

export default definePersonMeasure({
  label: 'front-of-house.measures.shifts-worked',
  unit: 'count',
  combine: 'sum',
  by: [...PERFORMANCE_BREAKDOWNS],
  ability: 'front-of-house.person-hours.read',
  purpose: 'front-of-house.assignments',
  side: 'members',
  read: query => readWorked(query, 'shifts'),
})
