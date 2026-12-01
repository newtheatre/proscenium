// Turns on email sign-in with Cloudflare's published always-pass Turnstile test keys.
import { api, ownerClient } from './lib/client'

const client = await ownerClient()
console.log(JSON.stringify(await api(client, 'POST', '/api/core/credentials', { keys: { CORE_TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA' } })))
console.log(JSON.stringify(await api(client, 'PUT', '/api/core/settings/core.sign-in.turnstile-site-key', { value: '1x00000000000000000000AA' })))
