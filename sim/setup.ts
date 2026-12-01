// First-run setup of the simulation instance, with a virtual passkey: bun sim/setup.ts
// Saves the Owner's browser state to sim/out/owner-state.json for the seed.
import { chromium } from 'playwright'
import { BASE, accessHeaders } from './lib/env'

const browser = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {})
const context = await browser.newContext({ extraHTTPHeaders: accessHeaders() })
const page = await context.newPage()
const cdp = await context.newCDPSession(page)
await cdp.send('WebAuthn.enable')
await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })
await page.goto(`${BASE}/setup`)
const result = await page.evaluate(async () => {
  const post = async (path: string, body: unknown) => {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const text = await r.text()
    if (!r.ok) throw new Error(`${path} ${r.status} ${text.slice(0, 500)}`)
    return JSON.parse(text)
  }
  const { options } = await post('/api/core/setup/start', {
    name: 'Simulation Owner', address: 'owner@wsaf-sim.invalid',
    theatre: { name: 'Warwick Student Arts Festival', timeZone: 'Europe/London', country: 'GB', contactEmail: 'info@wsaf-sim.invalid' },
  })
  const created = await navigator.credentials.create({ publicKey: (PublicKeyCredential as any).parseCreationOptionsFromJSON(options) }) as any
  const { recoveryCodes } = await post('/api/core/setup/passkey', { response: created.toJSON() })
  const done = await post('/api/core/setup/finish', { code: recoveryCodes[0] })
  return { done, codes: recoveryCodes.length }
})
console.log(JSON.stringify(result))
await context.storageState({ path: 'sim/out/owner-state.json' })
await browser.close()
