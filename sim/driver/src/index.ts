// The driver: each minute the Clock hands that minute's actions to one Person object per actor,
// so each person keeps their own cookies and runs in their own invocation (a Worker invocation
// holds only six connections at once, which queued a single shared player behind itself).
import { DurableObject } from 'cloudflare:workers'
import { aggregateDay } from './aggregate'
import { HANDLERS, type Action, type Ctx, type Outcome } from './actions'

const NEEDS_SESSION = new Set(['crew-sign-up', 'door-sweep', 'headcount', 'plan-add'])

interface Env { APP: Fetcher, STORE: R2Bucket, CLOCK: DurableObjectNamespace<Clock>, PERSON: DurableObjectNamespace<Person> }

const minuteKey = (ms: number) => new Date(ms).toISOString().slice(0, 16)
const HANDOFFS = 6

export class Clock extends DurableObject<Env> {
  private sql = this.ctx.storage.sql

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.sql.exec('CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS outcome (minute TEXT, body TEXT)')
  }

  private get(k: string): string | null {
    return (this.sql.exec('SELECT v FROM state WHERE k = ?', k).toArray()[0]?.v as string) ?? null
  }

  private set(k: string, v: string) {
    this.sql.exec('INSERT INTO state (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, v)
  }

  async control(command: 'start' | 'pause' | 'status'): Promise<Record<string, unknown>> {
    if (command === 'start') {
      this.set('running', '1')
      if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 1000)
    }
    if (command === 'pause') this.set('running', '0')
    const pending = this.sql.exec('SELECT count(*) n FROM outcome').toArray()[0]?.n
    return { running: this.get('running') === '1', last: this.get('last'), pending }
  }

  async report(outcomes: Outcome[]) {
    for (const o of outcomes) this.sql.exec('INSERT INTO outcome (minute, body) VALUES (?, ?)', minuteKey(o.at), JSON.stringify(o))
  }

  async alarm() {
    if (this.get('running') !== '1') return
    const now = Date.now()
    await this.ctx.storage.setAlarm(Math.floor(now / 60_000) * 60_000 + 60_000 + 200)
    await this.flush(minuteKey(now - 3 * 60_000))
    const minute = minuteKey(now)
    if (this.get('last') === minute) return
    this.set('last', minute)
    await this.handOut(minute)
  }

  // Outcomes are filed by the minute their action started, once that minute is well past.
  private async flush(upTo: string) {
    const minutes = this.sql.exec('SELECT DISTINCT minute FROM outcome WHERE minute <= ?', upTo).toArray().map(r => r.minute as string)
    for (const minute of minutes) {
      const rows = this.sql.exec('SELECT body FROM outcome WHERE minute = ?', minute).toArray().map(r => JSON.parse(r.body as string) as Outcome)
      const key = `sim/results/${minute}.json`
      const existing = await this.env.STORE.get(key).then(o => o?.json() as Promise<Outcome[]> | undefined)
      await this.env.STORE.put(key, JSON.stringify([...(existing ?? []), ...rows]))
      this.sql.exec('DELETE FROM outcome WHERE minute = ?', minute)
    }
  }

  private async handOut(minute: string) {
    const object = await this.env.STORE.get(`sim/timeline/${minute}.json`)
    if (!object) return
    const byPerson = new Map<string, Action[]>()
    for (const a of await object.json() as Action[]) byPerson.set(a.person, [...(byPerson.get(a.person) ?? []), a])
    const queue = [...byPerson]
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [person, actions] = next
        await this.env.PERSON.get(this.env.PERSON.idFromName(person)).enqueue(person, actions)
      }
    }
    await Promise.all(Array.from({ length: HANDOFFS }, worker))
  }
}

