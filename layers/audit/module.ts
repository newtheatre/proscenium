// The audit log: who did what, when, and what allowed it. The kit records every change as it commits
// (U10); this module is where people read that record. It cannot be switched off.
import { ability, defineAbilities, defineModule } from '#kit'

export default defineModule({
  id: 'audit',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: false,

  abilities: defineAbilities('audit', {
    // Viewing is core.audit.view, which the settings history shares; exporting is this module's own.
    'log.export': ability({ risk: 'privileged', fresh: false, audit: 'read', grantAt: ['site'] }),
  }),

  contributes: {
    'core.record-tab': [{ id: 'audit.account', record: 'core.account', ability: 'core.audit.view', component: 'AuditAccountTab', order: 90 }],
    'core.navigation': [
      { id: 'audit.log', menu: 'admin', group: 'upkeep', to: '/admin/audit', icon: 'i-lucide-scroll-text', ability: 'core.audit.view', order: 75 },
    ],
  },
})
