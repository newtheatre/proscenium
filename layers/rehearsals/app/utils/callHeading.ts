// A call's heading from its kind and title: "Rehearsal: Act 1 blocking", or the kind alone when the
// title says nothing more ("Read-through" titled "Read-through").
export function callHeading(kind: string, title: string | null, joiner = ': '): string {
  const said = title?.trim()
  return said && said.toLowerCase() !== kind.trim().toLowerCase() ? `${kind}${joiner}${said}` : kind
}
