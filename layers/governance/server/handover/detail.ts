// A pack's page (GV-13, GV-14): its checklist, notes, attachments, the post's documents now and the sections, with
// who is handing over to whom and what the reader may do.
import { all } from '#kit'
import type { Actor } from '#kit'
import { accountLabel } from '#modules/core'
import { listDocuments } from '../register/documents'
import { attachmentsOf, type PackAttachment } from './attachments'
import { graceEnds, incomingHolder, packAccess, requireAccess } from './packs'
import type { PackAccess, PackRow } from './packs'
import { sectionsFor } from './sections'
import type { SectionView } from './sections'

export interface PackItem { id: string, text: string, doneAt: number | null, doneBy: string | null }
export interface PackNote { id: string, heading: string, body: string, author: string, updatedAt: number }
export interface PackListRow { id: string, postId: string, postName: string, yearFrom: string, state: PackRow['state'], outgoing: string | null, readyAt: number | null }
export interface PackDetail extends PackListRow {
  incoming: string | null
  graceEnds: string
  receivedAt: number | null
  items: PackItem[]
  notes: PackNote[]
  attachments: PackAttachment[]
  documents: { id: string, title: string, state: string }[]
  sections: SectionView[]
  access: PackAccess
}

const DOCUMENTS_SECTION = 'governance.documents'

const label = (id: string | null) => id ? accountLabel(id) : Promise.resolve(null)

export async function listRow(pack: PackRow): Promise<PackListRow> {
  return { id: pack.id, postId: pack.postId, postName: pack.postName, yearFrom: pack.yearFrom, state: pack.state, outgoing: await label(pack.outgoingId), readyAt: pack.readyAt }
}

async function items(packId: string): Promise<PackItem[]> {
  const rows = await all<Omit<PackItem, 'doneBy'> & { by: string | null }>('SELECT id, text, done_at AS doneAt, done_by AS by FROM governance_handover_items WHERE pack_id = ? ORDER BY sort_order, id', packId)
  return Promise.all(rows.map(async ({ by, ...r }) => ({ ...r, doneBy: await label(by) })))
}

async function notes(packId: string): Promise<PackNote[]> {
  const rows = await all<Omit<PackNote, 'author'> & { authorId: string }>('SELECT id, heading, body, author_id AS authorId, updated_at AS updatedAt FROM governance_handover_notes WHERE pack_id = ? ORDER BY sort_order, id', packId)
  return Promise.all(rows.map(async ({ authorId, ...r }) => ({ ...r, author: await accountLabel(authorId) })))
}

/** Who received it: the holder of the term recorded on receiving. */
async function receiver(pack: PackRow): Promise<string | null> {
  const [row] = await all<{ id: string }>('SELECT account_id AS id FROM governance_terms WHERE id = ?', pack.incomingTermId)
  return row?.id ?? null
}

async function incoming(pack: PackRow): Promise<string | null> {
  return label(pack.state === 'received' ? await receiver(pack) : await incomingHolder(pack))
}

export async function packDetail(actor: Actor, pack: PackRow): Promise<PackDetail> {
  await requireAccess(actor, pack, 'read')
  // One documents list: the live one while the pack is written; once ready, the frozen section alone.
  const open = pack.state === 'open'
  const documents = open ? (await listDocuments('d.owner_post_id = ? AND d.retired_at IS NULL', pack.postId)).map(d => ({ id: d.id, title: d.title, state: d.state })) : []
  return {
    ...await listRow(pack),
    incoming: await incoming(pack),
    graceEnds: await graceEnds(pack),
    receivedAt: pack.receivedAt,
    items: await items(pack.id),
    notes: await notes(pack.id),
    attachments: await attachmentsOf(pack.id),
    documents,
    sections: (await sectionsFor(actor, pack)).filter(s => !open || s.section !== DOCUMENTS_SECTION),
    access: await packAccess(actor, pack),
  }
}
