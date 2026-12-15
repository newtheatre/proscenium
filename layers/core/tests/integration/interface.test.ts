// The interface's server seam: who may open an address (guard order), what navigation each viewer
// is shown, who counts as a member or as console staff, and the generated settings endpoints.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import access from '../../server/api/core/access.get'
import navigation from '../../server/api/core/navigation.get'
import accountSections from '../../server/api/core/account-sections.get'
import accountNotices from '../../server/api/core/account-notices.get'
import home from '../../server/api/core/home.get'
import recordTabs from '../../server/api/core/record-tabs.get'
import history from '../../server/api/core/history.get'
import putModule from '../../server/api/core/modules/[id].put'
import viewer from '../../server/api/core/viewer.get'
import settingsGet from '../../server/api/core/settings/index.get'
import settingsPut from '../../server/api/core/settings/index.put'
import settingsSearch from '../../server/api/core/settings/index-search.get'
import moduleTabs from '../../server/api/core/modules/[id]/tabs.get'
import settingsWindow from '../../server/api/core/settings-window.get'
import gettingReady from '../../server/api/core/getting-ready.get'
import { resetRateLimits } from '#kit/ratelimit'
import { useSetting } from '#kit/settings-store'
import notificationTopics from '../../server/contributions/core.count/notification-topics'
import gettingReadyCount from '../../server/contributions/core.count/getting-ready'
import { setup } from '../../../../tests/fixtures/modules/seats/server/contributions/core.setup-step/first-performance'
import { call, env, inContext, person, server, setModule } from '../../../../tests/integration/helpers'

const handle = server({
  'GET /api/core/access': access,
  'GET /api/core/navigation': navigation,
  'GET /api/core/viewer': viewer,
  'PUT /api/core/modules/:id': putModule,
  'GET /api/core/home': home,
  'GET /api/core/record-tabs': recordTabs,
  'GET /api/core/history': history,
  'GET /api/core/account-sections': accountSections,
  'GET /api/core/account-notices': accountNotices,
  'GET /api/core/settings': settingsGet,
  'PUT /api/core/settings': settingsPut,
  'GET /api/core/settings/index': settingsSearch,
  'GET /api/core/modules/:id/tabs': moduleTabs,
  'GET /api/core/settings-window': settingsWindow,
  'GET /api/core/getting-ready': gettingReady,
})

const staff = () => person(['gallery.sample.view', 'gallery.sample.manage'])
const reader = () => person(['gallery.sample.view'])
const audience = () => person([])

beforeAll(() => setModule('gallery', true))
afterAll(() => setModule('gallery', false))
afterEach(() => resetRateLimits())

const decide = async (path: string, actor?: ReturnType<typeof person>) => (await (await call(handle, 'GET', `/api/core/access?path=${encodeURIComponent(path)}`, { actor })).json()) as { decision: string, refusal?: { code: string, remedy?: string, detail?: Record<string, string> } }

describe('the guard for addresses under a shell (UI-07, UI-08)', () => {
  it('lets anyone open a page outside the shells', async () => {
    expect((await decide('/whats-on')).decision).toBe('allow')
  })

  it('sends a signed-out visitor to sign in', async () => {
    expect((await decide('/console/gallery/list')).decision).toBe('sign-in')
    expect((await decide('/account')).decision).toBe('sign-in')
  })

  it('tells someone with no business in the console that the page does not exist', async () => {
    expect((await decide('/console/gallery/list', audience())).decision).toBe('not-found')
    expect((await decide('/console', audience())).decision).toBe('not-found')
  })

  it('sends someone whose only work is in live mode from the console to Tonight', async () => {
    const steward = person(['gallery.sample.manage'])
    expect(await decide('/console', steward)).toEqual({ decision: 'redirect', to: '/live' })
    expect(await decide('/console/gallery/list', steward)).toEqual({ decision: 'redirect', to: '/live' })
    expect((await decide('/live', steward)).decision).toBe('allow')
  })

  it('tells someone in the console who lacks the ability why, and what would let them through', async () => {
    const result = await decide('/console/gallery/denied', reader())
    expect(result.decision).toBe('refused')
    expect(result.refusal?.code).toBe('core.access.denied')
    expect(result.refusal?.remedy).toBeTruthy()
    // The screen draws the refusal in the shell, naming the permission that would open it (interface review 3.2).
    expect(result.refusal?.detail).toEqual({ ability: 'gallery.abilities.sample.admin.label' })
  })

  it('treats an address no entry covers as not found, even for staff', async () => {
    expect((await decide('/console/gallery/nothing-here', staff())).decision).toBe('not-found')
  })

  it('lets staff open the screens they hold the ability for, and the console home', async () => {
    expect((await decide('/console/gallery/form', staff())).decision).toBe('allow')
    expect((await decide('/console', reader())).decision).toBe('allow')
  })

  it('opens a screen for someone who holds its ability but must confirm it is you, so a reload is not refused', async () => {
    // Site settings are privileged: a strong sign-in, confirmed recently. The API asks for that when
    // the screen loads or saves, where the browser can confirm in place; a server render cannot.
    const stale = person(['core.settings.manage'], { reassertedAt: 1 })
    const basic = person(['core.settings.manage'], { assurance: 'basic' })
    expect((await decide('/admin/theatre', stale)).decision).toBe('allow')
    expect((await decide('/admin/theatre', basic)).decision).toBe('allow')
    // And its fields are editable: confirming is asked when saving, not when loading.
    const loaded = (await (await call(handle, 'GET', '/api/core/settings?page=core.theatre', { actor: stale })).json()) as { settings: { key: string, managed: boolean, canChange: boolean, changeAbility: string }[] }
    const held = loaded.settings.filter(s => !s.managed && s.changeAbility === 'core.settings.manage')
    expect(held.length).toBeGreaterThan(0)
    expect(held.every(s => s.canChange)).toBe(true)
  })

  it('lets any signed-in person open their account', async () => {
    expect((await decide('/account/gallery', audience())).decision).toBe('allow')
  })
})

