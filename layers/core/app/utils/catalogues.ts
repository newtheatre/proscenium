// A browser holds only the catalogues of the modules its pages have used, each fetched once as its
// own file (docs/kit/interface.md, under Page types).
type Catalogue = Record<string, string>

/** The module a catalogue file belongs to: the folder above its `i18n`, or the core's own (`../../i18n/`). */
export function catalogueModule(path: string): string {
  const folder = /([^/]+)\/i18n\//.exec(path)?.[1]
  return !folder || folder === '..' ? 'core' : folder
}

/** Fetches catalogues by module and hands each to `add` once; a failed fetch is tried again next time. */
export function catalogueLoader(files: Record<string, () => Promise<Catalogue>>, add: (catalogue: Catalogue) => void) {
  const fetching = new Map<string, Promise<void>>()
  const fetchOne = (path: string) => {
    let done = fetching.get(path)
    if (!done) {
      done = files[path]!().then(add, (error: unknown) => {
        fetching.delete(path)
        throw error
      })
      fetching.set(path, done)
    }
    return done
  }
  return {
    /** The named modules' catalogues, or every one when none is named. */
    async load(modules?: readonly string[]): Promise<void> {
      const paths = Object.keys(files).filter(path => !modules || modules.includes(catalogueModule(path)))
      await Promise.all(paths.map(fetchOne))
    },
  }
}
