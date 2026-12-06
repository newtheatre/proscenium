<!-- What the pack carries beyond the notes (GV-13): while the pack is written, the post's documents as
     they stand; then each section, live while open and "As at" the day it was marked ready (the
     documents among them once ready, so they are listed once). -->
<script setup lang="ts">
import type { PackDetail } from '../../server/handover/detail'

defineProps<{ documents: PackDetail['documents'], sections: PackDetail['sections'], live: boolean }>()
const { t } = useT()
const { day } = useDates()
</script>

<template>
  <div class="space-y-8">
    <PageSection
      v-if="live"
      :title="t('governance.handover-record.documents')"
    >
      <RecordList
        v-if="documents.length"
        :label="t('governance.handover-record.documents')"
        flush
      >
        <RecordListItem
          v-for="doc in documents"
          :key="doc.id"
          :to="`/console/governance/documents/${encodeURIComponent(doc.id)}`"
          icon="i-lucide-file-text"
          :name="doc.title"
          :description="t(`governance.document-states.${doc.state}`)"
        />
      </RecordList>
      <p
        v-else
        class="text-muted"
      >
        {{ t('governance.handover-record.no-documents') }}
      </p>
    </PageSection>
    <PageSection
      v-for="s in sections"
      :key="s.section"
      :title="t(s.label)"
      :description="s.takenAt ? t('governance.handover-record.as-at', { date: day(s.takenAt) }) : undefined"
    >
      <UAlert
        v-if="!s.blocks"
        color="neutral"
        variant="subtle"
        icon="i-lucide-circle-slash"
        :title="t('governance.handover-record.not-available')"
      />
      <div
        v-else
        class="space-y-4"
      >
        <template
          v-for="(block, i) in s.blocks"
          :key="i"
        >
          <p v-if="block.kind === 'text'">
            {{ block.text }}
          </p>
          <FactStrip
            v-else-if="block.kind === 'figures'"
            :facts="block.rows.map(r => ({ label: r.label, value: r.unit ? `${r.value} ${r.unit}` : r.value }))"
            framed
          />
          <ul
            v-else
            class="space-y-1"
          >
            <li
              v-for="row in block.rows"
              :key="row.href"
            >
              <ULink :to="row.href">
                {{ row.label }}
              </ULink>
            </li>
          </ul>
        </template>
      </div>
    </PageSection>
  </div>
</template>
