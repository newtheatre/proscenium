// Which way to a competency is nearest for a person (M13, R5): the largest share of its items held, the earlier on a tie.
export function nearestWay<W extends { items: { held: boolean }[] }>(routes: W[]): W | undefined {
  const share = (w: W) => w.items.filter(i => i.held).length / w.items.length
  return routes.reduce<W | undefined>((best, w) => !best || share(w) > share(best) ? w : best, undefined)
}
