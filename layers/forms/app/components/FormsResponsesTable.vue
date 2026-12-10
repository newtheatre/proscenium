<!-- The responses screen's body (FB-401, FB-402): a row per response and a column per question the
     form has ever had, ticked rows' shared moves, and one response opened beside the table, where a
     restricted answer stays shut until somebody who may open it asks to. Drawn on the page and in the
     layer over the page where the form is used, from the screen it is part of. -->
<script setup lang="ts">
const { t } = useT()
const { formId, local, data, status, error, refresh, filtered, page, openId, open, openTo, close, columns, rows, chosen, chosenRows, choosing, allChosen, chooseAll, chooseNone, sharedMoves, movingMany, target, movedMany } = useFormsResponsesOf()
// The builder is offered from an empty draft only on the page: over another page the form is published already.
const toBuilder = computed(() => !local && !filtered.value && data.value?.form.status === 'draft' && data.value.form.canEdit)
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <EmptyState
      v-if="!data?.rows.length"
      icon="i-lucide-inbox"
      :title="filtered ? t('forms.screens.responses.none-match') : t('forms.screens.responses.none')"
      :description="filtered ? undefined : t(data?.form.status === 'draft' ? 'forms.screens.responses.none-draft' : 'forms.screens.responses.none-help')"
      :action="toBuilder ? { label: t('forms.screens.responses.to-builder'), icon: 'i-lucide-pencil-ruler', to: `/console/forms/${formId()}` } : undefined"
    />
    <div
      v-else
      class="space-y-4"
    >
      <div
        v-if="chosenRows.length"
        class="flex flex-wrap items-center gap-2"
        role="group"
        :aria-label="t('forms.screens.responses.chosen', { count: chosenRows.length })"
      >
        <span class="text-sm font-medium">{{ t('forms.screens.responses.chosen', { count: chosenRows.length }) }}</span>
        <UButton
          v-for="m in sharedMoves ?? []"
          :key="m.key"
          :label="m.label"
          size="sm"
          :color="m.toKind === 'declined' ? 'error' : 'neutral'"
          variant="subtle"
          @click="movingMany = m"
        />
        <span
          v-if="!sharedMoves?.length"
          class="text-sm text-muted"
        >{{ t(sharedMoves ? 'forms.screens.responses.no-moves' : 'forms.screens.responses.mixed-stages') }}</span>
        <UButton
          :label="t('forms.screens.responses.choose-none')"
          size="sm"
          color="neutral"
          variant="ghost"
          @click="chooseNone"
        />
      </div>
      <TableOrList
        :rows="rows"
        :columns="columns"
        :label="t('forms.screens.responses.title')"
      >
        <template #item="{ row }">
          <RecordListItem
            :to="openTo(row.id)"
            :name="row.who || row.reference"
            :on-select="() => open(row.id)"
          >
            <template #description>
              <span class="block">{{ row.who ? `${row.reference} · ${row.sent}` : row.sent }}</span>
              <StatusBadge
                v-if="row.stage"
                class="mt-1"
                :tone="formsStageTone(row.stage.kind)"
                :label="row.stage.name"
              />
            </template>
          </RecordListItem>
        </template>
        <template #select-header>
          <UCheckbox
            :model-value="allChosen"
            :aria-label="t('forms.screens.responses.choose-all')"
            @update:model-value="chooseAll($event === true)"
          />
        </template>
        <template #select-cell="{ row }">
          <UCheckbox
            :model-value="!!chosen[row.original.id]"
            :aria-label="t('forms.screens.responses.choose', { reference: row.original.reference })"
            @update:model-value="choosing(row.original.id, $event === true)"
          />
        </template>
        <template #reference-cell="{ row }">
          <UButton
            :label="row.original.reference"
            variant="link"
            class="p-0 font-mono"
            :aria-label="t('forms.screens.responses.open', { reference: row.original.reference })"
            @click="open(row.original.id)"
          />
        </template>
        <template #stage-cell="{ row }">
          <StatusBadge
            v-if="row.original.stage"
            :tone="formsStageTone(row.original.stage.kind)"
            :label="row.original.stage.name"
          />
        </template>
      </TableOrList>
      <UPagination
        v-if="data.total > data.pageSize"
        v-model:page="page"
        :total="data.total"
        :items-per-page="data.pageSize"
      />
    </div>
  </DataBoundary>
  <FormsResponsePanel
    :form-id="formId()"
    :open-id="openId"
    :from="data?.rows.find(r => r.id === openId)?.who ?? undefined"
    @close="close"
    @moved="refresh()"
  />
  <FormsMoveDialog
    v-model:move="movingMany"
    :form-id="formId()"
    :target="target"
    @done="movedMany"
  />
</template>
