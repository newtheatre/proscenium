// Sums one day's results into sim/report/<day>.json, for the report. Run from the cron, one day a run.
import type { Outcome } from './actions'

const q = (a: number[]) => {
  a.sort((x, y) => x - y)
  return a.length ? { n: a.length, p50: a[Math.floor(a.length * 0.5)], p90: a[Math.floor(a.length * 0.9)], p95: a[Math.floor(a.length * 0.95)], max: a.at(-1) } : { n: 0 }
}

export async function aggregateDay(store: R2Bucket, day: string): Promise<void> {
  const keys: string[] = []
  let cursor: string | undefined
  do {
    const page = await store.list({ prefix: `sim/results/${day}`, cursor })
    keys.push(...page.objects.map(o => o.key))
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  const all: (Outcome & { args?: Record<string, unknown> })[] = []
  for (let i = 0; i < keys.length; i += 50) {
    const parts = await Promise.all(keys.slice(i, i + 50).map(k => store.get(k).then(o => o?.json<Outcome[]>())))
    for (const p of parts) all.push(...(p ?? []))
  }
  const by: Record<string, { ok: number, fail: number }> = {}
  const fails: Record<string, number> = {}
  const scans: Record<string, number> = {}
  const ms: Record<string, number[]> = {}
  const msByHour: Record<string, Record<string, number[]>> = {}
  const steps: Record<string, number[]> = { page: [], basket: [], checkout: [] }
  const perHour: Record<string, number> = {}
  for (const o of all) {
    if (o.status === 202) continue
    const b = by[o.kind] ??= { ok: 0, fail: 0 }
    if (o.ok) b.ok++
    else b.fail++
    if (!o.ok) {
      const d = `${o.kind}: ${String(o.detail).replace(/perf_\w+/g, 'perf').replace(/\d+ (are|is) left, so \d+/, 'N left, so M').replace(/\/20\d\d-\d\d-\d\d/, '/DAY').slice(0, 140)}`
      fails[d] = (fails[d] ?? 0) + 1
    }
    if (o.kind === 'door-sweep' && o.status === 200 && o.detail?.startsWith('{')) for (const [r, n] of Object.entries(JSON.parse(o.detail) as Record<string, number>)) scans[r] = (scans[r] ?? 0) + n
    ;(ms[o.kind] ??= []).push(o.ms)
    const h = new Date(o.at).toISOString().slice(11, 13)
    perHour[h] = (perHour[h] ?? 0) + 1
    ;((msByHour[h] ??= {})[o.kind] ??= []).push(o.ms)
    if (o.kind === 'book' && o.ok) {
      const m = String(o.detail).match(/page (\d+) basket (\d+) checkout (\d+)/)
      if (m) { steps.page!.push(+m[1]!); steps.basket!.push(+m[2]!); steps.checkout!.push(+m[3]!) }
    }
  }
  const late = q(all.map(o => o.late))
  await store.put(`sim/report/${day}.json`, JSON.stringify({
    day, files: keys.length, total: all.length, by, fails, scans, perHour, late,
    ms: Object.fromEntries(Object.entries(ms).map(([k, v]) => [k, q(v)])),
    p50ByHour: Object.fromEntries(Object.entries(msByHour).map(([h, kinds]) => [h, Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, q(v).p50]))])),
    steps: Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, q(v)])),
  }))
}
