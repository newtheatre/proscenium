<!-- One change in the audit log: who made it, when, under what and why it was allowed; each record
     it touched with the entry's detail; the tables it wrote; the changes that led to it and the
     background work it caused. Nothing here can be edited: the log is append-only. -->
<script setup lang="ts">
import type { Activity } from '../../../../shared/activity'

interface Answer { change: Activity & { requestId: string | null }, causes: Activity[], caused: Activity[] }

const { t } = useT()
const { dateTime } = useDates()
const words = useAuditWords()
const route = useRoute()
const id = computed(() => String(route.params.id))

const { data, status, error, refresh } = await useAPI<Answer>(() => `/api/audit/activity/${encodeURIComponent(id.value)}`, { key: `audit:change:${id.value}` })

const summary = computed(() => {
  const c = data.value?.change
  if (!c) return []
  return [
    { label: t('audit.change.who'), value: words.who(c), ...(c.who ? { to: `/console/people/${encodeURIComponent(c.who.id)}` } : {}) },
    { label: t('audit.change.when'), value: dateTime(c.at) },
    { label: t('audit.change.module'), value: words.moduleName(c.moduleId) },
    { label: t('audit.change.done-by'), value: words.sourceKind(c.sourceKind) },
    ...(c.ability ? [{ label: t('audit.change.ability'), value: words.ability(c.ability) }] : []),
    { label: t('audit.change.allowed-by'), value: words.allowedBy(c.allowedBy) },
  ]
})
const trail = computed(() => [{ label: t('audit.navigation.log.label'), to: '/admin/audit' }])
const detailOf = (detail: Record<string, unknown>) => Object.entries(detail).map(([key, value]) => ({ key, value: typeof value === 'object' ? JSON.stringify(value) : String(value) }))
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageRecord
        :title="words.headline(d.change)"
        :status="d.change.allowedBy === 'refused' ? { label: t('audit.change.refused'), tone: 'danger' } : undefined"
        :summary="summary"
        record-type="core.change"
        :record-id="d.change.id"
        :tabs="[{ id: 'overview', label: t('audit.change.overview') }]"
        :trail="trail"
      >
        <template #tab-overview>
          <div class="space-y-6">
            <PageSection
              :title="t('audit.change.records')"
              :description="t('audit.change.records-help')"
            >
              <RecordList
                v-if="d.change.entries.length"
                flush
                :label="t('audit.change.records')"
              >
                <RecordListItem
                  v-for="(e, n) in d.change.entries"
                  :key="n"
                  :to="e.to"
                  :name="words.entry(e)"
                  align="start"
                >
                  <template
                    v-if="e.detail && Object.keys(e.detail).length"
                    #below
                  >
                    <dl class="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
                      <template
                        v-for="item in detailOf(e.detail)"
                        :key="item.key"
                      >
                        <dt class="text-muted">
                          {{ item.key }}
                        </dt>
                        <dd class="font-mono break-all">
                          {{ item.value }}
                        </dd>
                      </template>
                    </dl>
                  </template>
                </RecordListItem>
              </RecordList>
              <p
                v-else
                class="text-sm text-muted"
              >
                {{ t('audit.change.no-records') }}
              </p>
            </PageSection>

            <PageSection
              :title="t('audit.change.tables')"
              :description="t('audit.change.tables-help')"
            >
              <ul
                v-if="d.change.writes.length"
                class="space-y-1 text-sm"
              >
                <li
                  v-for="w in d.change.writes"
                  :key="w.table"
                >
                  <code class="font-mono">{{ w.table }}</code>
                  <span class="text-muted">: {{ words.verbs(w.verbs) }}</span>
                </li>
              </ul>
              <p
                v-else
                class="text-sm text-muted"
              >
                {{ t('audit.change.no-writes') }}
              </p>
              <p
                v-if="d.change.source"
                class="mt-3 text-sm text-muted"
              >
                {{ t('audit.change.source', { source: d.change.source }) }}
              </p>
            </PageSection>

            <PageSection
              v-if="d.causes.length"
              :title="t('audit.change.causes')"
              :description="t('audit.change.causes-help')"
            >
              <AuditChangeList
                :changes="d.causes"
                :label="t('audit.change.causes')"
              />
            </PageSection>

            <PageSection
              v-if="d.caused.length"
              :title="t('audit.change.caused')"
              :description="t('audit.change.caused-help')"
            >
              <AuditChangeList
                :changes="d.caused"
                :label="t('audit.change.caused')"
              />
            </PageSection>
          </div>
        </template>
      </PageRecord>
    </template>
  </DataBoundary>
</template>
