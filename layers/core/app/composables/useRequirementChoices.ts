// FieldRequirements' items: what the sources offer, and any stored reference they no longer offer,
// under the label the server found for it, so saving never drops a requirement nobody chose to remove.
export interface RequirementChoices { options: { value: string, label: string }[], labels: Record<string, string> }

export function useRequirementChoices() {
  function requirementItems(choices: RequirementChoices, stored: string[]): { value: string, label: string }[] {
    const offered = new Set(choices.options.map(o => o.value))
    return [...choices.options, ...stored.filter(ref => !offered.has(ref)).map(ref => ({ value: ref, label: choices.labels[ref] ?? ref }))]
  }
  return { requirementItems }
}
