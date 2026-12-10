// The points the core offers (Foundations part 4).
import { z } from 'zod'
import { point } from '#kit'

const ability = z.union([z.string(), z.array(z.string()).min(1)])

export const points = {
  'core.navigation': point({
    kind: 'data',
    // A menu, not a shell: the account menu sits in the public shell. 'signed-in' as the ability
    // is for account entries every signed-in person sees.
    schema: z.object({
      id: z.string(),
      menu: z.enum(['account', 'members', 'console', 'admin', 'live']),
      to: z.string().startsWith('/'),
      icon: z.string(),
      ability: ability.optional(),
      order: z.number().int().optional(),
      group: z.string().optional(),
      section: z.enum(['everyday', 'setup']).optional(),
      count: z.string().optional(),
      hideEmpty: z.boolean().optional(),
      attention: z.string().optional(),
      match: z.string().optional(),
      // A page reached from another page: it keeps its own ability and address, and is not in the menu.
      unlisted: z.boolean().optional(),
      // Another entry of the same menu that leads to the same work: whoever may open it is not shown this one (UI-45).
      unlistedFor: z.string().optional(),
      // A tab of a module's page in Admin: the console entries or groups whose settings window shows it.
      settingsIn: z.array(z.string()).min(1).optional(),
      // A console entry drawn as a tab of an area (core.navigation-area) instead of a sidebar entry (UI-42).
      area: z.string().optional(),
      // An account entry where somebody who is not a member learns how to become one: the members' area sends them there.
      forNonMembers: z.boolean().optional(),
    }).strict()
      .refine(e => !e.forNonMembers || e.menu === 'account', { message: 'only an account entry may be forNonMembers', path: ['forNonMembers'] })
      .refine(e => e.ability !== 'signed-in' || e.menu === 'account', { message: "only an account entry may give ability 'signed-in'", path: ['ability'] })
      .refine(e => !e.hideEmpty || e.count !== undefined, { message: 'hideEmpty needs a count', path: ['hideEmpty'] })
      .refine(e => e.menu !== 'admin' || e.group !== undefined || e.to === '/admin', { message: 'an admin entry names one of the admin groups; only the Overview, /admin, has none', path: ['group'] })
      .refine(e => e.menu !== 'account' || e.group === undefined || e.group === 'theatre' || e.group === 'account', { message: "an account entry's group is 'theatre' or 'account'", path: ['group'] })
      .refine(e => e.attention === undefined || e.menu === 'account', { message: 'only an account entry marks things that need the person', path: ['attention'] })
      .refine(e => e.area === undefined || (e.menu === 'console' && e.section !== 'setup'), { message: 'only an everyday console entry may be a tab of an area', path: ['area'] })
      .refine(e => e.settingsIn === undefined || (e.menu === 'admin' && e.to.startsWith('/admin/modules/')), { message: "only a tab of a module's page in Admin names where the settings window shows it", path: ['settingsIn'] }),
  }),
  // A console group is declared once, by the module that owns it. A theatre's own module places its
  // group with `before` or `after`; the platform's own groups keep the fixed order. `menu: 'admin'`
  // declares one of Admin's groups instead (R-33).
  'core.navigation-group': point({
    kind: 'data',
    schema: z.object({
      id: z.string(),
      menu: z.enum(['console', 'admin']).optional(),
      icon: z.string(),
      order: z.number().int().optional(),
      before: z.string().optional(),
      after: z.string().optional(),
    }).strict(),
  }),
  // Several console entries under one sidebar entry (UI-42): the area is declared once, by the module
  // that owns it, in one console group; entries of any module name it with `area`.
  'core.navigation-area': point({
    kind: 'data',
    schema: z.object({
      id: z.string(),
      group: z.string(),
      icon: z.string(),
      order: z.number().int().optional(),
    }).strict(),
  }),
  // A record type the command palette can search: the module's own search route takes `q` and
  // answers ids; the palette shows them through the type's `core.record-resolver`, so every type
  // looks the same and the module supplies no markup.
  'core.search-source': point({
    kind: 'data',
    schema: z.object({
      id: z.string(),
      record: z.string(),
      ability,
      route: z.string().startsWith('/api/'),
      shells: z.array(z.enum(['console', 'members', 'admin'])).min(1).default(['console']),
    }).strict(),
  }),
  // A common action offered in the palette (and on an empty home): a place to go, with words that find it.
  'core.quick-action': point({
    kind: 'data',
    schema: z.object({
      id: z.string(),
      to: z.string().startsWith('/'),
      icon: z.string(),
      ability,
      keywords: z.string().optional(),
      // Its place in the palette and on the console home, lowest first.
      order: z.number().int().optional(),
    }).strict(),
  }),
  // A section of My account (or of a member's own pages, or of a person's page in the console). The
  // component is a name the app resolves; `count` with the section's own hiding is the same as an entry's.
  'core.account-section': point({
    kind: 'data',
    schema: z.object({
      id: z.string(),
      target: z.enum(['account', 'console-person']),
      side: z.enum(['audience', 'members']),
      ability,
      component: z.string(),
      order: z.number().int(),
      to: z.string().startsWith('/').optional(),
      icon: z.string().optional(),
      count: z.string().optional(),
      hideEmpty: z.boolean().optional(),
    }).strict().refine(e => !e.hideEmpty || e.count !== undefined, { message: 'hideEmpty needs a count', path: ['hideEmpty'] }),
  }),
  // A button at the top of a shell's pages, such as Governance's "Send feedback", drawn by the module's
  // own component. `shellsSetting` names a list setting whose values narrow the shells it shows in.
  'core.shell-tool': point({
    kind: 'data',
    schema: z.object({
      id: z.string(),
      component: z.string(),
      shells: z.array(z.enum(['account', 'members', 'console', 'admin', 'live'])).min(1),
      ability: ability.optional(),
      shellsSetting: z.string().optional(),
    }).strict(),
  }),
  // A card on a home page: one fact and one action, drawn by the module's own component. Cards are
  // sorted overdue, today, information, and a card whose count is zero is not shown.
  'core.home-card': point({
    kind: 'data',
    schema: z.object({
      id: z.string(),
      home: z.enum(['console', 'members', 'tonight', 'admin']),
      ability,
      component: z.string(),
      urgency: z.enum(['overdue', 'today', 'info']),
      count: z.string().optional(),
    }).strict(),
  }),
  // A tab another module adds to a record page. The owner's own tabs come first. The label is
  // `<module>.record-tabs.<name>.label`; the component receives `recordId` and nothing else.
  'core.record-tab': point({
    kind: 'data',
    schema: z.object({
      id: z.string(),
      record: z.string(),
      ability,
      onRecord: z.boolean().optional(), // shown only where the ability holds on this very record, not on any record (F-38)
      component: z.string(),
      order: z.number().int(),
      count: z.string().optional(),
      // Drawn as a section of the owner's tab of this id rather than as a tab of its own (UI-46).
      within: z.string().regex(/^[a-z][a-z0-9-]*$/).optional(),
      // Stands in the place of the owner's tab of this id, which is then not drawn (UI-47).
      replaces: z.string().regex(/^[a-z][a-z0-9-]*$/).optional(),
    }).strict(),
  }),
  // One fact another module adds to a record's summary strip, after the owner's own. Read-only: the
  // component receives `recordId` and nothing else, and says its own label and value.
  'core.record-fact': point({
    kind: 'data',
    schema: z.object({ id: z.string(), record: z.string(), ability, component: z.string(), order: z.number().int() }).strict(),
  }),
  // One line another module adds to a record's side-panel checklist ("Prices set" on a production).
  // It reports only; whether a missing line stops anything stays the owner's own rule. The file
  // exports { record, ability, order, check(recordId) }.
  'core.record-check': point({ kind: 'code', contract: 'record-check' }),
  // A column another module adds to a list, after the owner's own. The component receives the list
  // id, the page's query and the row's id, and fetches once for the page. The label is
  // `<module>.list-columns.<name>.label`.
  'core.list-column': point({
    kind: 'data',
    schema: z.object({ id: z.string(), list: z.string(), ability, component: z.string(), order: z.number().int() }).strict(),
  }),
  // A registered count, shown beside a menu entry or on a card. A module registers its own; another
  // module's is named by it. The contribution says how to count for the person asking.
  'core.count': point({ kind: 'code', contract: 'count' }),
  // A figure a module answers about its own records, as keys and numbers, read only through
  // readMeasure so core checks the question, the reader and the answer (Reports spec, M1 to M11).
  'core.measure': point({ kind: 'code', contract: 'measure' }),
  // Figures per person, members-side only, read by Reports alone with every read audited (R3-27).
  'core.person-measure': point({ kind: 'code', contract: 'person-measure' }),
  // A figure beside each of tonight's performances on the Tonight hub (sold, in, taken at the tills),
  // read for one performance and left out for anyone without its ability there.
  'core.tonight-figure': point({ kind: 'code', contract: 'tonight-figure' }),
  // A headline figure, with an optional chart, on the console home's grid, read for the person asking.
  'core.home-figure': point({ kind: 'code', contract: 'home-figure' }),
  // Something on My account's overview that needs the person (an address to confirm, a renewal
  // that is open), for the person asking. A notice that fails is left out, never the page.
  'core.account-notice': point({ kind: 'code', contract: 'account-notice' }),
  // What the person has coming (a performance they hold tickets for, a shift they are on), for My
  // account's Upcoming card, so core lists other modules' things without importing them.
  'core.upcoming': point({ kind: 'code', contract: 'upcoming' }),
  // The bar on public and members' pages while the person is on shift (UI-05); the first answer wins.
  'core.on-shift-bar': point({ kind: 'code', contract: 'on-shift-bar' }),
  // Short billing lines on a production's public page, such as "By arrangement with" (C-75). Public data only.
  'core.public-lines': point({ kind: 'code', contract: 'public-lines' }),
  // A short note under a field on one of core's records, such as a company name another module keeps in step.
  'core.field-note': point({ kind: 'code', contract: 'field-note' }),
  // A switched-on module's first steps, after core's own on "Get your theatre ready" (M6).
  'core.setup-step': point({ kind: 'code', contract: 'setup-step' }),
  'core.health-check': point({ kind: 'code', contract: 'health-check' }),
  // A season's own public words (C-67), such as a festival's "event" for production.
  'core.public-wording': point({ kind: 'code', contract: 'public-wording' }),
  // The per-record credentials a record in use lacks, for its module's "Set up" card.
  'core.credential-use': point({ kind: 'code', contract: 'credential-use' }),
  // A role made the first time its module is switched on, so a fresh install has the usual ones. The
  // key is the role's key: a theatre that has a role of that key already (archived too) keeps its own.
  // From then on the role is the theatre's to change or archive. Abilities a module that is absent
  // declares are left out.
  'core.role-preset': point({
    kind: 'data',
    schema: z.object({
      id: z.string().regex(/^[a-z][a-z0-9-]*\.[a-z0-9-]+$/),
      key: z.string().regex(/^[a-z][a-z0-9-]*$/),
      name: z.string().min(1).max(60), // not-policy: as a role's name
      description: z.string().max(300).optional(), // not-policy: as a role's description
      abilities: z.array(z.string()).min(1),
      opensMembersArea: z.boolean().optional(),
    }).strict(),
  }),
  /** A source of verdicts on stored conditions, under its module's id (Formats tab, Requirements). */
  'core.requirement': point({ kind: 'code', contract: 'requirement-source' }),
  'core.erasure-handler': point({ kind: 'code', contract: 'erasure-handler' }),
  'core.record-resolver': point({ kind: 'code', contract: 'record-resolver' }),
  // A line of the privacy notice's "what we hold" table that the schema cannot say for itself: what
  // is held, why, the lawful basis in plain words, and for how long. `keptFor` is words, or the key
  // of a quotable duration setting, whose live value is shown.
  'core.privacy-record': point({
    kind: 'data',
    schema: z.object({ id: z.string(), holds: z.string(), why: z.string(), basis: z.string().optional(), keptFor: z.string(), order: z.number().int().optional() }).strict(),
  }),
  // A policy: a page at /policies/<id> put together from the sections every module that is on keeps
  // in content/policies/<id>/. `accepted` says where a person agrees to it, for terms; a notice is
  // shown and never agreed to.
  'core.policy': point({
    kind: 'data',
    schema: z.object({
      id: z.string().regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/),
      title: z.string().min(1).max(60), // not-policy: a page title's bound
      // One line under the title on /policies, saying what the policy covers.
      summary: z.string().max(200).optional(), // not-policy: a one-line summary's bound
      order: z.number().int(),
      kind: z.enum(['notice', 'terms', 'rules', 'statement']),
      accepted: z.enum(['sign-up', 'checkout', 'joining']).optional(),
    }).strict().refine(p => p.accepted === undefined || p.kind === 'terms', { message: 'only terms are accepted', path: ['accepted'] }),
  }),
  // A value a policy quotes with :fact{name="<id>"} or tests in a condition, worked out from the
  // system's state where no setting holds it (which card providers are connected).
  'core.policy-fact': point({ kind: 'code', contract: 'policy-fact' }),
  // Something kept in a visitor's browser, for the cookies table of the privacy notice. `lasts` is
  // words, or the key of a quotable duration setting. `staff` marks what only console screens keep.
  'core.browser-storage': point({
    kind: 'data',
    schema: z.object({
      id: z.string(),
      names: z.array(z.string()).min(1),
      kind: z.enum(['cookie', 'storage']),
      purpose: z.string(),
      lasts: z.string().optional(),
      essential: z.boolean(),
      staff: z.boolean().optional(),
      order: z.number().int().optional(),
    }).strict().refine(e => e.kind === 'storage' || e.lasts !== undefined, { message: 'a cookie says how long it lasts', path: ['lasts'] }),
  }),
  // A company personal data is shared with, for the privacy notice. `when` is a policy condition
  // (module="payments"; fact="payments.stripe" is="true"): the line shows only while it holds.
  // `cookies` says when and why it sets cookies of its own, if it does.
  'core.supplier': point({
    kind: 'data',
    schema: z.object({
      id: z.string(),
      name: z.string(),
      purpose: z.string(),
      when: z.string().optional(),
      cookies: z.object({ when: z.string(), purpose: z.string() }).strict().optional(),
      order: z.number().int().optional(),
    }).strict(),
  }),
}