describe('navigation and the viewer', () => {
  it('shows each person only the entries they may open, with the groups in the fixed order', async () => {
    const body = await (await call(handle, 'GET', '/api/core/navigation?shell=console', { actor: staff() })).json() as { groups: { id: string, everyday: { id: string }[], setup: { id: string }[] }[] }
    const ids = body.groups.map(g => g.id)
    expect(ids).toContain('gallery')
    expect(ids).not.toContain('system') // nothing of core's is theirs to open
    const gallery = body.groups.find(g => g.id === 'gallery')!
    expect(gallery.everyday.map(e => e.id)).toEqual(['gallery.list', 'gallery.shows', 'gallery.form', 'gallery.hand-form', 'gallery.choices', 'gallery.record', 'gallery.feedback', 'gallery.drafts', 'gallery.forms-cases'])
    // Its settings are a tab of its page in Admin, opened from the console by the cog, not a console screen.
    expect(gallery.setup.map(e => e.id)).toEqual(['gallery.steps'])
    expect(gallery.setup.map(e => e.id)).not.toContain('gallery.denied')
  })

  it('names each console group\'s section, a theatre\'s own group taking the section of the group it is placed after (UI-50)', async () => {
    const body = await (await call(handle, 'GET', '/api/core/navigation?shell=console', { actor: person(['gallery.sample.view', 'core.account.read']) })).json() as { groups: { id: string, section?: string }[] }
    expect(Object.fromEntries(body.groups.map(g => [g.id, g.section]))).toEqual({ gallery: 'shows', people: 'people' })
  })

  it('carries an area with its group, and each of its tabs names it (UI-42)', async () => {
    const body = await (await call(handle, 'GET', '/api/core/navigation?shell=console', { actor: staff() })).json() as { groups: { id: string, areas?: { id: string, label: string, order: number }[], everyday: { id: string, area?: string }[] }[] }
    const gallery = body.groups.find(g => g.id === 'gallery')!
    // The area has no order of its own, so it sits where its first tab would.
    expect(gallery.areas).toEqual([{ id: 'gallery.forms', label: 'gallery.navigation.areas.forms.label', icon: 'i-lucide-square-pen', order: 20 }])
    expect(gallery.everyday.filter(e => e.area).map(e => [e.id, e.area])).toEqual([['gallery.form', 'gallery.forms'], ['gallery.hand-form', 'gallery.forms']])
    expect(body.groups.filter(g => g.id !== 'gallery').flatMap(g => g.areas ?? [])).toEqual([])
  })

  it('answers a shell the viewer has no business in exactly as a missing page', async () => {
    expect((await call(handle, 'GET', '/api/core/navigation?shell=console', { actor: audience() })).status).toBe(404)
    expect((await call(handle, 'GET', '/api/core/navigation?shell=console')).status).toBe(404)
  })

  it('leaves out an entry the viewer may not open, and with it its group', async () => {
    const body = await (await call(handle, 'GET', '/api/core/navigation?shell=console', { actor: person(['gallery.sample.view']) })).json() as { groups: { id: string, setup: { id: string }[] }[] }
    expect(body.groups.find(g => g.id === 'gallery')?.setup.map(e => e.id)).toEqual(['gallery.steps'])
    expect(body.groups.map(g => g.id)).not.toContain('system')
  })

  it('describes a signed-out visitor, an audience account and console staff', async () => {
    const out = await (await call(handle, 'GET', '/api/core/viewer')).json() as { signedIn: boolean, sides: string[] }
    expect(out).toMatchObject({ signedIn: false, sides: ['audience'] })
    const aud = await (await call(handle, 'GET', '/api/core/viewer', { actor: audience() })).json() as { signedIn: boolean, sides: string[] }
    expect(aud).toMatchObject({ signedIn: true, sides: ['audience'] })
    const sam = await (await call(handle, 'GET', '/api/core/viewer', { actor: staff() })).json() as { sides: string[] }
    expect(sam.sides).toEqual(['audience', 'console', 'live'])
  })
})

