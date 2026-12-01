// An API client for the seed: the Owner's browser state, through Access and the session proxy.
import { request, type APIRequestContext } from 'playwright'
import { BASE, accessHeaders } from './env'

export async function ownerClient(): Promise<APIRequestContext> {
  return request.newContext({
    baseURL: BASE,
    storageState: 'sim/out/owner-state.json',
    extraHTTPHeaders: { ...accessHeaders(), origin: BASE },
    proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined,
  })
}

export async function api<T = any>(client: APIRequestContext, method: string, path: string, body?: unknown, tries = 4): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      const r = await client.fetch(path, { method, data: body, headers: method === 'GET' ? {} : { 'idempotency-key': crypto.randomUUID() } })
      const text = await r.text()
      if (!r.ok()) throw Object.assign(new Error(`${method} ${path} ${r.status()} ${text.slice(0, 600)}`), { status: r.status() })
      return (text ? JSON.parse(text) : null) as T
    }
    catch (error) {
      const status = (error as { status?: number }).status
      if ((status && status < 500) || i >= tries) throw error
      await new Promise(r => setTimeout(r, 2000 * (i + 1)))
    }
  }
}
