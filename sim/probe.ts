// Ad hoc API calls as the Owner: bun sim/probe.ts GET /api/core/modules
import { api, ownerClient } from './lib/client'
const [method = 'GET', path = '/api/core/me', body] = process.argv.slice(2)
const client = await ownerClient()
console.log(JSON.stringify(await api(client, method, path, body ? JSON.parse(body) : undefined), null, 1))
