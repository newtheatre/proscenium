// Daily: approved requests past their date lapse (BC-17), decided ones past retention are anonymised,
// and accepted funding awards past their last day to claim close (BC-38).
import { defineTask, today } from '#kit'
import { closeLapsedAwards } from '../awards'
import { daily } from '../requests'

export default defineTask(async (unit) => {
  await daily(unit)
  await closeLapsedAwards(unit, await today())
})
