// The driver: each minute the Clock reads that minute's actions from R2 and plays them.
import { DurableObject } from 'cloudflare:workers'
import { HANDLERS, type Action, type Ctx, type Outcome } from './actions'

interface Env { APP: Fetcher, STORE: R2Bucket, CLOCK: DurableObjectNamespace<Clock> }

const minuteKey = (ms: number) => new Date(ms).toISOString().slice(0, 16)
const PARALLEL = 24

export class Clock extends DurableObject<Env> {
  private sql = this.ctx.storage.sql

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.sql.exec('CREATE TABLE IF NOT EXISTS jar (person TEXT PRIMARY KEY, cookie TEXT)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT)')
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
      await this.ctx.storage.setAlarm(Date.now() + 1000)
    }
    if (command === 'pause') this.set('running', '0')
    return { running: this.get('running') === '1', last: this.get('last') }
  }

  async alarm() {
    if (this.get('running') !== '1') return
    const now = Date.now()
    const minute = minuteKey(now - 60_000)
    await this.ctx.storage.setAlarm(Math.floor(now / 60_000) * 60_000 + 60_000 + 500)
    if (this.get('last') === minute) return
    this.set('last', minute)
    await this.play(minute)
  }

  private async play(minute: string) {
    const object = await this.env.STORE.get(`sim/timeline/${minute}.json`)
    if (!object) return
    const actions = await object.json() as Action[]
    const outcomes: Outcome[] = []
    const queue = [...actions]
    const worker = async () => {
      for (let action = queue.shift(); action; action = queue.shift()) outcomes.push(await this.run(action))
    }
    await Promise.all(Array.from({ length: PARALLEL }, worker))
    await this.env.STORE.put(`sim/results/${minute}.json`, JSON.stringify(outcomes))
  }

  private async run(action: Action): Promise<Outcome> {
    const handler = HANDLERS[action.kind]
    const started = Date.now()
    if (!handler) return { at: started, person: action.person, kind: action.kind, ok: false, status: 0, ms: 0, detail: 'no handler' }
    const row = this.sql.exec('SELECT cookie FROM jar WHERE person = ?', action.person).toArray()[0]
    const ctx: Ctx = {
      app: this.env.APP,
      store: this.env.STORE,
      ip: ipFor(action.person),
      cookie: (row?.cookie as string) ?? null,
      setCookie: c => this.sql.exec('INSERT INTO jar (person, cookie) VALUES (?, ?) ON CONFLICT (person) DO UPDATE SET cookie = excluded.cookie', action.person, c),
    }
    try {
      const r = await handler(ctx, action)
      const wanted = action.expect ?? 'ok'
      const ok = wanted === 'ok' ? r.status >= 200 && r.status < 400 : r.status >= 400 && r.status < 500
      return { at: started, person: action.person, kind: action.kind, ok, status: r.status, ms: r.ms, waited: (r as { waited?: number }).waited, detail: r.detail }
    }
    catch (error) {
      return { at: started, person: action.person, kind: action.kind, ok: false, status: 0, ms: Date.now() - started, detail: String(error).slice(0, 300) }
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
async function loadTimeline(env: Env, url: string) {
  const marker = `sim/loaded/${encodeURIComponent(url)}`
  if (await env.STORE.head(marker)) return
  const actions = await (await fetch(url)).json() as Action[]
  const byMinute = new Map<string, Action[]>()
  for (const a of actions) {
    const key = minuteKey(a.at)
    byMinute.set(key, [...(byMinute.get(key) ?? []), a])
  }
  for (const [minute, list] of byMinute) {
    const existing = await env.STORE.get(`sim/timeline/${minute}.json`).then(o => o?.json() as Promise<Action[]> | undefined)
    await env.STORE.put(`sim/timeline/${minute}.json`, JSON.stringify([...(existing ?? []), ...list]))
  }
  await env.STORE.put(marker, JSON.stringify({ actions: actions.length, minutes: byMinute.size, at: new Date().toISOString() }))
}

// No public address: the driver is steered by sim/control.json in R2 ({"running": true|false}),
// read by the cron each minute, which also restarts the alarm chain if it ever breaks.
export default {
  async scheduled(_controller: ScheduledController, env: Env) {
    const clock = env.CLOCK.get(env.CLOCK.idFromName('clock'))
    const control = await env.STORE.get('sim/control.json').then(o => o?.json() as Promise<{ running?: boolean, load?: string[] }> | undefined).catch(() => undefined)
    for (const url of control?.load ?? []) await loadTimeline(env, url)
    const status = await clock.control(control?.running ? 'start' : 'pause')
    await env.STORE.put('sim/driver-status.json', JSON.stringify({ ...status, at: new Date().toISOString() }))
  },
}
