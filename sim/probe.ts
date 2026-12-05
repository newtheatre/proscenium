// Ad hoc read through the Owner's session: bun sim/probe.ts <path>
import { api, ownerClient } from './lib/client'
const client = await ownerClient()
console.log(JSON.stringify(await api(client, 'GET', process.argv[2]!), null, 1).slice(0, Number(process.env.MAX ?? 3000)))
