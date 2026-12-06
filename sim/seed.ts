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
        { name: 'Cinema (R0.21)', was: 'Cinema', kind: 'Studio', defaultCapacity: 40, performable: true },
        { name: 'WSAF office', kind: 'Front of house', defaultCapacity: null, performable: false },
      ] },
      // Rehearsal rooms in week 7: separate buildings elsewhere on campus, not in the Ramphal (Matt, 5 Dec).
      { venue: { name: 'Milburn House', addressLines: 'Milburn House, University of Warwick', ...campus }, spaces: [{ name: 'Milburn House', kind: 'Rehearsal room', defaultCapacity: 30, performable: false }] },
      { venue: { name: 'Avon Building', addressLines: 'Avon Building, University of Warwick', ...campus }, spaces: [{ name: 'Avon Building', kind: 'Rehearsal room', defaultCapacity: 30, performable: false }] },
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
        const found = row.spaces.find(s => s.name === space.name || s.name === (space as { was?: string }).was)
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
      if (fallback && !spaces.some(s => s.name === venue.name)) await api(client, 'POST', `/api/core/venues/${row.id}/spaces/${fallback.id}/archive`, {}).catch(() => {})
      for (const gone of row.spaces.filter(s => ['Avon', 'Milburn'].includes(s.name))) {
        await api(client, 'POST', `/api/core/venues/${row.id}/spaces/${gone.id}/archive`, {}).catch(e => console.log('archive', e.message.slice(0, 200)))
        delete state.spaces[gone.name]
      }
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
    const productions: { id: string, title: string }[] = []
    for (let page = 1; page === 1 || productions.length % 100 === 0; page++) {
      const rows = (await api<{ rows: { id: string, title: string }[] }>(client, 'GET', `/api/core/productions?season=${state.seasonId}&size=100&page=${page}`)).rows
      productions.push(...rows)
      if (!rows.length) break
    }
    state.ticketTypeId ??= (await api(client, 'POST', '/api/box-office/ticket-types', { name: 'Free ticket', kind: 'standard' })).ticketTypeId
    save()
    // The pretalx tracks are WSAF's categories; the importer sends tracks to collections, so the
    // director sets each category by hand, adding the four the default list lacks (finding 8).
    const vocab = '/api/core/vocabularies/core.production-category'
    const terms = (await api<{ terms: { id: string, label: string }[] }>(client, 'GET', vocab)).terms
    const term = async (label: string) => terms.find(t => t.label === label)?.id ?? (terms.push({ id: (await api(client, 'POST', `${vocab}/terms`, { label })).id, label }), terms.at(-1)!.id)
    const as: Record<string, string> = { Theatre: 'Theatre', Music: 'Music', Comedy: 'Comedy', Dance: 'Dance', Workshop: 'Workshop', Film: 'Film', Mixed: 'Mixed', 'Visual Art': 'Visual art' }
    const programme = JSON.parse(readFileSync('sim/data/programme.json', 'utf8')) as { title: string, category: string, company: string | null }[]
    const ticketed = new Set([state.spaces['Spears Theatre'], state.spaces['Atlas Theatre'], state.spaces['FAB Terrace']])
    state.ticketed ??= {}
    for (const p of productions) {
      if (p.title.startsWith('Dry run')) continue
      const detail = await api(client, 'GET', `/api/core/productions/${p.id}/performances`)
      const spaces = new Set<string>((detail.performances ?? []).map((d: { spaceId: string }) => d.spaceId))
      const needsTickets = [...spaces].some(s => ticketed.has(s))
      const source = programme.find(s => s.title.trim() === p.title.trim())
      const category = source ? await term(as[source.category] ?? 'Other') : await term('Other')
      const summary = `${source?.category ?? 'An event'} at the festival${source?.company ? `, from ${source.company}` : ''}.`
      await api(client, 'PATCH', `/api/core/productions/${p.id}`, { effectsConfirmedNone: true, advisoriesConfirmedNone: true, freeTurnUp: !needsTickets, categoryTermId: category, summary })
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

  // The director settles the board's hard clashes: the four Sunset Session sets join the B-side
  // session's line-up instead of holding the terrace themselves, and each other pair's later act
  // moves to start when the earlier one ends.
  async clashes() {
    const base = `/api/programme-planning/plans/${state.planId}`
    type Draft = { performanceId: string, entryId: string, title: string, spaceId: string, startsAt: number, endsAt: number, warnings: { kind: string, hard: boolean, with: { id: string } }[] }
    const review = () => api<{ version: number, drafts: Draft[] }>(client, 'GET', `${base}/publish`)
    let r = await review()
    const host = r.drafts.find(d => d.title === 'B-side x Ftr Sunset Session')
    for (const set of r.drafts.filter(d => /^Sunset Session: set \d$/.test(d.title)).sort((a, b) => a.startsAt - b.startsAt)) {
      if (!host) break
      await api(client, 'POST', `${base}/line-ups`, { entryId: set.entryId, performanceId: host.performanceId, version: (await review()).version })
      await api(client, 'DELETE', `${base}/placements/${set.performanceId}`, { version: (await review()).version })
      console.log('line-up', set.title)
    }
    r = await review()
    for (const d of r.drafts) {
      const clash = d.warnings.find(w => w.hard && w.kind === 'space-taken')
      const other = clash && r.drafts.find(o => o.performanceId === clash.with.id)
      if (!other || d.startsAt < other.startsAt || (d.startsAt === other.startsAt && d.title < other.title)) continue
      await api(client, 'PATCH', `${base}/placements/${d.performanceId}`, { spaceId: d.spaceId, startsAt: other.endsAt, version: (await review()).version })
      console.log('moved', d.title, 'after', other.title)
      r = await review()
    }
    console.log('hard left', (await review()).drafts.flatMap(d => d.warnings.filter(w => w.hard).map(w => `${d.title}: ${w.kind}`)))
  },

  // The festival's people and rota: duties, roles invited by address (each waits for its first sign-in),
  // a crew call, and open shifts for every staffed venue and festival-wide job on each day.
  async crew() {
    const first = process.env.FIRST_DAY
    if (!first) throw new Error('Set FIRST_DAY=YYYY-MM-DD')
    const cast = JSON.parse(readFileSync('sim/out/cast.json', 'utf8')) as { people: { key: string, name: string, email: string, role: string, venue?: string }[] }
    const roles = (await api<{ roles: { id: string, key: string }[] }>(client, 'GET', '/api/core/roles')).roles
    const role = (key: string) => roles.find(r => r.key === key)!.id
    const rolesFor: Record<string, string[]> = { 'exec': ['committee-member', 'front-of-house-manager', 'programmer', 'volunteer'], 'venue-manager': ['front-of-house-manager', 'volunteer'], 'venue-tech': ['technical-manager', 'volunteer'] }
    state.invited ??= {}
    for (const p of cast.people.filter(p => p.role !== 'audience' && p.role !== 'performer')) {
      for (const key of rolesFor[p.role] ?? ['volunteer']) {
        if (state.invited[`${p.key}:${key}`]) continue
        await api(client, 'POST', '/api/core/grants', { person: { address: p.email, name: p.name }, roleId: role(key) })
        state.invited[`${p.key}:${key}`] = true
      }
      save()
    }
    const duties: Record<string, { callBeforeMinutes: number, stayAfterMinutes: number, isLead?: boolean, description: string }> = {
      'Venue manager': { callBeforeMinutes: 30, stayAfterMinutes: 30, isLead: true, description: 'Runs the venue for the session.' },
      'Venue technician': { callBeforeMinutes: 30, stayAfterMinutes: 30, description: 'Sound, light and changeovers.' },
      'Steward': { callBeforeMinutes: 15, stayAfterMinutes: 15, description: 'Doors, tickets, tally counts and seating.' },
      'Tech crew': { callBeforeMinutes: 0, stayAfterMinutes: 0, description: 'Tech Crew members only.' },
      'Event control': { callBeforeMinutes: 0, stayAfterMinutes: 0, isLead: true, description: 'The 24-hour office and radio control.' },
      'Streaming': { callBeforeMinutes: 0, stayAfterMinutes: 0, description: 'Stream room and cameras.' },
      'Photography': { callBeforeMinutes: 0, stayAfterMinutes: 0, description: 'Photographs across the venues.' },
      'Catering': { callBeforeMinutes: 0, stayAfterMinutes: 0, description: 'Crew breakfast, lunch platters and dinner vouchers.' },
      'Artist liaison': { callBeforeMinutes: 0, stayAfterMinutes: 0, description: 'Meets acts and keeps them to time.' },
      'Welfare': { callBeforeMinutes: 0, stayAfterMinutes: 0, description: 'The welfare space and its escalation route.' },
    }
    const existing = (await api<{ rows?: { id: string, name: string }[], duties?: { id: string, name: string }[] }>(client, 'GET', '/api/front-of-house/duties'))
    const known = existing.rows ?? existing.duties ?? []
    state.duties ??= {}
    for (const [name, d] of Object.entries(duties)) {
      state.duties[name] ??= known.find(k => k.name === name)?.id ?? (await api(client, 'POST', '/api/front-of-house/duties', { name, ...d })).dutyId
    }
    save()
    const days = [0, 1, 2, 3].map(i => new Date(Date.parse(`${first}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10))
    state.crewCallId ??= (await api(client, 'POST', '/api/front-of-house/crew-calls', { name: 'WSAF 2026 crew', seasonId: state.seasonId, startsOn: days[0], endsOn: days[3], tshirtMinShifts: 2, mealMinMinutes: 240 })).crewCallId
    save()
    // London is on GMT in December, so wall-clock hours are UTC hours.
    const at = (day: string, h: number, m = 0) => Date.parse(`${day}T00:00:00Z`) + (h * 60 + m) * 60_000
    const slots: [number, number, number, number][] = [[9, 30, 14, 0], [13, 45, 18, 15], [18, 0, 22, 45]]
    const venueOf = (space: string) => Object.entries({ 'Wolf Stage': 'Wolf Stage', 'Spears Theatre': 'Ramphal Building', 'Atlas Theatre': 'Ramphal Building', 'Gallery': 'Ramphal Building', 'Cinema (R0.21)': 'Ramphal Building', 'FAB Terrace': 'Faculty of Arts' }).find(([k]) => k === space)![1]
    const plan: { title: string, venue: string | null, duty: string, places: number }[] = []
    for (const space of ['Wolf Stage', 'Spears Theatre', 'Atlas Theatre', 'FAB Terrace', 'Gallery', 'Cinema (R0.21)']) {
      const big = space === 'Wolf Stage'
      plan.push({ title: `${space}: venue manager`, venue: venueOf(space), duty: 'Venue manager', places: 1 })
      plan.push({ title: `${space}: stewards`, venue: venueOf(space), duty: 'Steward', places: big ? 4 : space === 'Gallery' || space === 'Cinema (R0.21)' ? 1 : 2 })
      if (space !== 'Gallery') plan.push({ title: `${space}: technician`, venue: venueOf(space), duty: 'Venue technician', places: big ? 2 : 1 })
    }
    for (const [duty, places] of [['Tech crew', 3], ['Event control', 2], ['Streaming', 2], ['Photography', 1], ['Catering', 2], ['Artist liaison', 1], ['Welfare', 1]] as const) plan.push({ title: duty, venue: null, duty, places })
    state.shifts ??= {}
    for (const day of days) {
      for (const [h1, m1, h2, m2] of slots) {
        for (const s of plan) {
          const key = `${day} ${h1}:${m1} ${s.title}`
          if (state.shifts[key]) continue
          state.shifts[key] = (await api(client, 'POST', '/api/front-of-house/shifts', { title: s.title, venueId: s.venue ? state.venues[s.venue] : null, dutyId: state.duties[s.duty], places: s.places, callAt: at(day, h1, m1), endsAt: at(day, h2, m2), signUp: true, crewCallId: state.crewCallId })).shiftId
          save()
        }
      }
    }
    console.log('shifts', Object.keys(state.shifts).length)
  },

  // Being on shift at a performance lets a steward scan tickets and count heads there (the theatre's choice, ID-22).
  async facts() {
    await api(client, 'PUT', '/api/core/facts/front-of-house.on-shift', { abilities: ['front-of-house.shift.view', 'front-of-house.checklist.complete', 'front-of-house.incident.report', 'box-office.ticket.admit'], confirmPrivileged: true })
  },

  // After the board is published: a door steward on every performance, from a rota template, so the
  // stewards' venue shifts are matched by a place on each show they work (finding 9).
  async doors() {
    const perfs = JSON.parse(readFileSync('sim/out/performances.json', 'utf8')) as { id: string }[]
    state.doorTemplateId ??= (await api(client, 'POST', '/api/front-of-house/rota-templates', { name: 'Festival door', lines: [{ dutyId: state.duties.Steward, places: 1 }] })).templateId
    save()
    for (let i = 0; i < perfs.length; i += 20) {
      const r = await api(client, 'POST', `/api/front-of-house/rota-templates/${state.doorTemplateId}/apply`, { performanceIds: perfs.slice(i, i + 20).map(p => p.id) })
      const shiftIds = (r.added as { shiftIds: string[] }[]).flatMap(a => a.shiftIds)
      if (shiftIds.length) await api(client, 'POST', '/api/front-of-house/shifts/publish', { shiftIds })
      console.log('applied', i, 'published', shiftIds.length, 'skipped', JSON.stringify(r.skipped).slice(0, 200))
    }
  },

  // Two small productions on Tue 8 Dec for the dry run: a ticketed play twice in Spears and a walk-up
  // gig on Wolf Stage, published outside the festival season so the board is untouched.
  async dryrun() {
    const day = process.env.DRY_DAY ?? '2026-12-08'
    const shows = [
      { title: 'Dry run: The Rehearsal', ticketed: true, perfs: [['Ramphal Building', 'Spears Theatre', '13:00', '14:00'], ['Ramphal Building', 'Spears Theatre', '19:00', '20:30']] },
      { title: 'Dry run: Soundcheck Sessions', ticketed: false, perfs: [['Wolf Stage', 'Wolf Stage', '17:00', '18:00']] },
    ]
    state.dry ??= {}
    const out: object[] = []
    for (const show of shows) {
      const id = state.dry[show.title] ??= (await api(client, 'POST', '/api/core/productions', { title: show.title, kind: 'event', summary: 'A dry run for the festival simulation.', capacity: 40, freeTurnUp: !show.ticketed, effectsConfirmedNone: true, advisoriesConfirmedNone: true })).id
      save()
      const ids: string[] = state.dry[`${show.title} perfs`] ??= []
      for (const [venue, space, from, to] of show.perfs.slice(ids.length)) {
        ids.push((await api(client, 'POST', `/api/core/productions/${id}/performances`, { venueId: state.venues[venue!], spaceId: state.spaces[space!], startsAt: `${day}T${from}`, endsAt: `${day}T${to}` })).id)
        save()
      }
      if (show.ticketed && !state.dry[`${show.title} priced`]) {
        const { bandId } = await api(client, 'POST', `/api/box-office/productions/${id}/bands`, { name: 'General admission' })
        await api(client, 'POST', `/api/box-office/productions/${id}/prices`, { prices: [{ bandId, ticketTypeId: state.ticketTypeId, amountMinor: 0 }] })
        state.dry[`${show.title} priced`] = true
        save()
      }
      if (!state.dry[`${show.title} published`]) {
        const terms = (await api<{ terms: { id: string, label: string }[] }>(client, 'GET', '/api/core/vocabularies/core.production-category')).terms
        await api(client, 'PATCH', `/api/core/productions/${id}`, { categoryTermId: terms.find(t => t.label === (show.ticketed ? 'Theatre' : 'Music'))!.id })
        await api(client, 'POST', `/api/core/productions/${id}/publish`, {})
        state.dry[`${show.title} published`] = true
        save()
      }
      // Publishing a production leaves its dates as drafts; each is scheduled on its own (C-05).
      for (const perf of ids) await api(client, 'POST', `/api/core/performances/${perf}/schedule`, {}).catch(e => console.log(e.message.slice(0, 200)))
      show.perfs.forEach(([, space, from, to], i) => out.push({ id: ids[i], productionId: id, title: show.title, space, startsAt: Date.parse(`${day}T${from}:00Z`), endsAt: Date.parse(`${day}T${to}:00Z`), ticketed: show.ticketed, category: 'Theatre' }))
    }
    writeFileSync('sim/out/performances-dryrun.json', JSON.stringify(out, null, 1))
    state.doorTemplateId ??= (await api(client, 'POST', '/api/front-of-house/rota-templates', { name: 'Festival door', lines: [{ dutyId: state.duties.Steward, places: 1 }] })).templateId
    save()
    const r = await api(client, 'POST', `/api/front-of-house/rota-templates/${state.doorTemplateId}/apply`, { performanceIds: out.map(p => (p as { id: string }).id) })
    const shiftIds = (r.added as { shiftIds: string[] }[]).flatMap(a => a.shiftIds)
    if (shiftIds.length) await api(client, 'POST', '/api/front-of-house/shifts/publish', { shiftIds })
    console.log('door shifts published', shiftIds.length)
  },

  // Seats every ticketed show's run and puts it on sale (the Tickets tab's two steps): a band and a
  // price alone leave a performance with no sales, so the booking page says sold out.
  async sales() {
    const houses: Record<string, number> = { 'Spears Theatre': 65, 'Atlas Theatre': 46, 'FAB Terrace': 50 }
    const perfs = [...JSON.parse(readFileSync('sim/out/performances.json', 'utf8')), ...JSON.parse(readFileSync('sim/out/performances-dryrun.json', 'utf8'))] as { productionId: string, space: string, ticketed: boolean, title: string }[]
    state.onSale ??= {}
    for (const p of perfs.filter(p => p.ticketed)) {
      if (state.onSale[p.productionId]) continue
      const { bands } = await api<{ bands: { id: string }[] }>(client, 'GET', `/api/box-office/productions/${p.productionId}/bands`)
      const capacity = p.title.startsWith('Dry run') ? 40 : houses[p.space] ?? 50
      await api(client, 'PUT', `/api/box-office/productions/${p.productionId}/sales/seats`, { pools: [{ bandId: bands[0]!.id, capacity }], confirmOverVenue: true })
      const opened = await api(client, 'POST', `/api/box-office/productions/${p.productionId}/sales/open`, {})
      state.onSale[p.productionId] = true
      save()
      console.log(p.title.slice(0, 40), JSON.stringify(opened).slice(0, 160))
    }
  },

  // Publishes the crew shifts and opens the crew call. SIZE tries a bigger batch (the route takes 200).
  async 'open-crew'() {
    const ids = Object.values(state.shifts as Record<string, string>)
    const size = Number(process.env.SIZE ?? 200)
    for (let i = 0; i < ids.length; i += size) console.log('published', JSON.stringify(await api(client, 'POST', '/api/front-of-house/shifts/publish', { shiftIds: ids.slice(i, i + size) }).catch(e => e.message.slice(0, 300))))
    await api(client, 'POST', `/api/front-of-house/crew-calls/${state.crewCallId}/state`, { to: 'open' })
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
