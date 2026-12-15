<!-- What stands in a programme import's way (C-63): rows that cannot come in, with why; dates that
     would clash in a space only one thing can use at once (IM3); and what undo would be refused for. -->
<script setup lang="ts">
import type { ImportView } from '../../shared/programme-import'

const props = defineProps<{ of: ImportView }>()
const { t } = useT()
const dates = useDates()
const SHOWN = 20 // not-policy: rows named on the page; the rest are counted
const refused = computed(() => props.of.state === 'previewed' ? props.of.summary.refused : [])
const clashes = computed(() => props.of.state === 'previewed' ? props.of.summary.clashes : [])
const line = (n: number) => t(props.of.kind === 'pretalx' ? 'core.imports.session' : 'core.imports.line', { line: n })
</script>

<template>
  <PageSection
    v-if="refused.length"
    :title="t('core.imports.refused', { count: refused.length })"
    :description="t('core.imports.refused-help')"
  >
    <ul class="space-y-1 text-sm">
      <li
        v-for="r in refused.slice(0, SHOWN)"
        :key="r.line"
      >
        <span class="font-medium">{{ line(r.line) }}</span>: {{ t(`core.imports.reasons.${r.reason}`) }}
      </li>
      <li
        v-if="refused.length > SHOWN"
        class="text-muted"
      >
        {{ t('core.imports.and-more', { count: refused.length - SHOWN }) }}
      </li>
    </ul>
  </PageSection>
  <PageSection
    v-if="clashes.length"
    :title="t('core.imports.clashes', { count: clashes.length })"
    :description="t('core.imports.clashes-help')"
  >
    <ul class="space-y-1 text-sm">
      <li
        v-for="c in clashes.slice(0, SHOWN)"
        :key="c.line"
      >
        <span class="font-medium">{{ line(c.line) }}</span>: {{ t('core.imports.clash', { title: c.title, with: c.with }) }}
      </li>
    </ul>
  </PageSection>
  <PageSection
    v-if="of.blockers.length"
    :title="t('core.imports.blockers')"
    :description="t('core.imports.blockers-help')"
  >
    <ul class="space-y-1 text-sm">
      <li
        v-for="b in of.blockers.slice(0, 10)"
        :key="b.id"
      >
        <ULink
          :to="`/console/programme/productions/${b.productionId}`"
          class="font-medium"
        >
          {{ b.title }}
        </ULink>
        <span v-if="b.startsAt">, {{ dates.dateTime(b.startsAt) }}</span>
      </li>
    </ul>
  </PageSection>
</template>
