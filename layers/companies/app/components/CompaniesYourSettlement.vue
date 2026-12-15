<!-- The settlement on Your engagement (CO-32, rules S5 and S6): the proposed figures for a contact to
     agree, or to query with a note that goes back to the theatre's finance officer. -->
<script setup lang="ts">
const props = defineProps<{ engagementId: string }>()
const { t } = useT()
const { stateBadge } = useSettlementWords()
const { data, current, refusal, agree, query } = await useSettlement(() => props.engagementId)
const asking = ref(false)
const form = reactive({ note: '' })

async function send() {
  if (current.value && await query(current.value, form.note)) {
    asking.value = false
    form.note = ''
  }
}
</script>

<template>
  <PageSection
    v-if="current"
    :title="t('companies.tabs.settlement')"
    :description="t('companies.settlements.version', { version: current.version })"
  >
    <template #actions>
      <StatusBadge v-bind="stateBadge(current)" />
    </template>
    <div class="space-y-4">
      <RefusalNotice :refusal="refusal" />
      <CompaniesSettlementLines :version="current" />
      <CompaniesSettlementNotes :notes="data?.notes ?? []" />
      <div
        v-if="current.state === 'proposed' && data?.canAnswer"
        class="flex flex-wrap gap-2"
      >
        <UButton
          :label="t('companies.settlements.agree')"
          icon="i-lucide-check"
          loading-auto
          @click="agree(current)"
        />
        <UButton
          :label="t('companies.settlements.ask')"
          color="neutral"
          variant="outline"
          @click="asking = true"
        />
      </div>
      <UForm
        v-if="asking"
        :state="form"
        :validate="() => needs({ note: form.note })"
        class="space-y-3"
        novalidate
        @submit="send"
      >
        <UFormField
          name="note"
          :label="t('companies.settlements.question')"
          :help="t('companies.settlements.question-help')"
          required
        >
          <UTextarea
            v-model="form.note"
            maxlength="2000"
            :rows="3"
          />
        </UFormField>
        <UButton
          type="submit"
          :label="t('companies.settlements.send-question')"
          loading-auto
        />
      </UForm>
    </div>
  </PageSection>
</template>
