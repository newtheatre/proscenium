// Daily: removes plans once festival.plan.keep-for has passed since their festival's last day (PL-8).
import { defineTask, today, useSetting } from '#kit'
import { prunePlans } from '../plan'

const DAY_SECONDS = 86_400 // not-policy: seconds in a day

export default defineTask(async (unit) => {
  const keepFor = Number(await useSetting('festival.plan.keep-for'))
  await prunePlans(unit, await today(), Math.floor(keepFor / DAY_SECONDS))
})