describe('the generated settings page (UI-14)', () => {
  it('shows who may change each setting and refuses someone who may not see the page', async () => {
    const ok = await call(handle, 'GET', '/api/core/settings?module=gallery', { actor: staff() })
    expect(ok.status).toBe(200)
    expect(await call(handle, 'GET', '/api/core/settings?module=gallery', { actor: audience() }).then(r => r.status)).toBe(404)
    expect(await call(handle, 'GET', '/api/core/settings?module=nothing', { actor: staff() }).then(r => r.status)).toBe(404)
  })

  it('saves a section in one go and records it, or changes nothing when one value is refused', async () => {
    const actor = staff()
    const saved = await call(handle, 'PUT', '/api/core/settings', { actor, body: { changes: [{ key: 'gallery.demo.title', value: 'Macbeth' }, { key: 'gallery.demo.limit', value: 4 }] } })
    expect(saved.status).toBe(200)
    const refused = await call(handle, 'PUT', '/api/core/settings', { actor, body: { changes: [{ key: 'gallery.demo.title', value: 'Othello' }, { key: 'gallery.demo.limit', value: 99 }] } })
    expect(refused.status).toBeGreaterThanOrEqual(400)
    const now = await (await call(handle, 'GET', '/api/core/settings?module=gallery', { actor })).json() as { settings: { key: string, value: unknown }[] } | { key: string, value: unknown }[]
    const list = Array.isArray(now) ? now : now.settings
    expect(list.find(s => s.key === 'gallery.demo.title')?.value).toBe('Macbeth')
    const reset = await call(handle, 'PUT', '/api/core/settings', { actor, body: { changes: [{ key: 'gallery.demo.title', reset: true }, { key: 'gallery.demo.limit', reset: true }] } })
    expect(reset.status).toBe(200)
  })

  it('refuses a change by someone without the ability for that setting', async () => {
    const response = await call(handle, 'PUT', '/api/core/settings', { actor: reader(), body: { changes: [{ key: 'gallery.demo.title', value: 'Nope' }] } })
    expect(response.status).toBe(403)
  })
})

describe("a module's page in Admin", () => {
  type Tabs = { tabs: { id: string, label: string, to: string, page: string | null }[] }
  const tabs = async (id: string, actor: ReturnType<typeof person>) => (await (await call(handle, 'GET', `/api/core/modules/${id}/tabs`, { actor })).json()) as Tabs
  const viewerOf = () => person(['core.health.view'])

  it('has the module\'s settings as its first tab and About last, as far as the viewer may open them', async () => {
    const both = person(['core.health.view', 'gallery.sample.manage'])
    expect((await tabs('gallery', both)).tabs.map(t => `${t.label} ${t.to} ${t.page}`)).toEqual([
      'core.modules.tab.settings /admin/modules/gallery gallery.admin',
      'core.modules.tab.about /admin/modules/gallery/about null',
    ])
    expect((await tabs('gallery', staff())).tabs.map(t => t.page)).toEqual(['gallery.admin'])
    expect((await tabs('gallery', viewerOf())).tabs.map(t => t.to)).toEqual(['/admin/modules/gallery/about'])
    expect((await call(handle, 'GET', '/api/core/modules/nothing/tabs', { actor: staff() })).status).toBe(404)
  })

  it('keeps its tabs out of the sidebar, and they do not open Admin for console staff', async () => {
    const admin = person(['core.settings.manage', 'core.modules.manage', 'gallery.sample.manage'])
    const nav = await (await call(handle, 'GET', '/api/core/navigation?shell=admin', { actor: admin })).json() as { groups: { id: string, everyday: { to: string }[] }[] }
    expect(nav.groups.find(g => g.id === 'modules')?.everyday.map(e => e.to)).toEqual(['/admin/modules'])
    expect((await decide('/admin/modules/gallery', admin)).decision).toBe('allow')
    // Console staff are sent to the same screen in the console's settings window; anyone else finds nothing.
    expect(await decide('/admin/modules/gallery?setting=gallery.demo.title', staff())).toEqual({ decision: 'redirect', to: `/console?settings=gallery&screen=${encodeURIComponent('/admin/modules/gallery?setting=gallery.demo.title')}` })
    expect((await decide('/admin/modules/gallery', audience())).decision).toBe('not-found')
    expect((await decide('/admin/modules/gallery/about', viewerOf())).decision).toBe('allow')
    expect((await decide('/admin/modules/gallery', viewerOf())).decision).toBe('refused')
  })

  it('sends console staff who search for a setting to the console\'s settings window, and an administrator to the page', async () => {
    type Index = { settings: { key: string, to: string }[] }
    const index = async (actor: ReturnType<typeof person>) => ((await (await call(handle, 'GET', '/api/core/settings/index', { actor })).json()) as Index).settings.find(s => s.key === 'gallery.demo.title')?.to
    expect(await index(staff())).toBe('/console?settings=gallery')
    expect(await index(person(['core.settings.manage', 'gallery.sample.manage']))).toBe('/admin/modules/gallery')
  })

  it('never offers a setting the system keeps, such as the brand\'s revision or its logos', async () => {
    const found = ((await (await call(handle, 'GET', '/api/core/settings/index', { actor: person(['core.branding.edit']) })).json()) as { settings: { key: string }[] }).settings.map(s => s.key)
    expect(found).toContain('core.brand.accent')
    expect(found).not.toContain('core.brand.revision')
    expect(found).not.toContain('core.brand.logo')
    expect(found).not.toContain('core.brand.logo-dark')
  })
})

