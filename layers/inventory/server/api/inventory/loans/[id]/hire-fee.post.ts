// CO-44: the department sets what the company pays for a production loan's kit.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { hireFeeInput, setHireFee } from '../../../../hire-fees'
import { loanOf } from '../../../../lending'

export default defineRoute({
  ability: 'inventory.loan.approve',
  record: event => ['inventory.loan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: hireFeeInput,
}, async (event, { input, unit }) => {
  setHireFee(unit.view(), await loanOf(getRouterParam(event, 'id', { decode: true })!), input.hireFeeMinor)
  return { hireFeeMinor: input.hireFeeMinor }
})
