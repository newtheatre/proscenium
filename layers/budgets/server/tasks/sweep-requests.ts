// Daily: approved requests past their date lapse (BC-17), decided ones past retention are anonymised,
// accepted funding awards past their last day to claim close (BC-38), and contacts are reminded of an
// offer as its day to answer by nears (BC-39).
import { defineTask, today } from '#kit'
import { closeLapsedAwards, remindUnanswered } from '../awards'
import { daily } from '../requests'

export default defineTask(async (unit) => {
  await daily(unit)
  await closeLapsedAwards(unit, await today())
  await remindUnanswered(unit, await today())
})
