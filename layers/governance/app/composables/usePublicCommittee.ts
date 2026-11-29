// The public committee, read once per page however many ::committee and :post{key} it holds.
import type { PublicCommittee } from '../../shared/governance'

export function usePublicCommittee() {
  return useAPI<PublicCommittee>('/api/governance/committee/listed', { key: 'governance:public-committee' })
}
