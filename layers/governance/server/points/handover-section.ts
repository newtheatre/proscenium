// Contract for governance.handover-section (agreed with Reports, 23 November 2026): one part of a
// handover pack. Blocks hold aggregates and links only, never a person's data, as the next holder reads them.
import type { HandoverBlock } from '../../shared/governance'

export interface HandoverSection {
  /** A translation key for the section's heading. */
  label: string
  order: number
  /** Checked on the governance.post record; without it the reader sees nothing of the section. */
  ability?: string
  /** The committee year being handed over, London dates; null when the section has nothing for this post. */
  render: (input: { postId: string, committeeYear: { from: string, to: string } }) => Promise<{ blocks: HandoverBlock[] } | null>
}