describe("core's settings", () => {
  it('put Programme and People on Core\'s page in Admin, which console staff open from the cog', async () => {
    const programmer = person(['core.programme.configure', 'core.identity-settings.manage'])
    const tabs = (await (await call(handle, 'GET', '/api/core/modules/core/tabs', { actor: programmer })).json()) as { tabs: { to: string, page: string | null }[] }
    expect(tabs.tabs.map(t => `${t.to} ${t.page}`)).toEqual(['/admin/modules/core core.programme', '/admin/modules/core/people core.people', '/admin/modules/core/run-presets null'])
    // Someone who may change only the programme's settings has no business in Admin.
    expect((await decide('/admin/modules/core', person(['core.programme.configure']))).decision).toBe('not-found')
  })

  it('a module that ships vocabularies has a Lists tab, for whoever looks after vocabularies', async () => {
    const tabsOf = async (module: string, actor: ReturnType<typeof person>) => ((await (await call(handle, 'GET', `/api/core/modules/${module}/tabs`, { actor })).json()) as { tabs: { to: string }[] }).tabs.map(t => t.to)
    expect(await tabsOf('core', person(['core.vocabulary.manage']))).toEqual(['/admin/modules/core/lists'])
    expect(await tabsOf('core', person(['core.programme.configure']))).not.toContain('/admin/modules/core/lists')
    // Facts are a tab of Roles now, so the old address is covered by no entry of its own.
    expect((await decide('/admin/roles/automatic', person(['core.role.read']))).decision).toBe('allow')
  })

  it('show in the settings window only where they belong: the cog on a page opens that page\'s tabs', async () => {
    type Window = { name: string, tabs: { id: string, to: string }[] }
    const window = async (scope: string, actor: ReturnType<typeof person>) => (await (await call(handle, 'GET', `/api/core/settings-window?for=${scope}`, { actor })).json()) as Window
    const everything = person(['core.programme.configure', 'core.identity-settings.manage', 'core.season.manage', 'core.closure.manage', 'core.venue.manage'])
    // Productions: the programme's settings, run presets and venues (seasons are a console list); the calendar: the programme's settings, venues and closures.
    expect(await window('core.productions', everything)).toEqual({ name: 'core.navigation.groups.programme.label', tabs: [expect.objectContaining({ to: '/admin/modules/core' }), expect.objectContaining({ to: '/admin/modules/core/run-presets' }), expect.objectContaining({ to: '/admin/modules/core/venues' })] })
    expect((await window('core.calendar', everything)).tabs.map(t => t.to)).toEqual(['/admin/modules/core', '/admin/modules/core/venues', '/admin/modules/core/closures'])
    expect((await window('core.people', everything)).tabs.map(t => t.to)).toEqual(['/admin/modules/core/people'])
    // A module that names nowhere shows all its tabs on its own pages, and is named after itself.
    expect(await window('gallery.list', staff())).toEqual({ name: 'gallery.module.name', tabs: [expect.objectContaining({ to: '/admin/modules/gallery' })] })
    // A module id is every tab of that module, for an Admin address opened from the console.
    expect((await window('core', everything)).tabs.map(t => t.to)).toEqual(['/admin/modules/core', '/admin/modules/core/people', '/admin/modules/core/run-presets', '/admin/modules/core/venues', '/admin/modules/core/closures'])
    expect((await call(handle, 'GET', '/api/core/settings-window?for=nothing.here', { actor: everything })).status).toBe(404)
    // A producer who may change none of it gets no tabs, so the console shows no cog (L39).
    const producer = person(['core.production.create', 'core.production.publish', 'core.performance.schedule'])
    expect((await window('core.productions', producer)).tabs).toEqual([])
  })

  it('have no console page of their own: each group is on one page, mostly in Admin', async () => {
    const organiser = person(['core.organisation.edit', 'core.settings.manage'])
    expect((await decide('/console/system/settings', organiser)).decision).toBe('not-found')
    expect((await decide('/console/core/settings', organiser)).decision).toBe('not-found')
    expect((await decide('/admin/theatre', organiser)).decision).toBe('allow')
    expect((await decide('/admin/advanced', organiser)).decision).toBe('allow')
  })

  it('carry a renamed key\'s value, and the old key still answers', async () => {
    await env.DB.prepare('INSERT INTO core_settings (key, value, updated_at) VALUES (?, ?, 0)').bind('core.notifications.max-attempts', '3').run()
    try {
      const actor = person(['core.notification.configure'])
      const page = await (await call(handle, 'GET', '/api/core/settings?page=core.advanced', { actor })).json() as { settings: { key: string, value: unknown, overridden: boolean }[] }
      expect(page.settings.find(s => s.key === 'core.delivery.max-attempts')).toMatchObject({ value: 3, overridden: true })
      expect(page.settings.map(s => s.key)).not.toContain('core.notifications.max-attempts')
      expect(await inContext(() => useSetting('core.notifications.max-attempts' as never))).toBe(3)
      // Changing it under the new name settles it: the old key's row goes.
      expect((await call(handle, 'PUT', '/api/core/settings', { actor, body: { changes: [{ key: 'core.delivery.max-attempts', value: 4 }] } })).status).toBe(200)
      expect(await env.DB.prepare('SELECT key, value FROM core_settings WHERE key LIKE ?').bind('core.%.max-attempts').all().then(r => r.results)).toEqual([{ key: 'core.delivery.max-attempts', value: '4' }])
    }
    finally {
      await env.DB.prepare('DELETE FROM core_settings WHERE key LIKE ?').bind('core.%.max-attempts').run()
    }
  })
})

