// The key to the rehearsal calendars' colours (console week and planner): red is a room still to settle.
const REHEARSALS_LEGEND = [
  { colour: 1, key: 'rehearsals.legend.settled' },
  { colour: 5, key: 'rehearsals.legend.unsettled' },
  { colour: 8, key: 'rehearsals.legend.cancelled' },
] as const

export const rehearsalsLegend = (t: (key: string) => string) => REHEARSALS_LEGEND.map(e => ({ colour: e.colour, label: t(e.key) }))
