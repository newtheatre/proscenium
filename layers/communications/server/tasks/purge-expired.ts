// Daily: sign-ups never confirmed within the window are forgotten, each leaving an expired record (part 3).
import { defineTask } from '#kit'
import { purgeExpired } from '../links'

export default defineTask(async (unit) => {
  await purgeExpired(unit)
})