describe('Admin (R-33)', () => {
  const admin = () => person(['core.settings.manage'])
  type Settings = { page: { id: string, to: string } | null, settings: { key: string, module: string, page: string | null, screen: string | null, scope: string }[] }
  const settings = async (query: string, actor = admin()) => (await call(handle, 'GET', `/api/core/settings?${query}`, { actor }))

  it('opens to a person who holds the ability of an admin entry, and is not found for anyone else', async () => {
    expect((await decide('/admin', admin())).decision).toBe('allow')
    expect((await decide('/admin/advanced', admin())).decision).toBe('allow')
    // Console staff are told they have no access, and whom to ask, rather than that it does not exist.
    expect(await decide('/admin', staff())).toEqual({ decision: 'refused', refusal: expect.objectContaining({ code: 'core.access.no-admin' }) })
    expect(await decide('/admin/advanced', staff())).toEqual({ decision: 'refused', refusal: expect.objectContaining({ code: 'core.access.no-admin' }) })
    expect((await decide('/admin/advanced', audience())).decision).toBe('not-found')
    expect((await decide('/admin')).decision).toBe('sign-in')
  })

  it('gives each page of settings an entry in its group, and nothing in the console', async () => {
    const nav = await (await call(handle, 'GET', '/api/core/navigation?shell=admin', { actor: admin() })).json() as { groups: { id: string, everyday: { id: string, to: string }[] }[] }
    const entries = Object.fromEntries(nav.groups.map(g => [g.id, g.everyday.map(e => `${e.id} ${e.to}`)]))
    expect(entries.theatre).toEqual(['core.theatre-settings /admin/theatre', 'core.branding-settings /admin/branding'])
    expect(entries.access).toEqual(['core.sign-in-settings /admin/sign-in'])
    expect(entries.upkeep).toContain('core.advanced-settings /admin/advanced')
    expect(Object.values(entries).flat().join(' ')).not.toContain('/admin/settings')
    // Nothing of theirs is left in the console, so it is no business of theirs.
    expect((await call(handle, 'GET', '/api/core/navigation?shell=console', { actor: admin() })).status).toBe(404)
  })

  it('answers by page and by screen, every item naming its home', async () => {
    const advanced = await (await settings('page=core.advanced')).json() as Settings
    expect(advanced.page).toMatchObject({ id: 'core.advanced', to: '/admin/advanced' })
    expect(advanced.settings.map(s => s.key)).toEqual(expect.arrayContaining(['core.units.set-rows-limit', 'core.rate-limits.sign-in', 'core.delivery.stuck-after']))
    expect(new Set(advanced.settings.map(s => s.page))).toEqual(new Set(['core.advanced']))
    const email = await (await settings('screen=/admin/email', person(['core.sender.manage']))).json() as Settings
    expect(email.settings.map(s => s.key).sort()).toEqual(['core.notifications.digest-day', 'core.notifications.digest-time', 'core.notifications.email-footer', 'core.notifications.sending-domain', 'core.notifications.sending-label', 'core.notifications.verified-domain'])
    // The Email screen draws all of them (C-59), so none is left on the Theatre page.
    const theatre = await (await settings('page=core.theatre', person(['core.settings.manage', 'core.sender.manage']))).json() as Settings
    expect(theatre.settings.map(s => s.key).filter(k => k.startsWith('core.notifications.'))).toEqual([])
    expect(new Set(email.settings.map(s => s.screen))).toEqual(new Set(['/admin/email']))
    // Until an address is recorded, the site's address offers the one the page came on.
    const origin = (await (await settings('page=core.theatre')).json() as { settings: { key: string, suggestion: string | null }[] }).settings.find(s => s.key === 'core.site.origin')
    expect(origin?.suggestion).toMatch(/^https?:\/\/[^/]+$/)
    expect((await settings('page=core.advanced', staff())).status).toBe(404)
    expect((await settings('page=core.advanced&scope=site')).status).toBe(422) // one page, screen or module at a time
  })

  it('still answers the older module and scope form, leaving out what a bespoke screen manages', async () => {
    const site = await (await settings('scope=site', person(['core.settings.manage', 'core.sender.manage']))).json() as Settings
    expect(site.settings.every(s => s.scope === 'site')).toBe(true)
    expect(site.settings.map(s => s.key)).toContain('core.units.set-rows-limit')
    expect(site.settings.map(s => s.key)).not.toContain('core.notifications.sending-domain')
    // Core's Programme and People settings are tabs of its page in Admin, so nothing of core's is left in the console.
    const people = await (await settings('module=core&scope=site', person(['core.identity-settings.manage', 'core.programme.configure']))).json() as Settings
    expect([...new Set(people.settings.map(s => s.page))]).toEqual(expect.arrayContaining(['core.people', 'core.programme']))
    expect((await settings('module=core&scope=module', person(['core.programme.configure']))).status).toBe(404)
    expect((await settings('scope=module')).status).toBe(422) // a scope of 'module' needs a module
  })
})

