<script setup lang="ts">
definePageMeta({ layout: 'console' })

const { confirm } = useConfirm()
const undo = useUndo()
const answer = ref('')
const ok = useAPI('/api/gallery/items', { query: { size: 1 }, key: 'gallery:ok' })
const broken = useAPI('/api/gallery/unavailable', { key: 'gallery:broken', retry: false })
const missing = useAPI('/api/gallery/nothing-here', { key: 'gallery:missing', retry: false })

async function cancel() {
  answer.value = await confirm({ verb: 'Cancel', thing: 'the 19:30 performance of Hamlet', consequence: '84 ticket holders will be emailed.', button: 'Cancel performance' }) ? 'cancelled' : 'kept'
}
</script>

<template>
  <PageFrame title="Sample feedback">
    <div class="space-y-6">
      <div class="flex flex-wrap items-center gap-3">
        <UButton
          label="Cancel a performance"
          color="error"
          @click="cancel"
        />
        <UButton
          label="Archive with undo"
          color="neutral"
          variant="outline"
          @click="undo.offer('Archived Hamlet', () => { answer = 'restored' })"
        />
        <p
          role="status"
          data-testid="answer"
        >
          {{ answer }}
        </p>
      </div>
      <EmptyState
        title="Preparing your export"
        description="It will be ready in a minute."
        icon="i-lucide-file-down"
        working
      />
      <PageSection title="Sample team">
        <RecordListGroup title="Front of house">
          <RecordListItem
            name="Rosa Diaz"
            description="Duty manager"
          >
            <template #trailing>
              <RowActions
                :items="[{ label: 'Edit' }, { label: 'Remove', reason: 'Rosa is on tonight\'s rota.' }]"
                label="Actions for Rosa Diaz"
              />
            </template>
          </RecordListItem>
        </RecordListGroup>
        <RecordListGroup title="Stage">
          <RecordListItem
            name="Sam Okafor"
            description="Stage manager"
          />
        </RecordListGroup>
      </PageSection>
      <PageSection title="Sample choices">
        <FactStrip :facts="[{ label: 'Seats left', value: 12 }, { label: 'Unpaid', value: 3, tone: 'warning' }]" />
        <p data-testid="above-list">
          Choose who holds the pass.
        </p>
        <RecordList
          flush
          label="Pass holders"
        >
          <RecordListItem
            name="Rosa Diaz"
            description="Member since 2024"
            @select="answer = 'picked Rosa'"
          />
        </RecordList>
      </PageSection>
      <DataBoundary
        :data="broken.data.value"
        :status="broken.status.value"
        :error="broken.error.value"
        @retry="broken.refresh()"
      >
        <p>never shown</p>
      </DataBoundary>
      <DataBoundary
        :data="missing.data.value"
        :status="missing.status.value"
        :error="missing.error.value"
        @retry="missing.refresh()"
      >
        <p>never shown either</p>
      </DataBoundary>
      <DataBoundary
        :data="ok.data.value"
        :status="ok.status.value"
        :error="ok.error.value"
        @retry="ok.refresh()"
      >
        <template #default="{ data }">
          <p>Loaded {{ data.total }} rows.</p>
        </template>
      </DataBoundary>
      <PageSection title="Sample lone list">
        <RecordList label="Lone list">
          <RecordListItem
            name="Main house"
            description="200 seats"
          />
        </RecordList>
      </PageSection>
    </div>
  </PageFrame>
</template>
