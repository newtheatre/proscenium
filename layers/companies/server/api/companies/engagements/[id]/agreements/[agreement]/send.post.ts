// Rule A2 (CO-18): sends a draft to the contacts set to receive agreements; an enquiry becomes offered.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { engagementRecord, onAgreement } from '../../../../../../agreement-action'
import { sendAgreement } from '../../../../../../agreements'

export default defineRoute({
  ability: 'companies.agreement.manage',
  record: engagementRecord,
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, onAgreement(sendAgreement))