describe('counts and hideEmpty (UI-04)', () => {
  const sections = async (actor: ReturnType<typeof person>) => (await (await call(handle, 'GET', '/api/core/account-sections', { actor })).json() as { sections: { id: string, count?: number }[] }).sections
  const entries = async () => (await (await call(handle, 'GET', '/api/core/navigation?shell=console', { actor: staff() })).json() as { groups: { id: string, everyday: { id: string, count?: number }[] }[] }).groups.find(g => g.id === 'gallery')!.everyday

  it('shows an entry with its count while there is something to count', async () => {
    const drafts = (await entries()).find(e => e.id === 'gallery.drafts')
    expect(drafts?.count).toBe(3)
  })

  it('leaves an empty entry out of the menu, but still opens its address', async () => {
    const actor = staff()
    await call(handle, 'PUT', '/api/core/settings', { actor, body: { changes: [{ key: 'gallery.demo.open', value: false }] } })
    try {
      expect((await entries()).map(e => e.id)).not.toContain('gallery.drafts')
      expect((await decide('/console/gallery/drafts', actor)).decision).toBe('allow')
    }
    finally {
      await call(handle, 'PUT', '/api/core/settings', { actor, body: { changes: [{ key: 'gallery.demo.open', reset: true }] } })
    }
  })

  it('lists account sections for the person, in order, and drops an empty one', async () => {
    const actor = audience()
    // The gallery's own sections; identity's (the access scheme) show beside them.
    const gallery = async () => (await sections(actor)).map(s => s.id).filter(id => id.startsWith('gallery.'))
    expect(await gallery()).toEqual(['gallery.tickets', 'gallery.drafts'])
    const admin = staff()
    await call(handle, 'PUT', '/api/core/settings', { actor: admin, body: { changes: [{ key: 'gallery.demo.open', value: false }] } })
    try {
      expect(await gallery()).toEqual(['gallery.tickets'])
    }
    finally {
      await call(handle, 'PUT', '/api/core/settings', { actor: admin, body: { changes: [{ key: 'gallery.demo.open', reset: true }] } })
    }
  })

  it('refuses account sections to someone signed out', async () => {
    expect((await call(handle, 'GET', '/api/core/account-sections')).status).toBe(401)
  })
})

describe("My account's menu and what needs the person", () => {
  type Item = { id: string, group?: string, attention?: number }
  const menu = async (actor: ReturnType<typeof person>) => (await (await call(handle, 'GET', '/api/core/navigation?shell=account', { actor })).json() as { items: Item[] }).items
  const notices = async (actor: ReturnType<typeof person>) => (await (await call(handle, 'GET', '/api/core/account-notices', { actor })).json() as { notices: { key: string, tone: string, title: string, params?: Record<string, string>, to?: string }[] }).notices

  async function withAddress(actor: ReturnType<typeof person>, verified: boolean) {
    const at = Date.now()
    await env.DB.prepare('INSERT OR IGNORE INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)').bind(actor.accountId, 'Alex Rivers', at, at).run()
    await env.DB.prepare('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'self\', ?)')
      .bind(`aem_${crypto.randomUUID().slice(0, 20)}`, actor.accountId, `alex-${crypto.randomUUID().slice(0, 8)}@example.org`, verified ? at : null, at).run()
  }

  it("puts the theatre's entries before the account's upkeep, an entry with no group at the theatre", async () => {
    const items = await menu(audience())
    expect(items.find(i => i.id === 'core.account-details')?.group).toBe('account')
    expect(items.find(i => i.id === 'gallery.account')?.group).toBe('theatre')
  })

  it('marks Details and says which address needs confirming, and only for its owner', async () => {
    const actor = audience()
    const unconfirmed = async (who = actor) => (await notices(who)).filter(n => n.key.startsWith('core.unconfirmed-addresses:'))
    await withAddress(actor, true)
    expect((await menu(actor)).some(i => i.id === 'core.account-email')).toBe(false)
    expect((await menu(actor)).find(i => i.id === 'core.account-details')?.attention).toBeUndefined()
    expect(await unconfirmed()).toEqual([])

    await withAddress(actor, false)
    expect((await menu(actor)).find(i => i.id === 'core.account-details')?.attention).toBe(1)
    const [notice] = await unconfirmed()
    expect(notice).toMatchObject({ tone: 'warning', title: 'core.account.notices.unconfirmed.title', to: '/account/details#email' })
    expect(notice?.params?.address).toMatch(/@example\.org$/)
    expect(await unconfirmed(audience())).toEqual([])
  })

  it('leaves Notifications out of the menu for somebody with no optional messages to choose between', async () => {
    const actor = audience()
    const choices = await inContext(() => notificationTopics.value(actor))
    expect((await menu(actor)).some(i => i.id === 'core.account-notifications')).toBe(choices > 0)
    // The address still opens, as any hidden entry's does.
    expect((await decide('/account/notifications', actor)).decision).toBe('allow')
  })

  it('refuses notices to someone signed out', async () => {
    expect((await call(handle, 'GET', '/api/core/account-notices')).status).toBe(401)
  })
})