export class Person extends DurableObject<Env> {
  private sql = this.ctx.storage.sql

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.sql.exec('CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS queue (at INTEGER, body TEXT)')
  }

  async enqueue(person: string, actions: Action[]) {
    this.sql.exec('INSERT INTO state (k, v) VALUES (\'person\', ?) ON CONFLICT (k) DO NOTHING', person)
    for (const a of actions) this.sql.exec('INSERT INTO queue (at, body) VALUES (?, ?)', a.at, JSON.stringify(a))
    await this.schedule()
  }

  private async schedule() {
    const next = this.sql.exec('SELECT min(at) at FROM queue').toArray()[0]?.at as number | null
    if (next != null) await this.ctx.storage.setAlarm(Math.max(next, Date.now()))
  }

  async alarm() {
    // At most once: due actions leave the queue before any runs, so a retried alarm never repeats one.
    const now = Date.now()
    const due = this.sql.exec('SELECT rowid, body FROM queue WHERE at <= ? ORDER BY at', now).toArray()
    this.sql.exec('DELETE FROM queue WHERE at <= ?', now)
    const outcomes: Outcome[] = []
    for (const row of due) outcomes.push(await this.run(JSON.parse(row.body as string) as Action))
    for (let i = 0; outcomes.length && i < 3; i++) {
      try {
        await this.env.CLOCK.get(this.env.CLOCK.idFromName('clock')).report(outcomes)
        break
      }
      catch { await new Promise(r => setTimeout(r, 1000 * (i + 1))) }
    }
    await this.schedule()
  }

  private async run(action: Action): Promise<Outcome> {
    const handler = HANDLERS[action.kind]
    const started = Date.now()
    const base = { at: started, late: started - action.at, person: action.person, kind: action.kind }
    if (!handler) return { ...base, ok: false, status: 0, ms: 0, detail: 'no handler' }
    const ctx: Ctx = {
      app: this.env.APP,
      store: this.env.STORE,
      ip: ipFor(action.person),
      cookie: (this.sql.exec('SELECT v FROM state WHERE k = \'cookie\'').toArray()[0]?.v as string) ?? null,
      setCookie: c => this.sql.exec('INSERT INTO state (k, v) VALUES (\'cookie\', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', c),
    }
    // A door sweep or head count is done by whoever holds that show's door shift (sim/doors.json).
    if (action.kind === 'door-sweep' || action.kind === 'headcount') {
      const holder = (await this.env.STORE.get('sim/doors.json').then(o => o?.json() as Promise<Record<string, { person: string, email: string }>> | undefined))?.[String(action.args?.performanceId)]
      if (holder && holder.person !== action.person) {
        await this.env.PERSON.get(this.env.PERSON.idFromName(holder.person)).enqueue(holder.person, [{ ...action, person: holder.person, email: holder.email }])
        return { ...base, ok: true, status: 202, ms: 0, detail: `handed to ${holder.person}` }
      }
    }
    try {
      // Staff actions need a session; an actor whose sign-in never ran signs in first.
      const signed = () => this.sql.exec('SELECT v FROM state WHERE k = \'signed\'').toArray().length > 0
      if (action.kind === 'sign-in' || (NEEDS_SESSION.has(action.kind) && !signed())) {
        const s = await HANDLERS['sign-in']!(ctx, action)
        if (s.status < 400) this.sql.exec('INSERT OR REPLACE INTO state (k, v) VALUES (\'signed\', \'1\')')
        if (action.kind === 'sign-in') return { ...base, ok: s.status < 400, status: s.status, ms: s.ms, waited: (s as { waited?: number }).waited, detail: s.detail }
      }
      const r = await handler(ctx, action)
      const wanted = action.expect ?? 'ok'
      const ok = wanted === 'ok' ? r.status >= 200 && r.status < 400 : r.status >= 400 && r.status < 500
      return { ...base, ok, status: r.status, ms: r.ms, waited: (r as { waited?: number }).waited, detail: r.detail }
    }
    catch (error) {
      return { ...base, ok: false, status: 0, ms: Date.now() - started, detail: String(error).slice(0, 300) }
    }
  }
}

/** A stable address per person in a private range, so rate limits see many people, not one. */
function ipFor(person: string): string {
  let h = 2166136261
  for (const c of person) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const n = h >>> 0
  return `10.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`
}

/** Files a timeline (an array of actions, from the spike branch on GitHub) under one R2 object per minute, once. */
async function loadTimeline(env: Env, url: string): Promise<boolean> {
  // The marker is claimed first: a cron run that overlaps a long load must not append it again.
  const marker = `sim/loaded/${encodeURIComponent(url)}`
  if (await env.STORE.head(marker)) return false
  await env.STORE.put(marker, JSON.stringify({ state: 'loading', at: new Date().toISOString() }))
  const actions = await (await fetch(url)).json() as Action[]
  const byMinute = new Map<string, Action[]>()
  for (const a of actions) {
    const key = minuteKey(a.at)
    byMinute.set(key, [...(byMinute.get(key) ?? []), a])
  }
  const same = (a: Action) => `${a.at} ${a.person} ${a.kind}`
  for (const [minute, list] of byMinute) {
    const existing = await env.STORE.get(`sim/timeline/${minute}.json`).then(o => o?.json() as Promise<Action[]> | undefined) ?? []
    const seen = new Set(existing.map(same))
    await env.STORE.put(`sim/timeline/${minute}.json`, JSON.stringify([...existing, ...list.filter(a => !seen.has(same(a)))]))
  }
  await env.STORE.put(marker, JSON.stringify({ actions: actions.length, minutes: byMinute.size, at: new Date().toISOString() }))
  return true
}

// No public address: the driver is steered by sim/control.json in R2 ({"running": true|false}),
// read by the cron each minute, which also restarts the alarm chain if it ever breaks.
export default {
  async scheduled(_controller: ScheduledController, env: Env) {
    const clock = env.CLOCK.get(env.CLOCK.idFromName('clock'))
    const control = await env.STORE.get('sim/control.json').then(o => o?.json() as Promise<{ running?: boolean, load?: string[] }> | undefined).catch(() => undefined)
    // One timeline per run keeps each run well inside its subrequest budget.
    for (const url of control?.load ?? []) if (await loadTimeline(env, url)) break
    // Days to sum for the report, one a run; a day already summed is skipped.
    for (const day of (control as { aggregate?: string[] } | undefined)?.aggregate ?? []) {
      if (await env.STORE.head(`sim/report/${day}.json`)) continue
      await aggregateDay(env.STORE, day)
      break
    }
    const status = await clock.control(control?.running ? 'start' : 'pause')
    await env.STORE.put('sim/driver-status.json', JSON.stringify({ ...status, at: new Date().toISOString() }))
  },
}
