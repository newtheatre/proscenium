// CO-44: the department sets what a production or outside loan's company pays for the kit.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { hireFeeInput, setHireFee } from '../../../../hire-fees'
import { loanOf } from '../../../../lending'

export default defineRoute({
  ability: 'inventory.loan.approve',
  record: event => ['inventory.loan', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: hireFeeInput,
}, async (event, { input, unit }) => {
  setHireFee(unit.view(), await loanOf(getRouterParam(event, 'id')!), input.hireFeeMinor)
  return { hireFeeMinor: input.hireFeeMinor }
})
