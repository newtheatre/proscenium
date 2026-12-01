// Every email is kept in R2 under sim/mail/<address>/ and never sent: the cast's addresses are
// .invalid and the instance has no sending domain. The driver reads sign-in codes from here.
import { setMailer, type OutgoingEmail } from '../../../layers/core/server/notifications/mailer'
import { useContext } from '#kit/context'
import { newId } from '#kit/ids'
import { mailKey } from '../utils/sim'

export default defineNitroPlugin(() => {
  setMailer(async (message: OutgoingEmail) => {
    const id = newId('sml')
    const at = Date.now()
    await useContext().env.FILES!.put(`${mailKey(message.to)}${String(at).padStart(14, '0')}-${id}.json`, JSON.stringify({ id, at, ...message }))
    return { messageId: id }
  })
})
