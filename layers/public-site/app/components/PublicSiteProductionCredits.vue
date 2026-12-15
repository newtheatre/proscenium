<!-- A production's cast and team, by section, with any billing lines a module adds under them. -->
<script setup lang="ts">
const props = defineProps<{ production: ShowPage }>()
const { t } = useT()
const creditLines = computed(() => props.production.lines?.some(l => l.placement === 'credits') ?? false)
const credits = computed(() => {
  const sections = new Map<string, { section: string, people: { id: string, creditedName: string, role: string }[] }>()
  for (const c of props.production.credits) {
    if (!sections.has(c.section)) sections.set(c.section, { section: c.section, people: [] })
    sections.get(c.section)!.people.push(c)
  }
  return [...sections.values()]
})
</script>

<template>
  <section
    v-if="credits.length || creditLines"
    aria-labelledby="credits-heading"
    class="space-y-4"
  >
    <h2
      id="credits-heading"
      class="text-lg font-semibold text-highlighted"
    >
      {{ t('public-site.production.credits') }}
    </h2>
    <div
      v-for="s in credits"
      :key="s.section"
    >
      <h3 class="mb-1 text-sm font-semibold text-muted">
        {{ s.section }}
      </h3>
      <dl class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
        <template
          v-for="c in s.people"
          :key="c.id"
        >
          <dt class="text-muted">
            {{ c.role }}
          </dt>
          <dd>{{ c.creditedName }}</dd>
        </template>
      </dl>
    </div>
    <PublicSiteBillingLines
      :lines="production.lines ?? []"
      placement="credits"
    />
  </section>
</template>
