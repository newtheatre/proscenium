// Pins (UI-49): a person's own sidebar rows, saved as a whole ordered list and delivered with the
// console's menu, filtered to what the viewer may open now and kept when they may not.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import navigation from '../../server/api/core/navigation.get'
import savePins from '../../server/api/core/navigation/pins.put'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'

const handle = server({
  'GET /api/core/navigation': navigation,
  'PUT /api/core/navigation/pins': savePins,
})

type Menu = { pins: string[], pinLimit: number, groups: { id: string }[] }
const menu = async (actor: ReturnType<typeof person>) => (await (await call(handle, 'GET', '/api/core/navigation?shell=console', { actor })).json()) as Menu
const save = (actor: ReturnType<typeof person>, pins: string[]) => call(handle, 'PUT', '/api/core/navigation/pins', { actor, body: { pins } })

async function setLimit(value: number | null) {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.navigation.pin-limit', value, { reset: value === null })
    await unit.commit()
  })
}

beforeAll(() => setModule('gallery', true))
afterAll(() => setModule('gallery', false))
afterEach(() => resetRateLimits())

describe('pins come with the console\'s menu (UI-49)', () => {
  it('starts with none, and says how many may be pinned', async () => {
    expect(await menu(person(['gallery.sample.view']))).toMatchObject({ pins: [], pinLimit: 6 })
  })

  it('saves a whole ordered list, an entry or an area, and gives it back in that order', async () => {
    const viewer = person(['gallery.sample.view'])
    const saved = await save(viewer, ['gallery.shows', 'gallery.forms', 'gallery.list'])
    expect(saved.status).toBe(200)
    expect(await saved.json()).toEqual({ pins: ['gallery.shows', 'gallery.forms', 'gallery.list'] })
    expect((await menu(viewer)).pins).toEqual(['gallery.shows', 'gallery.forms', 'gallery.list'])
    expect(await rows('SELECT entry_id, position FROM core_navigation_pins WHERE account_id = ? ORDER BY position', viewer.accountId))
      .toEqual([{ entry_id: 'gallery.shows', position: 0 }, { entry_id: 'gallery.forms', position: 1 }, { entry_id: 'gallery.list', position: 2 }])
  })

  it('is the same after the same list is saved twice, and a new order replaces the old', async () => {
    const viewer = person(['gallery.sample.view'])
    expect((await save(viewer, ['gallery.list', 'gallery.shows'])).status).toBe(200)
    expect((await save(viewer, ['gallery.list', 'gallery.shows'])).status).toBe(200)
    expect((await save(viewer, ['gallery.shows', 'gallery.list'])).status).toBe(200)
    expect((await menu(viewer)).pins).toEqual(['gallery.shows', 'gallery.list'])
    expect((await save(viewer, [])).status).toBe(200)
    expect((await menu(viewer)).pins).toEqual([])
  })

  it('belongs to the person: another sees none of them', async () => {
    const one = person(['gallery.sample.view'])
    await save(one, ['gallery.list'])
    expect((await menu(person(['gallery.sample.view']))).pins).toEqual([])
  })
})

describe('what may be pinned', () => {
  it('refuses a row the viewer may not open, an area\'s tab and an unknown id, naming nothing it saved', async () => {
    const viewer = person(['gallery.sample.view'])
    for (const pins of [['gallery.denied'], ['gallery.form'], ['nothing.here']]) {
      const refused = await save(viewer, pins)
      expect(refused.status).toBe(422)
      expect((await refused.json()).code).toBe('core.navigation.unknown-pin')
    }
    expect(await rows('SELECT 1 FROM core_navigation_pins WHERE account_id = ?', viewer.accountId)).toEqual([])
  })

  it('refuses more pins than the setting allows, and the same pin twice', async () => {
    const viewer = person(['gallery.sample.view'])
    await setLimit(2)
    try {
      const refused = await save(viewer, ['gallery.list', 'gallery.shows', 'gallery.forms'])
      expect(refused.status).toBe(422)
      expect(await refused.json()).toMatchObject({ code: 'core.navigation.too-many-pins', detail: { limit: '2' } })
      expect((await menu(viewer)).pinLimit).toBe(2)
    }
    finally {
      await setLimit(null)
    }
    expect((await save(viewer, ['gallery.list', 'gallery.list'])).status).toBe(422)
  })

  it('is console staff\'s alone: someone with no console answers as a missing page', async () => {
    expect((await save(person([]), [])).status).toBe(404)
    expect((await call(handle, 'PUT', '/api/core/navigation/pins', { body: { pins: [] } })).status).toBe(401)
  })
})

describe('an area whose id is also one of its tabs\' ids', () => {
  it('pins the area\'s one row', async () => {
    const viewer = person(['core.account.read', 'core.grant.read'])
    expect((await save(viewer, ['core.people'])).status).toBe(200)
    expect((await menu(viewer)).pins).toEqual(['core.people'])
  })
})

describe('a pin the viewer can no longer open', () => {
  it('is not drawn and not deleted, and comes back with the ability', async () => {
    const accountId = person([]).accountId
    const admin = person(['gallery.sample.view', 'gallery.sample.admin'], { accountId })
    const viewer = person(['gallery.sample.view'], { accountId })
    expect((await save(admin, ['gallery.denied', 'gallery.list'])).status).toBe(200)

    expect((await menu(viewer)).pins).toEqual(['gallery.list'])
    // Saving what the viewer can see leaves the hidden pin alone.
    expect((await save(viewer, ['gallery.shows', 'gallery.list'])).status).toBe(200)
    expect(await rows('SELECT entry_id FROM core_navigation_pins WHERE account_id = ? ORDER BY entry_id', accountId))
      .toEqual([{ entry_id: 'gallery.denied' }, { entry_id: 'gallery.list' }, { entry_id: 'gallery.shows' }])

    expect((await menu(admin)).pins).toEqual(['gallery.denied', 'gallery.shows', 'gallery.list'])
  })

  it('is not drawn while its module is off', async () => {
    // The gallery cannot be switched off, so a module that can stands in.
    const viewer = person(['gallery.sample.view', 'governance.document.view'])
    await setModule('governance', true)
    try {
      expect((await save(viewer, ['governance.documents', 'gallery.list'])).status).toBe(200)
      await setModule('governance', false)
      expect((await menu(viewer)).pins).toEqual(['gallery.list'])
      expect(await rows('SELECT count(*) AS n FROM core_navigation_pins WHERE account_id = ?', viewer.accountId)).toEqual([{ n: 2 }])
      await setModule('governance', true)
      expect((await menu(viewer)).pins).toEqual(['governance.documents', 'gallery.list'])
    }
    finally {
      await setModule('governance', false)
    }
  })
})
