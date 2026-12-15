// FE-10 (P6): an exhibition's works on its production's public page, once any is shown.
import { hasPublicWorks } from '../../works'

export default {
  component: 'FestivalWorksSection',
  order: 20, // not-policy: after the credits and billing lines, before photos
  appliesTo: (id: string) => hasPublicWorks(id),
}