describe("the members' area (UI-03)", () => {
  it('answers not found for a person who is not a member, and for the area when it is off', async () => {
    expect((await decide('/members', audience())).decision).toBe('not-found')
    expect((await call(handle, 'GET', '/api/core/navigation?shell=members', { actor: audience() })).status).toBe(404)
    const sections = await (await call(handle, 'GET', '/api/core/account-sections?side=members', { actor: audience() })).json() as { sections: unknown[] }
    expect(sections.sections).toEqual([])
  })
})

describe('home cards, record tabs and history (UI-12, UI-16)', () => {
  const get = async (path: string, actor?: ReturnType<typeof person>) => (await (await call(handle, 'GET', path, { actor })).json())

  it('shows cards most urgent first and leaves out a card whose count is zero', async () => {
    const { cards } = await get('/api/core/home?home=console', reader())
    expect(cards.map((c: { id: string }) => c.id)).toEqual(['gallery.drafts-waiting', 'gallery.tip'])
    expect(cards[0].count).toBe(3)
  })

  it('shows nothing of a card the person may not open, and starting points only when nothing waits', async () => {
    const body = await get('/api/core/home?home=console', audience())
    expect(body.cards).toEqual([])
    expect(body.starters).toEqual([])
    const some = await get('/api/core/home?home=console', reader())
    expect(some.starters).toEqual([])
  })

  it('hides the members\' home from someone who is not a member', async () => {
    expect(await get('/api/core/home?home=members', audience())).toEqual({ cards: [], starters: [], actions: [], figures: [] })
  })

  it('gives the console home the quick actions and figures the person may use, leaving out a figure that fails', async () => {
    const body = await get('/api/core/home?home=console', reader())
    expect(body.actions.map((a: { id: string }) => a.id)).toContain('gallery.new-booking')
    expect(body.figures.map((f: { id: string }) => f.id)).toEqual(['gallery.drafts'])
    expect(body.figures[0]).toMatchObject({ value: 13, size: 'wide', to: '/console/gallery/drafts', chart: { type: 'bar' } })
    const none = await get('/api/core/home?home=console', audience())
    expect(none.actions).toEqual([])
    expect(none.figures).toEqual([])
  })

  it('lists the tabs other modules add, and none once that module is off', async () => {
    const { tabs } = await get('/api/core/record-tabs?record=gallery.production', reader())
    expect(tabs).toEqual([{ id: 'gallery.tickets', labelKey: 'gallery.record-tabs.tickets.label', component: 'GalleryTicketsTab', count: 3 }])
    expect((await get('/api/core/record-tabs?record=gallery.production', audience())).tabs).toEqual([])
    // Another module's tab, which goes when that module is switched off.
    const both = person(['gallery.sample.view', 'seats.orders.sell'])
    expect((await get('/api/core/record-tabs?record=gallery.production', both)).tabs.map((t: { id: string }) => t.id)).toEqual(['gallery.tickets', 'seats.sales'])
    const owner = person(['core.modules.manage'])
    await call(handle, 'PUT', '/api/core/modules/seats', { actor: owner, body: { on: false } })
    expect((await get('/api/core/record-tabs?record=gallery.production', both)).tabs.map((t: { id: string }) => t.id)).toEqual(['gallery.tickets'])
    await call(handle, 'PUT', '/api/core/modules/seats', { actor: owner, body: { on: true } })
  })

  it('gives a record\'s history only to someone who may see it, newest first', async () => {
    await env.DB.prepare('INSERT INTO core_audit (id, at, actor_name, actor_kind, action, record_type, record_id, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind('aud_h1', 1000, 'Sam Staff', 'person', 'create', 'gallery.production', 'prod-1', '{"field":"name"}').run()
    await env.DB.prepare('INSERT INTO core_audit (id, at, actor_name, actor_kind, action, record_type, record_id, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind('aud_h2', 2000, 'Sam Staff', 'person', 'update', 'gallery.production', 'prod-1', null).run()
    const path = '/api/core/history?type=gallery.production&id=prod-1'
    expect((await call(handle, 'GET', path)).status).toBe(401)
    expect((await call(handle, 'GET', path, { actor: reader() })).status).toBe(403)
    const { entries } = await get(path, person(['core.history.view']))
    expect(entries.map((e: { action: string }) => e.action)).toEqual(['update', 'create'])
    expect(entries[1].detail).toEqual({ field: 'name' })
  })

  it('gives Admin\'s overview "Get your theatre ready" and the email warning until they are settled', async () => {
    const ids = async (actor: ReturnType<typeof person>) => (await get('/api/core/home?home=admin', actor)).cards.map((c: { id: string }) => c.id)
    const settings = person(['core.settings.manage'])
    const sender = person(['core.sender.manage'])
    expect(await ids(settings)).toContain('core.getting-ready')
    expect(await ids(sender)).not.toContain('core.getting-ready')
    const { items } = await get('/api/core/getting-ready', settings)
    expect(items.slice(0, 8).map((i: { id: string }) => i.id)).toEqual(['name', 'time-zone', 'contact', 'email', 'branding', 'venue', 'modules', 'staff'])
    expect(items.find((i: { id: string }) => i.id === 'contact').to).toBe('/admin/theatre?setting=core.organisation.contact-email')
    expect(items.find((i: { id: string }) => i.id === 'time-zone').to).toBe('/admin/theatre?setting=core.locale.time-zone')
    expect((await call(handle, 'GET', '/api/core/getting-ready', { actor: reader() })).status).toBe(403)
    const verified = await inContext(() => useSetting('core.notifications.verified-domain'))
    expect((await ids(sender)).includes('core.email-unverified')).toBe(!verified)
  })
})

describe('"Choose the modules you need" on "Get your theatre ready"', () => {
  const settings = person(['core.settings.manage'])
  const modulesDone = async () => ((await (await call(handle, 'GET', '/api/core/getting-ready', { actor: settings })).json()).items as { id: string, done: boolean }[]).find(i => i.id === 'modules')!.done

  it('is not done by a module that setup switched on itself, only by one someone chose', async () => {
    const saved = (await env.DB.prepare('SELECT module_id, enabled FROM core_modules').all<{ module_id: string, enabled: number }>()).results
    try {
      await env.DB.prepare('UPDATE core_modules SET enabled = 0').run()
      await setModule('maintenance', true)
      expect(await modulesDone()).toBe(false)
      await setModule('seats', true)
      expect(await modulesDone()).toBe(true)
    }
    finally {
      for (const row of saved) await setModule(row.module_id, row.enabled === 1)
    }
  })
})

describe('module setup steps on "Get your theatre ready" (M6)', () => {
  const settings = person(['core.settings.manage'])
  const steps = async () => (await (await call(handle, 'GET', '/api/core/getting-ready', { actor: settings })).json()).items as { id: string, done: boolean, to: string, required: boolean, label: string }[]
  const toGo = () => inContext(() => gettingReadyCount.value(settings as never))
  afterEach(async () => {
    setup.done = false
    await setModule('seats', true)
  })

  it('lists a switched-on module\'s steps after core\'s, each done when its own check says so', async () => {
    await setModule('seats', true)
    const before = await toGo()
    const items = await steps()
    expect(items.findIndex(i => i.id === 'seats.first-performance')).toBeGreaterThanOrEqual(8)
    expect(items.find(i => i.id === 'seats.first-performance')).toEqual({ id: 'seats.first-performance', done: false, to: '/console/seats', required: true, label: 'seats.setup-steps.first-performance' })
    setup.done = true
    expect((await steps()).find(i => i.id === 'seats.first-performance')!.done).toBe(true)
    expect(await toGo()).toBe(before - 1)
    await setModule('seats', false)
    expect((await steps()).some(i => i.id === 'seats.first-performance')).toBe(false)
  })
})

describe('Admin in the viewer (R-33)', () => {
  const sides = async (actor: ReturnType<typeof person>) => (await (await call(handle, 'GET', '/api/core/viewer', { actor })).json()).sides as string[]

  it('offers the admin side to someone who holds an admin entry\'s ability, and only them', async () => {
    expect(await sides(person(['core.settings.manage']))).toContain('admin')
    expect(await sides(staff())).not.toContain('admin')
    expect(await sides(audience())).not.toContain('admin')
  })

  it('answers /admin as a missing page to someone with no admin ability, and as no access to console staff', async () => {
    expect((await decide('/admin', audience())).decision).toBe('not-found')
    expect((await decide('/admin', staff())).decision).toBe('refused')
    expect((await decide('/admin', person(['core.settings.manage']))).decision).toBe('allow')
  })
})

describe('Live mode', () => {
  const sides = async (actor: ReturnType<typeof person>) => (await (await call(handle, 'GET', '/api/core/viewer', { actor })).json()).sides as string[]

  it('opens to someone who holds the ability of a live entry, and is not found for anyone else', async () => {
    expect(await sides(staff())).toContain('live')
    expect(await sides(reader())).not.toContain('live')
    expect((await decide('/live', staff())).decision).toBe('allow')
    expect((await decide('/live/gallery', staff())).decision).toBe('allow')
    expect((await decide('/live', reader())).decision).toBe('not-found')
    expect((await decide('/live/gallery', reader())).decision).toBe('not-found')
    expect((await decide('/live')).decision).toBe('sign-in')
  })

  it('gives the Tonight hub its tiles from the live menu', async () => {
    const nav = await (await call(handle, 'GET', '/api/core/navigation?shell=live', { actor: staff() })).json() as { items: { id: string, to: string }[] }
    expect(nav.items.map(i => `${i.id} ${i.to}`)).toEqual(['gallery.live /live/gallery'])
    expect((await call(handle, 'GET', '/api/core/navigation?shell=live', { actor: reader() })).status).toBe(404)
  })
})
