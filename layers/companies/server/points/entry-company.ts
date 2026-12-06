// Contract for companies.entry-company (CO-51): the company an accepted programme entry's proposal named,
// such as a festival call's "Company or society" answer, so acceptance finds or makes that company.

export interface EntryCompany {
  /** The name as the applicant typed it, or null when this contributor knows none for the entry. Reads only. */
  companyNameFor: (entryId: string) => Promise<string | null>
}
