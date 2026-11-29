// What the audit log's page needs before it lists anything: the modules to filter by, and whether
// the viewer may export.
import { can, defineRoute } from '#kit'
import { useRegistry } from '#kit/registry'

export default defineRoute({ ability: 'core.audit.view', rateLimit: 'default' }, async (_event, { actor }) => ({
  modules: [...useRegistry().modules.keys()].sort(),
  canExport: (await can(actor, 'audit.log.export')).allowed,
}))
