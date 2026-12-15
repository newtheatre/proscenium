// TT-12: Events and Venues before the theatre's own menu, and "Past festivals" in the footer.
import { festivalSiteApplies } from '../../site'

export default {
  order: 0, // not-policy: the festival's entries lead the menu
  entries: async () => [{ labelKey: 'festival.site.menu.events', to: '/events' }, { labelKey: 'festival.site.menu.venues', to: '/venues' }],
  footer: async () => [{ labelKey: 'festival.site.menu.past', to: '/festival' }],
  appliesWhen: festivalSiteApplies,
}
