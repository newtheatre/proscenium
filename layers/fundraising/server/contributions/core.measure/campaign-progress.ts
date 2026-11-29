// What a campaign raised over its target.
import { defineMeasure } from '#kit'

export default defineMeasure({
  label: 'fundraising.measures.campaign-progress',
  unit: 'percent',
  combine: 'sum',
  by: ['fundraising.campaign'],
  ability: 'fundraising.donation.view',
  ratio: { of: 'fundraising.campaign-raised', over: 'fundraising.campaign-target' },
})
