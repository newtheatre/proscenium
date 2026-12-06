<!-- The responses to one form (FB-401, FB-402): a row per response and a column per question the
     form has ever had. The filters and the page live in the address, so a view can be sent to
     somebody else. A response opens beside the table; a restricted answer stays shut until somebody
     who may open it asks to, and each time is recorded. -->
<script setup lang="ts">
import type { CalculationType } from '../../../../../shared/engine'
import type { Figure } from '../../../../../shared/figures'
import type { FormsMove, FormsStage } from '../../../../composables/useFormsResponse'

interface Column { questionId: string, key: string, label: string, type: string, dataClass: string, retired: boolean }
interface FigureColumn { id: string, key: string, label: string, type: CalculationType, restricted: boolean }
interface Row { figures: Record<string, Figure>, id: string, reference: string, version: number, who: string | null, submittedAt: number, stage: { key: string | null, name: string, kind: string } | null, cells: Record<string, { text: string, restricted: boolean }> }
interface Table {
  form: { id: string, title: string, slug: string, anonymous: boolean, status: string, published?: boolean, canEdit?: boolean }
  columns: Column[]
  calculations?: FigureColumn[]
  rows: Row[]
  stages: (FormsStage & { moves: FormsMove[] })[]
  total: number
  page: number
  pageSize: number
  canExport: boolean
  canReadSpecial: boolean
}

definePageMeta({ layout: 'console' })
const { t } = useT()
const { dateTime } = useDates()
const { figure } = useFormsFigures()
const route = useRoute()
const formId = computed(() => String(route.params.id))
const { view, query, show, clear, page, from, to, stage, question, filtered, filterCount, openId, open, openTo, close } = useFormsResponsesView()
const { data, status, error, refresh } = await useAPI<Table>(() => `/api/forms/forms/${formId.value}/responses`, { query, key: () => `forms:responses:${formId.value}:${JSON.stringify(query.value)}` })
const filtering = ref(false)
const phone = useScreenQuery('(max-width: 639px)')
// The bar stays once there has been something to filter, so it does not come and go as a view loads.
const hasAny = ref(false)
watchEffect(() => { if (data.value?.total || filtered.value) hasAny.value = true })
const stageItems = computed(() => (data.value?.stages ?? []).map(s => ({ value: s.key, label: s.name })))

// Questions a response can be picked out by: an answer that is one value, and never a sealed one.
const pickable = computed(() => (data.value?.columns ?? []).filter(c => c.dataClass !== 'special' && !['text.long', 'address', 'file'].includes(c.type)))
const questionItems = computed(() => pickable.value.map(c => ({ value: c.questionId, label: c.label || c.key })))
const typed = ref(view.value.value ?? '')
watch(() => view.value.value, (v) => { typed.value = v ?? '' })

const { hidden, columnItems } = useFormsResponsesColumns(() => formId.value, () => data.value?.columns)
const { chosen, chosenRows, choosing, allChosen, chooseAll, chooseNone, sharedMoves, canMoveMany } = useFormsResponsesChoice(() => data.value?.rows, () => data.value?.stages)
const columns = computed(() => [
  ...(canMoveMany.value ? [{ id: 'select' }] : []),
  { accessorKey: 'reference', header: t('forms.screens.responses.reference') },
  { accessorKey: 'sent', header: t('forms.screens.responses.sent') },
  ...(data.value?.stages.length ? [{ accessorKey: 'stage', header: t('forms.screens.responses.stage') }] : []),
  ...(data.value?.form.anonymous ? [] : [{ accessorKey: 'who', header: t('forms.screens.responses.from') }]),
  ...(data.value?.columns ?? []).filter(c => !hidden.value.includes(c.questionId)).map(c => ({ accessorKey: `q:${c.questionId}`, header: c.retired ? t('forms.screens.responses.removed', { name: c.label || c.key }) : c.label || c.key })),
  ...(data.value?.calculations ?? []).map(c => ({ accessorKey: `c:${c.id}`, header: c.label })),
].map(c => ({ ...c, meta: { class: { td: 'max-w-64 truncate', th: 'max-w-64 truncate' } } })))
const rows = computed(() => (data.value?.rows ?? []).map(r => ({
  id: r.id,
  reference: r.reference,
  sent: dateTime(r.submittedAt),
  who: r.who ?? '',
  stage: r.stage,
  ...Object.fromEntries((data.value?.columns ?? []).map(c => [`q:${c.questionId}`, r.cells[c.questionId]?.restricted ? t('forms.screens.answers.restricted') : r.cells[c.questionId]?.text ?? ''])),
  ...Object.fromEntries((data.value?.calculations ?? []).map(c => [`c:${c.id}`, c.restricted ? t('forms.screens.answers.restricted') : figure(c, r.figures?.[c.id])])),
})))
const exportUrl = computed(() => {
  const params = new URLSearchParams(Object.entries(query.value).filter(([k]) => k !== 'page').map(([k, v]) => [k, String(v)]))
  return `/api/forms/forms/${formId.value}/responses/export${params.size ? `?${params}` : ''}`
})

