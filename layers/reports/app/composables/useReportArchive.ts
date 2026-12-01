// Archiving a saved report (REP-13), with Undo in the toast: the toast names the schedules it paused
// and the posts it is pinned to, and Undo resumes the schedules.
interface Archived { paused: { id: string, cadence: string, owner: string, mine: boolean }[], pinned: string[] }

export function useReportArchive() {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { offer } = useUndo()
  const { toRefusal } = useRefusal()
  const toast = useToast()

  async function archive(id: string, name: string, after?: () => unknown) {
    const send = (archived: boolean, resume?: string[]) => $api<Archived>(`/api/reports/definitions/${id}/archive`, { method: 'POST', body: { archived, resume } })
    try {
      const { paused, pinned } = await send(true)
      await refreshNuxtData('reports:definitions')
      const named = paused.map(p => t('reports.archived-paused-one', { cadence: t(`reports.schedules.cadences.${p.cadence}`), owner: p.mine ? t('reports.archived-paused-yours') : p.owner }))
      offer(t('reports.archived-toast', { name }), async () => {
        await send(false, paused.map(p => p.id))
        await refreshNuxtData('reports:definitions')
      }, [
        named.length ? t('reports.archived-paused', { count: named.length, list: named.join('; ') }) : '',
        pinned.length ? t('reports.archived-pinned', { posts: pinned.join(', ') }) : '',
      ].filter(Boolean).join(' ') || undefined)
      await after?.()
    }
    catch (e) {
      const r = toRefusal(e)
      toast.add({ title: r.reason, description: r.remedy, color: 'error' })
    }
  }

  return { archive }
}
