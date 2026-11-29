// TT-11: production pages live at /events/<slug> while the site is a festival site; /shows redirects.
import { festivalSiteApplies } from '../../site'

export default { base: 'events', appliesWhen: festivalSiteApplies }
