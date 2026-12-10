// F-10: the conformance checks notice when code and declarations disagree.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { publicComponentProblems } from '../../scripts/checks/site'
import { markdownKeyProblems, writtenInMarkdown } from '../../scripts/checks/markdown'
import { deployButtonProblems, exampleNames } from '../../scripts/checks/deploy'
import { parseRoute, RESERVED_PREFIXES } from '../../scripts/checks/routes'
import { checkAccountComparisons, checkTranslations } from '../../scripts/checks/source'
import { ROOT } from '../../scripts/lib/paths'

function route(path: string, source: string) {
  const root = mkdtempSync(join(tmpdir(), 'route-'))
  const file = join(root, path)
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, source)
  return parseRoute(file, root)
}

describe('the route check', () => {
  it('reads a route\'s declaration', () => {
    const info = route('lost-property/items.post.ts', 'export default defineRoute({ ability: \'lost-property.items.record\', rateLimit: \'write\', input: schema }, handler)')
    expect(info).toMatchObject({ module: 'lost-property', method: 'post', path: '/api/lost-property/items', usesDefineRoute: true, ability: 'lost-property.items.record', rateLimit: 'write', input: true })
  })
  it('notices a route with neither ability nor public: true', () => {
    const info = route('lost-property/items.get.ts', 'export default defineRoute({ rateLimit: \'default\' }, handler)')
    expect(info.ability).toBeUndefined()
    expect(info.public).toBe(false)
  })
  it('notices a route not written with defineRoute', () => {
    expect(route('lost-property/items.get.ts', 'export default defineEventHandler(() => 1)').usesDefineRoute).toBe(false)
  })
})

describe('the reserved address list', () => {
  it('holds the platform\'s prefixes', () => {
    expect(RESERVED_PREFIXES).toEqual(expect.arrayContaining(['account', 'console', 'admin', 'sign-in', 'setup', 'api', 'files', 'whats-on', 'shows', 'book', 'forms', 'mailing']))
  })
})

