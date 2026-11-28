// Rule A6: withdraws a version that has not been answered; an offer goes back to enquiry.
import { agreementAction } from '../../../../../../agreement-action'
import { withdrawAgreement } from '../../../../../../agreements'

export default agreementAction(withdrawAgreement)
