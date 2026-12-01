// Re-dates the anonymised pretalx snapshot so the festival's first day falls on the run's first day,
// keeping each session's London wall-clock time: bun sim/redate.ts 2026-12-18
import { readFileSync, writeFileSync } from 'node:fs'

const FIRST_DAY = '2026-06-12'
const target = process.argv[2]
if (!/^\d{4}-\d{2}-\d{2}$/.test(target ?? '')) throw new Error('Give the run\'s first day as YYYY-MM-DD.')

const DAY = 86_400_000
const shift = Date.parse(`${target}T00:00:00Z`) - Date.parse(`${FIRST_DAY}T00:00:00Z`)
const londonOffset = (date: string) => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', timeZoneName: 'shortOffset' }).formatToParts(new Date(`${date}T12:00:00Z`))
  const name = parts.find(p => p.type === 'timeZoneName')!.value
  const hours = Number(name.replace('GMT', '') || 0)
  return `${hours < 0 ? '-' : '+'}${String(Math.abs(hours)).padStart(2, '0')}:00`
}
// "2026-06-15T12:00:00+01:00" keeps 12:00 London time on the shifted day.
const moveLocal = (value: string) => {
  const m = value.match(/^(\d{4}-\d{2}-\d{2})(T[\d:.]+)[+-]\d{2}:\d{2}$/)
  if (!m) return value
  const day = new Date(Date.parse(`${m[1]}T00:00:00Z`) + shift).toISOString().slice(0, 10)
  return `${day}${m[2]}${londonOffset(day)}`
}
const moveInstant = (value: string) => new Date(Date.parse(value) + Math.round(shift / DAY) * DAY).toISOString()

const json = JSON.parse(readFileSync('sim/data/pretalx-2026.json', 'utf8'))
const conference = json.schedule.conference
conference.start = moveInstant(conference.start)
conference.end = moveInstant(conference.end)
for (const day of conference.days) {
  day.day_start = moveInstant(day.day_start)
  day.day_end = moveInstant(day.day_end)
  if (day.date) day.date = moveLocal(`${day.date}T00:00:00+01:00`).slice(0, 10)
  for (const sessions of Object.values(day.rooms) as { date: string, start: string }[][]) {
    for (const s of sessions) {
      if (s.date) s.date = moveLocal(s.date)
      if (s.start) s.start = moveLocal(s.start)
    }
  }
}
writeFileSync('sim/data/pretalx-run.json', JSON.stringify(json))
const all = conference.days.flatMap((d: any) => Object.values(d.rooms).flat()) as { start: string }[]
console.log(JSON.stringify({ sessions: all.length, first: all.map(s => s.start).sort()[0], last: all.map(s => s.start).sort().at(-1) }))
