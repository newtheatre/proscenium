// D1: what the till's Donation panel offers, the amounts and the funds.
import { defineRoute } from '#kit'
import { deskOptions } from '../../../desk'

export default defineRoute({ ability: 'fundraising.donation.take', rateLimit: 'default' }, () => deskOptions())
