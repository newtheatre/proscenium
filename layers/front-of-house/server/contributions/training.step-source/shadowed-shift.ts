// FH-51: a shadowed shift as a Training activity step (H1 to H4), for a duty the course author picks.
import { z } from 'zod'
import { getDuty } from '../../shifts'
import { shadowedShifts } from '../../shadowing'

export default {
  label: 'front-of-house.step-source.shadowed-shift',
  params: z.object({ dutyId: z.string().min(1) }).strict(),
  picker: 'FrontOfHouseShadowDutyPicker',
  async describe(params: Record<string, unknown>) {
    const duty = await getDuty(String(params.dutyId))
    return duty ? `Shadowed shift as ${duty.name}` : 'Shadowed shift on a duty no longer kept'
  },
  occurrences: (accountIds: string[], params: Record<string, unknown>, since: string) => shadowedShifts(accountIds, String(params.dutyId), since),
  event: 'front-of-house.shadow.confirmed',
}
