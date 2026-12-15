<!-- The board's side panel of warnings (screen 3): every warning over the days read, grouped by kind,
     each with Show, which goes to its day, and whatever the board offers for it (acknowledging). -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { WarningGroup, WarningRow } from '../composables/useBoardWarnings'
import { HARD } from '../../shared/warnings'

const props = defineProps<{ groups: WarningGroup[], actions: (row: WarningRow) => DropdownMenuItem[] }>()
const emit = defineEmits<{ show: [day: string] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const { dayBrief, time } = useDates()
const said = useWarningWords()

const acknowledged = (note: string | null) => note ? t('programme-planning.warnings.panel.acknowledged-note', { note }) : t('programme-planning.warnings.panel.acknowledged')
const words = (r: WarningRow) => [
  `${dayBrief(r.item.day)}, ${time(r.item.from)}–${time(r.item.to)}`, r.space,
  ...(r.item.pencil ? [t(r.item.pencil.option > 1 ? 'programme-planning.pencil.option' : 'programme-planning.pencil.word', { option: r.item.pencil.option })] : []),
  r.warning.kind === 'two-places' ? said(r.warning) : null,
  r.warning.acknowledged ? acknowledged(r.warning.acknowledged.note) : null,
].filter(Boolean).join(' · ')
const items = (r: WarningRow): DropdownMenuItem[] => [
  { label: t('programme-planning.warnings.panel.show'), icon: 'i-lucide-calendar-search', onSelect: () => emit('show', r.item.day) },
  ...props.actions(r),
]
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t('programme-planning.warnings.panel.title')"
    :description="t('programme-planning.warnings.panel.description')"
  >
    <template #body>
      <p
        v-if="!groups.length"
        class="text-sm text-muted"
      >
        {{ t('programme-planning.warnings.panel.none') }}
      </p>
      <div
        v-else
        class="space-y-6"
      >
        <FieldGroup
          v-for="(g, i) in groups"
          :key="g.kind"
          :title="t(`programme-planning.warnings.${g.kind}`)"
          :first="i === 0"
        >
          <template
            v-if="HARD[g.kind]"
            #actions
          >
            <UBadge
              :label="t('programme-planning.warnings.will-not-publish')"
              color="error"
              variant="subtle"
              size="sm"
            />
          </template>
          <RecordList :label="t(`programme-planning.warnings.${g.kind}`)">
            <RecordListItem
              v-for="r in g.rows"
              :key="r.warning.key"
              :icon="r.item.pencil ? 'i-lucide-pencil' : 'i-lucide-calendar'"
              :name="r.title"
              :description="words(r)"
            >
              <RowActions
                :items="items(r)"
                :label="t('programme-planning.placement.actions', { title: r.title })"
              />
            </RecordListItem>
          </RecordList>
        </FieldGroup>
      </div>
    </template>
  </USlideover>
</template>
