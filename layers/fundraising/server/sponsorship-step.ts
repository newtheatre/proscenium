// Moving a sponsorship on by hand (part 3): agreeing asks nothing more; withdrawing asks why, as a
// grant's withdrawal does (GR3), and the reason is kept on the sponsorship, never in the audit.
import { z } from 'zod'

export const sponsorshipStep = z.discriminatedUnion('step', [
  z.object({ step: z.literal('agree') }).strict(),
  z.object({ step: z.literal('withdraw'), reason: z.string().trim().min(1).max(500) }).strict(), // not-policy: shape bound
])
export type SponsorshipStep = z.infer<typeof sponsorshipStep>
