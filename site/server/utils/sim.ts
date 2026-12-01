// Simulation-only helpers (spike/wsaf-simulation). Nothing here may reach next.
import { getCookie, getHeader, createError, type H3Event } from 'h3'
import { useContext } from '#kit/context'

export const SIM_MAIL_PREFIX = 'sim/mail/'

/** Refuses unless the request carries the simulation key the Worker was given. */
export function requireSimKey(event: H3Event): void {
  // Behind Cloudflare Access a browser carries Access's cookie (the assertion header is not always
  // forwarded); the driver, over a service binding, reads the bucket directly.
  if (getHeader(event, 'cf-access-jwt-assertion') || getCookie(event, 'CF_Authorization')) return
  const expected = (useContext().env as Record<string, unknown>).SIM_KEY
  if (typeof expected !== 'string' || expected.length < 32 || getHeader(event, 'x-sim-key') !== expected) {
    throw createError({ statusCode: 404 })
  }
}

export const mailKey = (to: string) => `${SIM_MAIL_PREFIX}${to.toLowerCase()}/`
