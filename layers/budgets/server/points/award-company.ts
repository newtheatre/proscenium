// Contract for budgets.award-company (BC-39): who acts for the company an award goes to. Companies
// answers it, so Budgets, which only uses Companies, never reads Companies' tables.

export interface AwardCompany {
  /** The companies this account, or one merged into it, is a live contact of now. */
  companiesOf: (accountId: string) => Promise<string[]>
  /** The accounts that are live contacts of a company now, to tell of an offer. */
  contacts: (companyId: string) => Promise<string[]>
}
