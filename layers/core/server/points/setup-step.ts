// Contract for core.setup-step: one first step of a switched-on module, listed on "Get your theatre
// ready" after core's own. Its label is the module's `<module>.setup-steps.<rest of id>` string.
export interface SetupStep {
  /** Where the step is done. */
  to: string
  /** Whether the module is not usable until it is done; an optional step is not counted as to go. */
  required: boolean
  order?: number
  /** Whether what the step asks for is there now, so it stays done however it was done. */
  done: () => Promise<boolean>
}
