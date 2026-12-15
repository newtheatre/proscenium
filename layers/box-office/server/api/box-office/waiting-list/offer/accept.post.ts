// Taking a waiting-list offer (BO-61): the tickets chosen for the held seats become a basket, which
// goes on to Check and pay as any other does.
import { z } from 'zod'
import { defineRoute, idSchema } from '#kit'
import { acceptOffer } from '../../../../waiting-list'

export default defineRoute({
  public: true,
  rateLimit: 'write',
  input: z.object({
    token: z.string().min(16).max(128), // not-policy: token length bounds
    lines: z.array(z.object({ ticketTypeId: idSchema('tty'), quantity: z.number().int().min(0).max(50) }).strict()).min(1).max(20), // not-policy: shape bounds
  }).strict(),
}, (_event, { input, unit }) => acceptOffer(unit.view(), input.token, input.lines))
