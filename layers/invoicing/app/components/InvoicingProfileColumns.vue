<!-- A custom export profile's columns, in order, each a field and its header, and the labels its
     "kind" column gives each kind of posting when the profile has one. -->
<script setup lang="ts">
import { COLUMN_KEYS, type ColumnKey, type ExportColumn } from '../../shared/exports'

const columns = defineModel<ExportColumn[]>('columns', { required: true })
const kindLabels = defineModel<{ key: string, label: string }[]>('kindLabels', { required: true })

const { t } = useT()
const columnItems = COLUMN_KEYS.map(value => ({ value, label: t(`invoicing.screens.profile.columns.${value}`) }))
const headerOf = (key: ColumnKey) => t(`invoicing.screens.profile.columns.${key}`)
function addColumn() {
  columns.value.push({ key: 'date', header: headerOf('date') })
}
function moveColumn(i: number, by: number) {
  const [c] = columns.value.splice(i, 1)
  columns.value.splice(i + by, 0, c!)
}
/** A header still at its field's own name follows the field when it changes. */
function setColumnKey(c: ExportColumn, key: ColumnKey) {
  if (c.header === headerOf(c.key)) c.header = headerOf(key)
  c.key = key
}
</script>

<template>
  <PageSection
    :title="t('invoicing.screens.profile.columns-title')"
    :description="t('invoicing.screens.profile.columns-help')"
  >
    <ol class="space-y-2">
      <li
        v-for="(c, i) in columns"
        :key="i"
        class="flex flex-wrap items-center gap-2"
      >
        <span class="w-6 text-sm text-muted tabular-nums">{{ i + 1 }}</span>
        <USelect
          :model-value="c.key"
          :items="columnItems"
          :aria-label="t('invoicing.screens.profile.column-field', { n: i + 1 })"
          class="sm:w-56"
          @update:model-value="setColumnKey(c, $event as ColumnKey)"
        />
        <UInput
          v-model="c.header"
          maxlength="40"
          :aria-label="t('invoicing.screens.profile.column-header', { n: i + 1 })"
          class="sm:w-56"
        />
        <IconButton
          icon="i-lucide-arrow-up"
          :label="t('invoicing.screens.profile.column-up', { n: i + 1 })"
          size="sm"
          :disabled="i === 0"
          @click="moveColumn(i, -1)"
        />
        <IconButton
          icon="i-lucide-arrow-down"
          :label="t('invoicing.screens.profile.column-down', { n: i + 1 })"
          size="sm"
          :disabled="i === columns.length - 1"
          @click="moveColumn(i, 1)"
        />
        <IconButton
          icon="i-lucide-x"
          :label="t('invoicing.screens.profile.column-remove', { n: i + 1 })"
          size="sm"
          @click="columns.splice(i, 1)"
        />
      </li>
    </ol>
    <UButton
      :label="t('invoicing.screens.profile.column-add')"
      icon="i-lucide-plus"
      color="neutral"
      variant="outline"
      size="sm"
      class="mt-2"
      @click="addColumn"
    />
  </PageSection>

  <PageSection
    v-if="columns.some(c => c.key === 'kind-label')"
    :title="t('invoicing.screens.profile.kind-labels-title')"
    :description="t('invoicing.screens.profile.kind-labels-help')"
  >
    <ul class="space-y-2">
      <li
        v-for="(k, i) in kindLabels"
        :key="i"
        class="flex flex-wrap items-center gap-2"
      >
        <UInput
          v-model="k.key"
          maxlength="80"
          class="font-mono sm:w-64"
          :aria-label="t('invoicing.screens.profile.kind-label-key', { n: i + 1 })"
        />
        <UInput
          v-model="k.label"
          maxlength="80"
          class="sm:w-64"
          :aria-label="t('invoicing.screens.profile.kind-label-text', { n: i + 1 })"
        />
        <IconButton
          icon="i-lucide-x"
          :label="t('invoicing.screens.profile.kind-label-remove', { n: i + 1 })"
          size="sm"
          @click="kindLabels.splice(i, 1)"
        />
      </li>
    </ul>
    <UButton
      :label="t('invoicing.screens.profile.kind-label-add')"
      icon="i-lucide-plus"
      color="neutral"
      variant="outline"
      size="sm"
      class="mt-2"
      @click="kindLabels.push({ key: '', label: '' })"
    />
  </PageSection>
</template>
