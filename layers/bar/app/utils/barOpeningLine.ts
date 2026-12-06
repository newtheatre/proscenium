export interface BarOpeningFigures { state: 'open' | 'closed', openedAt: number, closedAt: number | null, paidMinor: number, sales: number }
type Words = { t: (key: string, values?: Record<string, string | number>) => string, money: (minor: number) => string, time: (at: number) => string }

// An opening's takings and when it opened or closed: "£120.00 from 14 sales · Since 18:30".
export function barOpeningLine(o: BarOpeningFigures, { t, money, time }: Words): string {
  return [
    t('bar.screens.openings.takings', { amount: money(o.paidMinor), count: o.sales }),
    o.state === 'open' ? t('bar.screens.openings.since', { time: time(o.openedAt) }) : t('bar.screens.openings.closed-at', { time: time(o.closedAt!) }),
  ].join(' · ')
}
