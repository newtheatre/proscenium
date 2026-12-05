// Builds the simulation's starting state through the app's own API, step by step and safe to re-run:
// bun sim/seed.ts [step ...]. Steps record what they made in sim/out/seed-state.json.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { api, ownerClient } from './lib/client'

const STATE = 'sim/out/seed-state.json'
const state: Record<string, any> = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}
const festival = (): string => typeof state.festivalId === 'string' ? state.festivalId : state.festivalId.festivalId
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 1))
const client = await ownerClient()

const MODULES_ON = ['public-site', 'festival', 'box-office', 'front-of-house', 'programme-planning', 'companies', 'productions', 'communications', 'reports', 'spaces', 'availability', 'rehearsals', 'inventory', 'budgets', 'training']

const steps: Record<string, () => Promise<void>> = {
  async modules() {
    const { modules: list } = await api<{ modules: { id: string, on: boolean }[] }>(client, 'GET', '/api/core/modules')
    for (const id of MODULES_ON) {
      if (list.find(m => m.id === id)?.on) continue
      await api(client, 'PUT', `/api/core/modules/${id}`, { on: true, withRequired: true })
      console.log('on', id)
    }
    if (list.find(m => m.id === 'maintenance')?.on) await api(client, 'PUT', '/api/core/modules/maintenance', { on: false })
  },
  async branding() {
    if (!state.logoId) {
      const bytes = readFileSync('/mnt/project-files/wsaf-simulation/wsaf-logo.png')
      const r = await client.fetch('/api/core/files?slot=core.brand-logo&owner=site&name=wsaf-logo.png', { method: 'POST', data: bytes, headers: { 'content-type': 'image/png', 'idempotency-key': crypto.randomUUID() } })
      if (!r.ok()) throw new Error(`logo ${r.status()} ${await r.text()}`)
      const made = await r.json()
      state.logoId = made.id ?? made.file?.id
      save()
      await api(client, 'PATCH', `/api/core/files/${state.logoId}`, { title: 'WSAF logo', altText: 'Warwick Student Arts Festival' })
    }
    await new Promise(r => setTimeout(r, 5000))
    await api(client, 'PUT', '/api/core/branding', { accent: '#4f1d75', displayFont: 'figtree', bodyFont: 'figtree', logo: state.logoId })
  },

  async shape() {
    await api(client, 'PUT', '/api/core/settings/festival.site.shape', { value: 'festival', confirm: true })
  },

  async venues() {
    const kinds = await api<{ terms: { id: string, label: string }[] }>(client, 'GET', '/api/core/vocabularies/core.space-kind')
    const kind = (label: string) => kinds.terms.find(t => t.label === label)!.id
    const campus = { locality: 'Coventry', postcode: 'CV4 7AL', country: 'GB' }
    const plan = [
      { venue: { name: 'Wolf Stage', addressLines: 'Benefactors Place, University of Warwick', description: 'The outdoor main stage. Walk up, no ticket needed.', ...campus }, spaces: [{ name: 'Wolf Stage', kind: 'Auditorium', defaultCapacity: 200, performable: true }] },
      { venue: { name: 'Ramphal Building', addressLines: 'Ramphal Building, University of Warwick', ...campus }, spaces: [
        { name: 'Spears Theatre', kind: 'Auditorium', defaultCapacity: 65, performable: true },
        { name: 'Atlas Theatre', kind: 'Studio', defaultCapacity: 46, performable: true },
        { name: 'Gallery', kind: 'Other', defaultCapacity: null, performable: true },
        { name: 'Cinema', kind: 'Studio', defaultCapacity: 40, performable: true },
        { name: 'Avon', kind: 'Rehearsal room', defaultCapacity: 30, performable: false },
        { name: 'Milburn', kind: 'Rehearsal room', defaultCapacity: 30, performable: false },
        { name: 'WSAF office', kind: 'Front of house', defaultCapacity: null, performable: false },
      ] },
      { venue: { name: 'Faculty of Arts', addressLines: 'Faculty of Arts Building, University of Warwick', ...campus }, spaces: [{ name: 'FAB Terrace', kind: 'Studio', defaultCapacity: 50, performable: true }] },
      { venue: { name: 'The Graduate', addressLines: 'University of Warwick', ...campus }, spaces: [{ name: 'The Graduate', kind: 'Other', defaultCapacity: 60, performable: true }] },
    ]
    state.venues ??= {}
    state.spaces ??= {}
    const existing = await api<{ rows: { id: string, name: string, spaces: { id: string, name: string }[] }[] }>(client, 'GET', '/api/core/venues')
    for (const { venue, spaces } of plan) {
      let row = existing.rows.find(v => v.name === venue.name)
      if (!row) {
        const made = await api<{ venueId: string, spaceId: string }>(client, 'POST', '/api/core/venues', venue)
        row = { id: made.venueId, name: venue.name, spaces: [{ id: made.spaceId, name: venue.name }] }
      }
      state.venues[venue.name] = row.id
      const fallback = row.spaces.find(s => s.name === venue.name)
      for (const space of spaces) {
        const body = { name: space.name, kindTermId: kind(space.kind), defaultCapacity: space.defaultCapacity, performable: space.performable }
        const found = row.spaces.find(s => s.name === space.name)
        if (found) {
          await api(client, 'PATCH', `/api/core/venues/${row.id}/spaces/${found.id}`, body)
          state.spaces[space.name] = found.id
        }
        else {
          const made = await api(client, 'POST', `/api/core/venues/${row.id}/spaces`, body)
          state.spaces[space.name] = made.spaceId ?? made.id ?? made.space?.id
        }
        save()
      }
      if (fallback && !spaces.some(s => s.name === venue.name)) await api(client, 'POST', `/api/core/venues/${row.id}/spaces/${fallback.id}/archive`, {})
    }
  },

  // The season and festival for the run, then a pretalx import previewed (applied with APPLY=1).
  // FIRST_DAY is the run's first festival day; sim/data/pretalx-run.json must be re-dated to it and pushed.
  async programme() {
    const first = process.env.FIRST_DAY
    if (!first) throw new Error('Set FIRST_DAY=YYYY-MM-DD')
    const last = new Date(Date.parse(`${first}T00:00:00Z`) + 3 * 86_400_000).toISOString().slice(0, 10)
    state.seasonId ??= (await api(client, 'POST', '/api/core/seasons', { name: 'WSAF 2026 (simulation)', startsOn: first, endsOn: last, summary: 'Warwick Student Arts Festival, re-run on synthetic data.' })).id
    save()
    if (!state.festivalId) {
      const made = await api(client, 'POST', '/api/festival/festivals', { seasonId: state.seasonId })
      state.festivalId = made.id ?? made.festival?.id ?? made
      save()
    }
    const commit = process.env.COMMIT ?? 'spike/wsaf-simulation'
    const url = `https://raw.githubusercontent.com/newtheatre/proscenium/${commit}/sim/data/pretalx-run.json`
    const preview = await api(client, 'POST', '/api/core/imports', { kind: 'pretalx', url, seasonId: state.seasonId, collectionId: null })
    state.importId = preview.id
    save()
    console.log(JSON.stringify(preview, null, 1).slice(0, 4000))
  },

  // Moves an applied programme to new dates: undoes the import, then re-dates the season and festival days.
  // Then run redate.ts, push, and the programme and mapping steps again with the new COMMIT.
  async redate() {
    const first = process.env.FIRST_DAY
    if (!first) throw new Error('Set FIRST_DAY=YYYY-MM-DD')
    const days = [0, 1, 2, 3].map(i => new Date(Date.parse(`${first}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10))
    if (state.importId) {
      const seen = await api(client, 'GET', `/api/core/imports/${state.importId}`)
      if (seen.state === 'applied') console.log('undo', (await api(client, 'POST', `/api/core/imports/${state.importId}/undo`, {})))
    }
    await api(client, 'PATCH', `/api/core/seasons/${state.seasonId}`, { startsOn: days[0], endsOn: days[3] })
    await api(client, 'PUT', `/api/festival/festivals/${festival()}/days`, { days: days.map(operatingDay => ({ operatingDay, label: null, gridFrom: null, gridUntil: null, note: null })) })
  },

  // Brings every imported show onto the programme board, marks walk-up shows free, prices the
  // ticketed ones at nothing, publishes the season and then the board (WSAF: theatres and FAB ticketed).
  async board() {
    const plan = await api(client, 'POST', `/api/programme-planning/seasons/${state.seasonId}/plan`, {})
    state.planId = plan.planId
    save()
    console.log('brought', (await api(client, 'POST', `/api/programme-planning/plans/${plan.planId}/bring-all`, {})).brought)
    const { productions } = await api<{ productions: { id: string, title: string }[] }>(client, 'GET', `/api/programme-planning/plans/${plan.planId}/productions`)
    state.ticketTypeId ??= (await api(client, 'POST', '/api/box-office/ticket-types', { name: 'Free ticket', kind: 'standard' })).ticketTypeId
    save()
    const ticketed = new Set([state.spaces['Spears Theatre'], state.spaces['Atlas Theatre'], state.spaces['FAB Terrace']])
    state.ticketed ??= {}
    for (const p of productions) {
      const detail = await api(client, 'GET', `/api/core/productions/${p.id}/performances`)
      const spaces = new Set<string>((detail.performances ?? []).map((d: { spaceId: string }) => d.spaceId))
      const needsTickets = [...spaces].some(s => ticketed.has(s))
      await api(client, 'PATCH', `/api/core/productions/${p.id}`, { effectsConfirmedNone: true, advisoriesConfirmedNone: true, freeTurnUp: !needsTickets })
      if (needsTickets && !state.ticketed[p.id]) {
        const { bandId } = await api(client, 'POST', `/api/box-office/productions/${p.id}/bands`, { name: 'General admission' })
        await api(client, 'POST', `/api/box-office/productions/${p.id}/prices`, { prices: [{ bandId, ticketTypeId: state.ticketTypeId, amountMinor: 0 }] })
        state.ticketed[p.id] = bandId
        save()
      }
    }
    await api(client, 'POST', `/api/core/seasons/${state.seasonId}/state`, { to: 'published' }).catch(e => console.log('season', e.message.slice(0, 200)))
    const review = await api(client, 'GET', `/api/programme-planning/plans/${plan.planId}/publish`)
    console.log(JSON.stringify(review).slice(0, 3000))
    if (process.env.APPLY !== '1') return
    console.log(await api(client, 'POST', `/api/programme-planning/plans/${plan.planId}/publish`, { version: review.version, count: review.count }))
  },

  // Maps the pretalx rooms to the venues' spaces, previews again, and applies with APPLY=1.
  async mapping() {
    const rooms = { 'Main Stage': state.spaces['Wolf Stage'], 'Ramphal Theatre 1': state.spaces['Spears Theatre'], 'Ramphal Theatre 2': state.spaces['Atlas Theatre'], 'FAB Terrace': state.spaces['FAB Terrace'], 'The Graduate': state.spaces['The Graduate'] }
    const view = await api(client, 'PUT', `/api/core/imports/${state.importId}/mapping`, { rooms, categories: {}, tracks: {} })
    const { refused, ...rest } = view.summary
    console.log(JSON.stringify({ ...rest, refused: refused.length, reasons: [...new Set(refused.map((r: { reason: string }) => r.reason))], blockers: view.blockers }))
    if (process.env.APPLY !== '1') return
    const applied = await api(client, 'POST', `/api/core/imports/${state.importId}/apply`, { new: rest.new, updated: rest.updated, confirmNone: true })
    console.log(JSON.stringify({ state: applied.state, made: applied.made, failure: applied.failure }))
  },
}

for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(steps)) {
  console.log(`== ${name}`)
  await steps[name]!()
  state.done = [...new Set([...(state.done ?? []), name])]
  save()
}
