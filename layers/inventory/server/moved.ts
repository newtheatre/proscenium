// The refusals when a row changed between the read and the guarded write, one for each kind of record.
export const LOAN_MOVED = { code: 'inventory.loan.moved', reason: 'Someone else has just changed this loan.', remedy: 'Look at the loan again.' }
export const ITEM_MOVED = { code: 'inventory.item.moved', reason: 'Something else has just changed this item.', remedy: 'Look at the item again.' }
