// Rule A2 (CO-18): sends a draft to the contacts set to receive agreements; an enquiry becomes offered.
import { agreementAction } from '../../../../../../agreement-action'
import { sendAgreement } from '../../../../../../agreements'

export default agreementAction(sendAgreement)
