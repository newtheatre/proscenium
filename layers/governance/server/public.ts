// The public committee page (GV-05): listed bodies and their listed posts in order, each post's own
// address, and holders by name only with their agreement. Never an account id or a personal address.
import { first, localDate, today, useSetting } from '#kit'
import type { PublicBody, PublicCommittee, PublicPost } from '../shared/governance'
import { listBodies } from './bodies'
import { listPostRows } from './posts'
import { currentTerms } from './services'
import { mayBeOutOfDate } from './term-dates'

const DAY = 86_400 // not-policy: seconds in a day

/** GV-05.3: the newest start among a body's terms, so a term of the new committee year clears the notice. */
export async function bodyOutOfDate(bodyId: string, on: string): Promise<boolean> {
  const yearEnd = await useSetting('core.organisation.year-end') as string | null
  if (!yearEnd || !await useSetting('governance.committee.out-of-date-notice')) return false
  const grace = Math.floor((await useSetting('governance.handover.grace') as number) / DAY)
  const latest = await first<{ s: string | null }>('SELECT max(t.starts_on) AS s FROM governance_terms t JOIN governance_posts p ON p.id = t.post_id WHERE p.body_id = ?', bodyId)
  return mayBeOutOfDate(on, yearEnd, grace, latest?.s ?? null)
}

async function publicBody(body: { id: string, name: string, description: string | null }, on: string): Promise<PublicBody> {
  const [posts, terms] = await Promise.all([listPostRows({ bodyId: body.id }), currentTerms({ bodyId: body.id })])
  const listed = posts.filter(p => p.listed && !p.archived)
  return {
    id: body.id,
    name: body.name,
    description: body.description,
    outOfDate: await bodyOutOfDate(body.id, on),
    posts: listed.map((p): PublicPost => {
      const holders = terms.filter(t => t.postId === p.id).map(t => ({ name: t.showName ? t.name : null, bio: t.showName ? t.bio : null }))
      return { key: p.key, name: p.name, description: p.description, roleAddress: p.roleAddress, holders, vacant: !holders.length }
    }),
  }
}

/** GV-05.4: when a listed term last changed (recorded, ended or its listing chosen), as a theatre date. */
async function lastChanged(): Promise<string | null> {
  const row = await first<{ at: number | null }>(`SELECT max(max(t.created_at, coalesce(e.created_at, 0), coalesce(l.updated_at, 0))) AS at
    FROM governance_terms t JOIN governance_posts p ON p.id = t.post_id JOIN governance_bodies b ON b.id = p.body_id
      LEFT JOIN governance_term_ends e ON e.term_id = t.id LEFT JOIN governance_term_listings l ON l.term_id = t.id
    WHERE p.listed = 1 AND p.archived_at IS NULL AND b.listed = 1 AND b.archived_at IS NULL`)
  return row?.at ? await localDate(row.at) : null
}

export async function publicCommittee(): Promise<PublicCommittee> {
  const on = await today()
  const bodies = (await listBodies()).filter(b => b.listed && !b.archived)
  return { bodies: await Promise.all(bodies.map(b => publicBody(b, on))), lastChanged: await lastChanged() }
}
