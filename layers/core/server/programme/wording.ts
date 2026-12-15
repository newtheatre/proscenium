// A season's public words (C-67): the first contributor in manifest order that applies to it. A
// contributor that fails is logged and counts as not applying, so the usual words show.
import { all, log, usePoint } from '#kit'
import type { PublicWording, Wording } from '../points/public-wording'

interface Source { id: string, value: PublicWording }

const failed = (source: Source, error: unknown) => log.warn('core.public-wording.contributor-failed', { contributor: source.id, error: error instanceof Error ? error.message : String(error) })

async function applies(source: Source, seasonId: string): Promise<boolean> {
  try {
    return await source.value.appliesTo(seasonId)
  }
  catch (error) {
    failed(source, error)
    return false
  }
}

async function termsOf(source: Source, seasonId: string): Promise<Wording | null> {
  const terms = source.value.terms
  try {
    return typeof terms === 'function' ? await terms(seasonId) : terms
  }
  catch (error) {
    failed(source, error)
    return null
  }
}

/** The words a season's public pages, emails and feed use; null keeps the usual ones. */
export async function publicWordingFor(seasonId: string | null | undefined): Promise<Wording | null> {
  if (!seasonId) return null
  for (const source of await usePoint<PublicWording>('core.public-wording')) {
    const terms = await applies(source, seasonId) ? await termsOf(source, seasonId) : null
    if (terms) return terms
  }
  return null
}

/** Seasons, not archived, that more than one contributor gives words to, with the contributors' ids. */
export async function wordingClashes(): Promise<{ season: string, contributors: string[] }[]> {
  const sources = await usePoint<PublicWording>('core.public-wording')
  if (sources.length < 2) return []
  const seasons = await all<{ id: string, name: string }>('SELECT id, name FROM core_seasons WHERE state <> \'archived\' ORDER BY name')
  const clashes: { season: string, contributors: string[] }[] = []
  for (const season of seasons) {
    const applying: string[] = []
    for (const source of sources) if (await applies(source, season.id)) applying.push(source.id)
    if (applying.length > 1) clashes.push({ season: season.name, contributors: applying })
  }
  return clashes
}