describe('public component aliases', () => {
  it('refuse a clash, an HTML element and a component outside its module\'s name', () => {
    const problems = publicComponentProblems([
      { module: 'public-site', id: 'whats-on', component: 'PublicSiteWhatsOn', alias: 'whats-on' },
      { module: 'core', id: 'listings', component: 'CoreListings', alias: 'whats-on' },
      { module: 'core', id: 'callout', component: 'CoreCallout', alias: 'section' },
      { module: 'core', id: 'apply', component: 'AccessApplication', alias: 'access-application' },
    ])
    expect(problems).toHaveLength(3)
    expect(problems.join('\n')).toMatch(/already public-site's/)
    expect(problems.join('\n')).toMatch(/<section>/)
    expect(problems.join('\n')).toMatch(/start with its module's name, Core/)
  })
  it('accept distinct aliases', () => {
    expect(publicComponentProblems([
      { module: 'core', id: 'access-application', component: 'CoreAccessApplication', alias: 'access-application' },
      { module: 'core', id: 'setting' },
    ])).toEqual([])
  })
})

describe('the account scope check', () => {
  const registry = { tables: new Map<string, any>([
    ['lost_property_claims', { meta: { columns: { accountId: { sql: 'account_id', meta: { account: { role: 'subject', onMerge: 'alias' } } } } } }],
    ['lost_property_ledger', { meta: { columns: { accountId: { sql: 'account_id', meta: { class: 'internal' } } } } }],
  ]) }
  const problems = (source: string) => {
    const root = mkdtempSync(join(tmpdir(), 'account-'))
    mkdirSync(join(root, 'server'), { recursive: true })
    writeFileSync(join(root, 'server', 'claims.ts'), source)
    return checkAccountComparisons([{ found: { root: relative(ROOT, root) } } as any], registry)
  }

  it('refuses comparing an account column to an id, in SQL or with Drizzle', () => {
    expect(problems("await all('SELECT * FROM lost_property_claims WHERE account_id = ?', id)")).toHaveLength(1)
    expect(problems("await all('SELECT * FROM lost_property_claims WHERE account_id IN (SELECT value FROM json_each(?))', ids)")).toHaveLength(1)
    expect(problems('await useDb().select().from(claims).where(eq(claims.accountId, id))')).toHaveLength(0) // accountId is also a ledger column, so Drizzle names are judged only when unambiguous
  })
  it('accepts the scope, a column of the same name that is not an account, and a reasoned exact match', () => {
    expect(problems('await useDb().select().from(claims).where(inAccountScope(claims.accountId, id))')).toEqual([])
    expect(problems("await all('SELECT * FROM lost_property_ledger WHERE account_id = ?', id)")).toEqual([])
    expect(problems('where(exactAccount(claims.accountId, id))')).toHaveLength(1)
    expect(problems('where(exactAccount(claims.accountId, id)) // exact-account: the claim is keyed by the person who made it')).toEqual([])
  })
  it('passes an assignment in an UPDATE and a stand-in declaring exactAccount', () => {
    expect(problems("sql: 'UPDATE lost_property_claims SET account_id = ?, updated_at = ? WHERE id = ?'")).toEqual([])
    expect(problems("sql: 'UPDATE lost_property_claims SET note = ? WHERE account_id = ?'")).toHaveLength(1)
    expect(problems('export function exactAccount(column: string, accountId: string) {')).toEqual([])
  })
})

describe('figure help (REP-17)', () => {
  const registry = { settings: new Map(), settingRules: new Map(), abilities: new Map(), settingPages: new Map() }
  const problems = (strings: Record<string, string>, contributions: Record<string, Record<string, { label: string }>>) => {
    const root = mkdtempSync(join(tmpdir(), 'figures-'))
    mkdirSync(join(root, 'i18n'), { recursive: true })
    writeFileSync(join(root, 'i18n', 'en-GB.json'), JSON.stringify({ 'x-tally.module.name': 'Tally', 'x-tally.module.description': 'Counts', ...strings }, null, 2))
    return checkTranslations([{ found: { root: relative(ROOT, root) }, manifest: { id: 'x-tally' }, handlers: { contributions } } as any], registry)
  }

  it('needs every figure\'s name and help text, per person too', () => {
    const found = problems({ 'x-tally.measures.heads': 'Heads' }, { 'core.measure': { heads: { label: 'x-tally.measures.heads' } }, 'core.person-measure': { shifts: { label: 'x-tally.measures.shifts' } } })
    expect(found).toHaveLength(3)
    expect(found.join('\n')).toContain('x-tally.measures.heads.help')
    expect(found.join('\n')).toContain('x-tally.measures.shifts.help')
  })
  it('passes a figure with both', () => {
    expect(problems({ 'x-tally.measures.heads': 'Heads', 'x-tally.measures.heads.help': 'People through the door.' }, { 'core.measure': { heads: { label: 'x-tally.measures.heads' } } })).toEqual([])
  })
})

describe('names of record kinds', () => {
  const registry = { settings: new Map(), settingRules: new Map(), abilities: new Map(), settingPages: new Map(), records: new Map([['x-tally.count', { module: 'x-tally', decl: {} }]]) }
  const problems = (strings: Record<string, string>) => {
    const root = mkdtempSync(join(tmpdir(), 'records-'))
    mkdirSync(join(root, 'i18n'), { recursive: true })
    writeFileSync(join(root, 'i18n', 'en-GB.json'), JSON.stringify({ 'x-tally.module.name': 'Tally', 'x-tally.module.description': 'Counts', ...strings }, null, 2))
    return checkTranslations([{ found: { root: relative(ROOT, root) }, manifest: { id: 'x-tally' }, handlers: {} } as any], registry)
  }

  it('lets a module name a kind of record it declares, for the audit log', () => {
    expect(problems({ 'x-tally.records.count': 'Count' })).toEqual([])
  })
  it('refuses a name for a kind of record nobody declares', () => {
    expect(problems({ 'x-tally.records.tally': 'Tally' }).join('\n')).toContain('"x-tally.records.tally" is not used by any declaration')
  })
})

describe('counts of changed rows', () => {
  it('allows a test against nought and refuses an exact count', async () => {
    const { exactChangeCounts } = await import('../../scripts/checks/source')
    expect(exactChangeCounts([
      'if (claim.meta.changes !== 1) return',
      'if (!(claim.meta.changes > 0)) return',
      'const queued = jobs.filter(j => (results[j.index]?.meta?.changes ?? 0) > 0)',
      'if (result.meta.changes === 2) ok()',
      'if (1 === result.meta.changes) ok()',
      'return { reset: reset.meta.changes ?? 0 }',
      "'SELECT CASE WHEN changes() = 1 THEN 1 END'",
      'if (res.changes >= 3) more()',
    ].join('\n'))).toEqual([1, 4, 5, 8])
  })
})

describe('the interface check', () => {
  it('sends every print through usePrint, so the printout carries the theatre\'s brand', async () => {
    const { interfaceProblems } = await import('../../scripts/checks/interface')
    expect(interfaceProblems('page.vue', 'const print = () => window.print()').map(p => p.line)).toEqual([1])
    expect(interfaceProblems('page.vue', '  void nextTick(() => window.print())').map(p => p.line)).toEqual([1])
    expect(interfaceProblems('usePrint.ts', 'window.print()')).toEqual([])
    expect(interfaceProblems('page.vue', 'const { print } = usePrint(title)')).toEqual([])
  })

  it('flags what the kit replaces, and leaves the kit\'s own components alone', async () => {
    const { interfaceProblems } = await import('../../scripts/checks/interface')
    const source = [
      '<form @submit.prevent="save">',
      '  <UInput',
      '    v-model="name"',
      '    class="w-full"',
      '  />',
      '  <UInput type="date" />',
      '  <ul class="divide-y divide-default rounded-lg border border-default">',
      '  <UButton class="w-full" />',
      '  <UInput class="w-48" />',
      '</form>',
      'const d = new Intl.DateTimeFormat(\'en-GB\')',
    ].join('\n')
    expect(interfaceProblems('page.vue', source).map(p => p.line)).toEqual([1, 4, 6, 7, 11, 11])
    expect(interfaceProblems('SettingsSections.vue', '<form novalidate>')).toEqual([])
    expect(interfaceProblems('RecordList.vue', '<ul class="divide-y rounded-lg border">')).toEqual([])
    expect(interfaceProblems('useDates.ts', 'new Intl.DateTimeFormat(language)')).toEqual([])
    // An icon-only button is IconButton's job; one with a label, or with content of its own, is not.
    const buttons = [
      '<UButton',
      '  icon="i-lucide-trash-2"',
      '  :aria-label="`Delete ${name}`"',
      '/>',
      '<UButton icon="i-lucide-plus" label="Add" aria-label="Add a venue" />',
      '<UButton :aria-label="pick"><span /></UButton>',
    ].join('\n')
    expect(interfaceProblems('page.vue', buttons).map(p => p.line)).toEqual([1])
    expect(interfaceProblems('IconButton.vue', buttons)).toEqual([])
  })

  it('refuses a coloured accent bar down the side of a card', async () => {
    const { interfaceProblems } = await import('../../scripts/checks/interface')
    expect(interfaceProblems('page.vue', '<li class="rounded-lg border border-s-4 border-default border-s-primary p-4">').map(p => p.line)).toEqual([1])
    expect(interfaceProblems('page.vue', '<div class="border-l-4 border-l-amber-500">').map(p => p.line)).toEqual([1])
    expect(interfaceProblems('page.vue', '<blockquote class="border-l-2 border-default pl-3">')).toEqual([])
    expect(interfaceProblems('page.vue', '<li class="rounded-lg border border-default p-4">')).toEqual([])
  })

  it('leaves checking to the schema, not the browser\'s bubbles', async () => {
    const { interfaceProblems } = await import('../../scripts/checks/interface')
    const source = [
      '<UForm',
      '  :schema="schema"',
      '  @submit="save"',
      '>',
      '  <UFormField',
      '    name="email"',
      '    required',
      '  >',
      '    <UInput',
      '      v-model="email"',
      '      required',
      '    />',
      '  </UFormField>',
      '  <UForm nested />',
      '</UForm>',
      '<UForm novalidate :schema="schema" />',
    ].join('\n')
    expect(interfaceProblems('page.vue', source).map(p => p.line)).toEqual([1, 9])
    expect(interfaceProblems('SettingsSections.vue', '<form @submit.prevent="save">').map(p => p.line)).toEqual([1])
  })

  it('refuses the parts the kit sweep found drawn by hand', async () => {
    const { interfaceProblems } = await import('../../scripts/checks/interface')
    const source = [
      '<UButton',
      '  type="submit"',
      '  form="venue"',
      '  loading-auto',
      '/>',
      '<UButton type="submit" form="venue" :loading="venueForm?.loading" />',
      '<UInputNumber v-model="count" />',
      'const money = new Intl.NumberFormat(\'en-GB\', { style: \'currency\' })',
      "import { encode } from 'uqr'",
      "useSeoMeta({ title: 'Your tickets' })",
      '<div class="lg:sticky lg:top-4">',
      '<EmptyState title="None">',
      '  <template #actions>',
      '    <UButton',
      '      :label="t(\'add\')"',
      '      @click="add"',
      '    />',
      '  </template>',
      '</EmptyState>',
      '<EmptyState title="None">',
      '  <template #actions>',
      '    <UButton label="Add" color="neutral" variant="outline" />',
      '  </template>',
      '</EmptyState>',
      '<USeparator />',
      '<h3 class="text-sm">On the night</h3>',
    ].join('\n')
    expect(interfaceProblems('x.vue', source, 'pages/console/x.vue').map(p => p.line)).toEqual([1, 7, 8, 9, 10, 11, 12, 25])
    // The kit's own parts wrap what they replace; only the kit's formatters name a default language.
    expect(interfaceProblems('FieldNumber.vue', '<UInputNumber v-bind="$attrs" />', 'components/FieldNumber.vue')).toEqual([])
    expect(interfaceProblems('QrCode.vue', "import { encode } from 'uqr'", 'components/QrCode.vue')).toEqual([])
    expect(interfaceProblems('FieldGroup.vue', '<USeparator />\n<h3 :id="id">', 'components/FieldGroup.vue')).toEqual([])
    // Outside the console and Admin a sticky header may have its own offset.
    expect(interfaceProblems('x.vue', '<div class="lg:sticky lg:top-24">', 'pages/whats-on/x.vue')).toEqual([])
    expect(interfaceProblems('x.vue', '<PageFrame width="reading">\n  <TableOrList :rows="rows" />', 'pages/x.vue').map(p => p.line)).toEqual([2])
  })
})

describe('the interface check, read as a tree of tags', () => {
  it('refuses a control inside a row that is itself a link, but not beside it', async () => {
    const { templateProblems } = await import('../../scripts/checks/template')
    const source = [
      '<script setup lang="ts">',
      'const rows = ref<Row[]>([])',
      '</script>',
      '<template>',
      '  <RecordListItem :to="`/x/${row.id}`" :name="row.name">',
      '    <UBadge label="Open" />',
      '    <RowActions :items="menu" />',
      '    <template #leading>',
      '      <UCheckbox v-model="picked" />',
      '    </template>',
      '    <template #trailing>',
      '      <RowActions :items="menu" />',
      '    </template>',
      '  </RecordListItem>',
      '  <RecordListItem name="Plain">',
      '    <UButton label="Fine here" />',
      '  </RecordListItem>',
      '</template>',
    ].join('\n')
    expect(templateProblems('page.vue', source).map(p => p.line)).toEqual([7, 9])
  })

  it('refuses flush on a list that is all of a section, which is flush already, and a skeleton screen readers read', async () => {
    const { templateProblems } = await import('../../scripts/checks/template')
    const source = [
      '<template>',
      '  <PageSection title="Items">',
      '    <template #actions>',
      '      <UButton label="Add" />',
      '    </template>',
      '    <RecordList flush>',
      '      <RecordListItem name="One" />',
      '    </RecordList>',
      '  </PageSection>',
      '  <PageSection title="Flush">',
      '    <SortableList :flush="wide" />',
      '  </PageSection>',
      '  <PageSection title="Two things">',
      '    <p>Intro</p>',
      '    <RecordList flush />',
      '  </PageSection>',
      '  <USkeleton class="h-4" />',
      '  <div aria-hidden="true">',
      '    <USkeleton class="h-4" />',
      '  </div>',
      '</template>',
    ].join('\n')
    expect(templateProblems('page.vue', source).map(p => p.line)).toEqual([6, 17])
    expect(templateProblems('DataBoundary.vue', '<template>\n  <USkeleton aria-hidden="true" />\n</template>')).toEqual([])
  })

  it('refuses a date made by hand from an instant in UTC, and a language named in any formatter', async () => {
    const { interfaceProblems } = await import('../../scripts/checks/interface')
    expect(interfaceProblems('x.vue', 'const day = new Date().toISOString().slice(0, 10)', 'pages/x.vue').map(p => p.line)).toEqual([1])
    expect(interfaceProblems('x.vue', 'const next = new Date(Date.parse(`${day}T00:00:00Z`) + DAY).toISOString().slice(0, 10)', 'pages/x.vue')).toEqual([])
    expect(interfaceProblems('price.ts', "const text = n.toLocaleString('en-GB')", 'utils/price.ts').map(p => p.line)).toEqual([1])
    expect(interfaceProblems('price.ts', "new Intl.NumberFormat('en-GB')", 'utils/price.ts').map(p => p.line)).toEqual([1])
    expect(interfaceProblems('useMoneyText.ts', "new Intl.NumberFormat('en-GB')", 'composables/useMoneyText.ts')).toEqual([])
  })
})

describe('keys written out in t()', () => {
  it('finds a key no catalogue holds, and takes a count\'s .one and .other as the key', async () => {
    const { literalKeys } = await import('../../scripts/checks/source')
    const known = new Set(['core.save', 'core.counts.seats.one'])
    const has = (key: string) => known.has(key) || known.has(`${key}.one`)
    const source = "t('core.save')\nt('core.gone')\nt('core.counts.seats', { count })\nte('core.maybe')\nconst at = t(`core.${x}`)"
    expect(literalKeys(source, has)).toEqual([{ line: 2, key: 'core.gone' }])
  })
})

describe('changes() in SQL', () => {
  it('is found in SQL text and sql templates, and not in a comment', async () => {
    const { changesInSql } = await import('../../scripts/checks/source')
    expect(changesInSql([
      "unit.add({ sql: 'INSERT INTO scans (id, ok) VALUES (?, CASE WHEN changes() > 0 THEN 1 ELSE 0 END)', params })",
      'const ok = sql`SELECT changes ( ) AS n`',
      '// never read changes() here',
      'if (result.meta.changes > 0) done()',
    ].join('\n'))).toEqual([1, 2])
  })
})

describe('duration wording', () => {
  it('flags a label or help that names the unit, but not the ordinal second', async () => {
    const { namedDurationUnit } = await import('../../scripts/checks/source')
    expect(namedDurationUnit('Days to keep the log')).toBe('Days')
    expect(namedDurationUnit('How long, in minutes, a hold lasts.')).toBe('minutes')
    expect(namedDurationUnit('Wait 30 second before trying')).toBe('30 second')
    expect(namedDurationUnit('How long a failed job waits before its second attempt.')).toBeUndefined()
    expect(namedDurationUnit('Keep the delivery log for')).toBeUndefined()
  })
})

describe('freshness overrides', () => {
  it('finds can() or requireAbility() given fresh, on its line', async () => {
    const { freshOverrides } = await import('../../scripts/checks/source')
    expect(freshOverrides('const a = 1\nawait can(actor, \'x.y.z\', undefined, { fresh: false })')).toEqual([2])
    expect(freshOverrides('await requireAbility(actor, entry.change as never, record(), { fresh: true })')).toEqual([1])
    expect(freshOverrides('await can(actor, \'x.y.z\')\nconst fresh = { fresh: true }')).toEqual([])
  })
})

describe('practice coverage (PM-20)', () => {
  it('names a live page that no scenario route covers, and passes the live home', async () => {
    const { uncoveredLivePages } = await import('../../scripts/checks/practice')
    const pages = ['/live', '/live/door', '/live/door/[performance]', '/live/door/[performance]/print', '/live/till', '/live/bar']
    expect(uncoveredLivePages(pages, ['/live/door', '/live/till'])).toEqual(['/live/bar'])
    expect(uncoveredLivePages(['/live/tilling'], ['/live/till'])).toEqual(['/live/tilling'])
    expect(uncoveredLivePages(['/console/bar'], [])).toEqual([])
  })
})

describe('writes outside the unit of work (U10)', () => {
  it('finds a write sent straight to the database unless its line says why', async () => {
    const { outsideUnitWrites } = await import('../../scripts/checks/audit')
    expect(outsideUnitWrites([
      "await env.DB.prepare('UPDATE core_sessions SET last_seen_at = ? WHERE id = ?').bind(at, id).run()",
      "await env.DB.prepare('SELECT * FROM core_jobs WHERE id = ?').bind(id).first()",
      "await env.DB.prepare('UPDATE core_jobs SET state = ?').bind(s).run() // outside-unit: the job runner's own bookkeeping",
      'await db.prepare(`${made.sql} ON CONFLICT DO NOTHING`).run()',
      "await all('DELETE FROM bar_items WHERE id = ?', id)",
      'const part = await panel.value.prepare(unit, { input })',
      'await env.DB.exec(sql)',
      "// env.DB.prepare('DELETE FROM x') in a comment is fine",
      'const found = REGEX.exec(line)',
    ].join('\n'))).toEqual([1, 4, 5, 7])
  })
})

describe('the deploy button check', () => {
  const described = { CORE_SESSION_KEY: { description: 'Any long random string.' } }
  it('reads the names a dotenv file sets', () => {
    expect(exampleNames('# a comment\n\nCORE_SESSION_KEY=\nexport OTHER=x # note\n')).toEqual(['CORE_SESSION_KEY', 'OTHER'])
  })
  it('passes when every needed secret is listed and described', () => {
    expect(deployButtonProblems(['CORE_SESSION_KEY'], 'CORE_SESSION_KEY=\n', described)).toEqual([])
  })
  it('notices a missing example file', () => {
    expect(deployButtonProblems(['CORE_SESSION_KEY'], null, described)[0]).toContain('.dev.vars.example is missing')
  })
  it('notices a needed secret the button would not ask for', () => {
    expect(deployButtonProblems(['CORE_SESSION_KEY', 'CORE_ENCRYPTION_KEY'], 'CORE_SESSION_KEY=\n', { ...described, CORE_ENCRYPTION_KEY: { description: 'x' } }))
      .toEqual(['.dev.vars.example: add CORE_ENCRYPTION_KEY= so the deploy button asks for it'])
  })
  it('notices a secret with no description', () => {
    expect(deployButtonProblems(['CORE_SESSION_KEY'], 'CORE_SESSION_KEY=\n', {})[0]).toContain('cloudflare.bindings.CORE_SESSION_KEY.description')
  })
  it('notices a listed name no module needs', () => {
    expect(deployButtonProblems(['CORE_SESSION_KEY'], 'CORE_SESSION_KEY=\nSTRAY=\n', described))
      .toEqual(['.dev.vars.example: STRAY is not a secret any module needs; remove it, or declare it in a module\'s secrets'])
  })
})

describe('links taken with url()', () => {
  it('must limit the scheme on the same line', async () => {
    const { anySchemeUrls } = await import('../../scripts/checks/source')
    expect(anySchemeUrls([
      'linkUrl: z.string().trim().url().max(500),',
      "videoUrl: z.string().trim().url().startsWith('https://').max(500),",
      'ref: z.string().url().regex(/^https?:\\/\\//i, \'Paste a web address.\'),',
      '// a comment about z.string().url()',
    ].join('\n'))).toEqual([1])
  })
})

describe('catalogue Markdown (UI-44)', () => {
  it('knows Markdown by bold, a link, a code span or a list of several lines', () => {
    for (const text of ['Use **bold**', 'See [the guide](https://example.org)', 'Type `{{ theatre }}`', 'Either:\n- one\n- two']) expect(writtenInMarkdown(text), text).toBe(true)
    for (const text of ['1. Register this site', '- {title}, {date}', 'Two * stars', 'Plain help']) expect(writtenInMarkdown(text), text).toBe(false)
  })

  it('accepts Markdown drawn by MarkdownText and refuses it drawn as plain text', () => {
    const markdown = (key: string) => key.startsWith('m.')
    const source = [
      '<script setup lang="ts">',
      'const help = t(\'m.script\')',
      '</script>',
      '<template>',
      '  <MarkdownText :text="t(\'m.drawn\')" inline />',
      '  <UFormField :help="t(\'m.prop\')" />',
      '  <p>{{ t(\'m.text\') }}</p>',
      '  <p>{{ t(\'plain.text\') }}</p>',
      '</template>',
    ].join('\n')
    expect(markdownKeyProblems(source, markdown)).toEqual([{ line: 6, key: 'm.prop' }, { line: 7, key: 'm.text' }])
  })
})
