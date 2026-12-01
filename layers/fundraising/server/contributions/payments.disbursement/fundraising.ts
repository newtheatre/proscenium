// Fundraising's handler for money paid out against a gift: a recorded gift handed back (FR-18).
import type { DisbursementHandler } from '#modules/payments'
import { handBackReversed, handedBack } from '../../hand-back'

export default { settle: handedBack, reversed: handBackReversed } satisfies DisbursementHandler