// ---- one move on several responses ----
const movingMany = ref<FormsMove | null>(null)
const target = computed(() => ({ many: chosenRows.value.map(r => r.id) }))
async function movedMany(done: { cleared: boolean }) {
  if (done.cleared) chooseNone()
  await refresh()
}
</script>

<template>
  <PageFrame
    :title="data?.form.title ?? t('forms.screens.responses.title')"
    :description="data && (data.total || filtered) ? t('forms.screens.responses.count', { count: data.total }) : undefined"
    width="full"
    :trail="[{ label: t('forms.navigation.forms.label'), to: '/console/forms' }]"
  >
    <template
      v-if="data?.canExport"
      #primary
    >
      <UButton
        :label="t('forms.screens.responses.export')"
        icon="i-lucide-download"
        color="neutral"
        variant="outline"
        :to="exportUrl"
        external
        target="_blank"
      />
    </template>
    <template #toolbar>
      <div class="flex min-w-0 flex-1 flex-col gap-1 py-1">
        <FormsTabs
          :form-id="formId"
          current="responses"
          :build="!!data?.form.canEdit"
          :history="!!data?.form.canEdit && !!data?.form.published"
        />
        <div
          v-if="hasAny"
          class="flex min-w-0 flex-wrap items-center gap-2"
        >
          <FilterPanel
            v-model:open="filtering"
            :count="filterCount"
            @clear="clear"
          >
            <div class="grid grid-cols-2 gap-3">
              <UFormField :label="t('forms.screens.responses.from-date')">
                <FieldDate v-model="from" />
              </UFormField>
              <UFormField :label="t('forms.screens.responses.to-date')">
                <FieldDate v-model="to" />
              </UFormField>
            </div>
            <UFormField
              v-if="stageItems.length"
              :label="t('forms.screens.responses.stage')"
            >
              <USelect
                v-model="stage"
                :items="stageItems"
                :placeholder="t('forms.screens.responses.any-stage')"
              />
            </UFormField>
            <UFormField :label="t('forms.screens.responses.where')">
              <USelect
                v-model="question"
                :items="questionItems"
                :placeholder="t('forms.screens.responses.any-answer')"
              />
            </UFormField>
            <UFormField
              v-if="view.question"
              :label="t('forms.screens.responses.is')"
              :help="t('forms.screens.responses.is-help')"
            >
              <UInput
                v-model="typed"
                @change="show({ value: typed.trim() || undefined })"
              />
            </UFormField>
          </FilterPanel>
          <UDropdownMenu
            v-if="columnItems.length > 1 && !phone"
            :items="columnItems"
            :ui="{ content: 'max-h-96 overflow-y-auto' }"
          >
            <UButton
              :label="hidden.length ? t('forms.screens.responses.columns-n', { shown: columnItems.length - hidden.length, of: columnItems.length }) : t('forms.screens.responses.columns')"
              icon="i-lucide-columns-3"
              color="neutral"
              variant="outline"
            />
          </UDropdownMenu>
          <UButton
            v-if="filtered"
            :label="t('forms.screens.responses.clear')"
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            @click="clear"
          />
        </div>
      </div>
    </template>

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
        :action="!filtered && data?.form.status === 'draft' && data.form.canEdit ? { label: t('forms.screens.responses.to-builder'), icon: 'i-lucide-pencil-ruler', to: `/console/forms/${formId}` } : undefined"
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
      :form-id="formId"
      :open-id="openId"
      :from="data?.rows.find(r => r.id === openId)?.who ?? undefined"
      :can-read-special="!!data?.canReadSpecial"
      @close="close"
      @moved="refresh()"
    />
    <FormsMoveDialog
      v-model:move="movingMany"
      :form-id="formId"
      :target="target"
      @done="movedMany"
    />
  </PageFrame>
</template>
