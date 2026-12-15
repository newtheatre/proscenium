// A saved toast's next step ("Print 3 labels"), kept on screen as long as an Undo would be.
export interface NextStep { label: string, to: string, icon?: string }

const NEXT_STEP_MS = 10_000 // not-policy: as long as an Undo stays, the specification's ten seconds

/** What to spread into a toast for a next step, or nothing when there is none. */
export function nextStepToast(step: NextStep | undefined) {
  return step ? { duration: NEXT_STEP_MS, actions: [{ ...step, color: 'neutral' as const, variant: 'outline' as const }] } : {}
}
