// Sets a sending domain and verifies it; the simulation mailer captures the test message.
import { api, ownerClient } from './lib/client'

const client = await ownerClient()
console.log(JSON.stringify(await api(client, 'PUT', '/api/core/settings/core.notifications.sending-domain', { value: 'mail.wsaf-sim.matt-is.gay', confirm: true })))
console.log(JSON.stringify(await api(client, 'POST', '/api/core/notifications/verify-domain', {})))
