// Times page loads signed in as the Owner and signed out: bun sim/pagetime.ts <path...>
import { request } from 'playwright'
import { BASE, accessHeaders } from './lib/env'

for (const signedIn of [false, true]) {
  const c = await request.newContext({ baseURL: BASE, ...(signedIn ? { storageState: 'sim/out/owner-state.json' } : {}), extraHTTPHeaders: accessHeaders(), proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined })
  for (const path of process.argv.slice(2)) {
    const t = Date.now()
    const r = await c.get(path)
    console.log(signedIn ? 'in ' : 'out', path, r.status(), Date.now() - t)
  }
}
