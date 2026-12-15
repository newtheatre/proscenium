// The Door list tab on a performance (UI-48): what the door has let in so far, and the ways to the
// door list and the scanner that this viewer may open.
interface DoorCount { headcount: { admitted: number, walkUps: number } }

export async function usePerformanceDoor(performanceId: () => string) {
  const { t } = useT()
  const opens = useConsoleOpens()
  const { data, status, error, refresh } = await useAPI<DoorCount>(() => `/api/box-office/performances/${encodeURIComponent(performanceId())}/headcount`, { key: `box-office:door-count:${performanceId()}` })

  const facts = computed(() => {
    const h = data.value?.headcount
    return h ? [{ label: t('box-office.performance-door.admitted'), value: String(h.admitted) }, { label: t('box-office.performance-door.walk-ups'), value: String(h.walkUps) }] : []
  })
  const links = computed(() => {
    const id = encodeURIComponent(performanceId())
    return [
      { label: t('box-office.performance-door.open'), to: `/console/box-office/performances/${id}/door`, icon: 'i-lucide-list', offered: opens(`/console/box-office/performances/${id}/door`) },
      // The scanner asks for the ability this tab already needs.
      { label: t('box-office.door.open-live'), to: `/live/door/${id}`, icon: 'i-lucide-scan-qr-code', offered: true },
    ].filter(link => link.offered)
  })
  return { data, status, error, refresh, facts, links }
}
