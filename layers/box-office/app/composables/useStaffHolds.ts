// Staff holds on a performance (BO-36): what is held, and placing, changing and giving back a hold.
export interface StaffHold { id: string, label: string | null, bandId: string, band: string, held: number, endsAt: number | null, heldBy: string | null, createdAt: number }
export interface HoldBand { bandId: string, name: string, free: number }
export interface HoldForm { bandId: string, places: number, label: string, endsAt: number | null }

export function useStaffHolds(performanceId: () => string, refresh: () => Promise<unknown>) {
  const { $api } = useNuxtApp()
  const base = () => `/api/box-office/performances/${encodeURIComponent(performanceId())}/holds`
  const of = (hold: StaffHold) => `${base()}/${encodeURIComponent(hold.id)}`

  async function place(form: HoldForm): Promise<void> {
    await $api(base(), { method: 'POST', body: { ...form, label: form.label.trim() } })
    await refresh()
  }
  /** A new label or end goes on the hold; fewer places gives the difference back. */
  async function change(hold: StaffHold, form: HoldForm): Promise<void> {
    const label = form.label.trim()
    if (label !== (hold.label ?? '') || form.endsAt !== hold.endsAt)
      await $api(of(hold), { method: 'PATCH', body: { ...(label !== (hold.label ?? '') ? { label } : {}), ...(form.endsAt !== hold.endsAt ? { endsAt: form.endsAt } : {}) } })
    if (form.places < hold.held) await $api(`${of(hold)}/release`, { method: 'POST', body: { places: hold.held - form.places } })
    await refresh()
  }
  /** Every place back on sale; undone by holding as many again in the same part of the house, while they are free. */
  async function giveBack(hold: StaffHold): Promise<() => Promise<void>> {
    await $api(`${of(hold)}/release`, { method: 'POST', body: {} })
    await refresh()
    return () => place({ bandId: hold.bandId, places: hold.held, label: hold.label ?? '', endsAt: hold.endsAt })
  }
  return { place, change, giveBack }
}
