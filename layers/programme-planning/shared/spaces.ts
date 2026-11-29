// Rule W4: a space's changeover is its own, else the setting's, and never less than core's turnaround.
export function changeoverMinutes(stored: number | null, fallback: number, turnaround: number): number {
  return Math.max(stored ?? fallback, turnaround)
}

export interface PlanningSpace { id: string, name: string, venue: string, onBoard: boolean, changeoverMinutes: number | null, featureIds: string[] }
export interface PlanningSpaces { spaces: PlanningSpace[], changeoverMinutes: number, turnaroundMinutes: number, needs: { id: string, label: string }[] }
