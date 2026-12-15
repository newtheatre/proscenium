// S4: a production's page thanks the active sponsors who cover it, with their logos and links.
import { hasSponsors } from '../../sponsors'

export default {
  component: 'FundraisingProductionSponsors',
  order: 80, // not-policy: after the other blocks on the page
  appliesTo: hasSponsors,
}
