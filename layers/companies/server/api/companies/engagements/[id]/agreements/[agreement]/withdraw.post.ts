// Rule A6: withdraws a version that has not been answered; an offer goes back to enquiry.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { engagementRecord, onAgreement } from '../../../../../../agreement-action'
import { withdrawAgreement } from '../../../../../../agreements'

export default defineRoute({
  ability: 'companies.agreement.manage',
  record: engagementRecord,
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, onAgreement(withdrawAgreement))
