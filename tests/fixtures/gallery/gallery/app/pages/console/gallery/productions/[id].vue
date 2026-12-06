<script setup lang="ts">
definePageMeta({ layout: 'console' })
const route = useRoute()
const id = String(route.params.id)
const tabs = [{ id: 'overview', label: 'Overview' }, { id: 'details', label: 'Details' }, { id: 'forms', label: 'Forms' }, { id: 'fields', label: 'Custom fields' }]
</script>

<template>
  <PageRecord
    title="Hamlet"
    :trail="[{ label: 'Sample list', to: '/console/gallery/list' }]"
    :status="{ label: 'On sale', state: 'on-sale' }"
    :primary="id === 'prod-busy' ? { label: 'Publish', loading: true } : { label: 'Open the form', to: '/console/gallery/form' }"
    :actions="[[{ label: 'Duplicate' }], [{ label: 'Delete production', color: 'error' }]]"
    :summary="[{ label: 'Performances', value: '12' }, { label: 'Seats sold', value: '348' }, { label: 'Opens', value: '3 March' }, { label: 'Unpaid', value: '3', tone: 'warning' }]"
    :loading="id === 'prod-loading'"
    record-type="gallery.production"
    :record-id="id"
    :tabs="tabs"
  >
    <template #notice>
      <UAlert
        v-if="id === 'prod-busy'"
        title="Publishing"
      />
    </template>
    <template #tab-overview>
      <p>Overview of {{ id }}.</p>
    </template>
    <template #tab-details>
      <p>Details of {{ id }}.</p>
    </template>
    <template #tab-forms>
      <FormsSlotForms
        slot-id="gallery.show-feedback"
        :subject="id"
      />
    </template>
    <template #tab-fields>
      <div class="space-y-10">
        <FormsRecordFields
          slot-id="gallery.show-fields"
          :subject="id"
        />
        <section class="space-y-3">
          <h3 class="font-medium">
            Fields on every production
          </h3>
          <FormsSlotForms
            slot-id="gallery.show-fields"
            subject="*"
          />
        </section>
      </div>
    </template>
  </PageRecord>
</template>
