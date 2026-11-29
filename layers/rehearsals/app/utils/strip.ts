// The planner's unavailable strip (P1): a person shown by initials, the full name on hover or focus.
export const rehearsalsInitials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]!.toLocaleUpperCase()).join('') // not-policy: two initials at most
