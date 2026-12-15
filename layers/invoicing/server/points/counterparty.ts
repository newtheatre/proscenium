// Contract for invoicing.counterparty: who an invoice is made out to, for a party another module keeps.
export interface Counterparty {
  details: (id: string) => Promise<{ name: string, address: string, email: string | null, taxNumber: string | null } | null>
}
