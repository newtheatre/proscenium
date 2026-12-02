// Setup: done once every call kind in use books its rooms for a purpose Spaces has in use (B7).
import { kindsWithPurposes } from '../../kinds'

export default {
  to: '/admin/modules/rehearsals/kinds',
  required: false,
  order: 95, // not-policy: its place on the checklist
  done: async () => {
    const { kinds, purposes } = await kindsWithPurposes()
    const known = new Set(purposes.map(p => p.slug))
    return kinds.some(k => !k.retired) && kinds.every(k => k.retired || known.has(k.purposeSlug))
  },
}
