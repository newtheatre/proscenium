// The targets of campaigns open at some time in the period, as they stand.
import { defineMeasure } from '#kit'
import { campaignTarget } from '../../donation-measures'

export default defineMeasure({
  label: 'fundraising.measures.campaign-target',
  unit: 'money',
  combine: 'level',
  by: ['fundraising.campaign'],
  ability: 'fundraising.donation.view',
  read: campaignTarget,
})
