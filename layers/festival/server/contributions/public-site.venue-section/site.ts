// TT-11 (P12): a venue's events in the current festival, by day, on the public site's venue page.
import { venueInFestival } from '../../site'

export default {
  component: 'FestivalVenueEvents',
  order: 10, // not-policy: after the venue's own details
  appliesTo: venueInFestival,
}
