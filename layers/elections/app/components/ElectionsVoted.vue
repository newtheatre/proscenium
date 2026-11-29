<!-- Voted (screen 7): said once, straight after the paper is cast. The receipt code is shown only
     here and is never sent or kept in the clear (B6), so it can be copied now. -->
<script setup lang="ts">
const props = defineProps<{ receipt: string | null, electionId: string }>()

const { t } = useT()
const toast = useToast()
async function copy() {
  try {
    await navigator.clipboard.writeText(props.receipt ?? '')
    toast.add({ title: t('elections.voted.copied'), color: 'success' })
  }
  catch {
    toast.add({ title: t('elections.voted.copy-failed'), color: 'error' })
  }
}
</script>

<template>
  <PageSection
    :title="t('elections.voted.title')"
    :description="t('elections.voted.secret')"
  >
    <div class="space-y-4">
      <p class="text-sm">
        {{ t('elections.voted.final') }}
      </p>
      <div
        v-if="receipt"
        class="space-y-2"
      >
        <p class="text-sm font-medium">
          {{ t('elections.voted.receipt') }}
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <code class="rounded-md bg-elevated px-3 py-2 font-mono text-lg tracking-wider">{{ receipt }}</code>
          <UButton
            icon="i-lucide-copy"
            color="neutral"
            variant="outline"
            :label="t('elections.voted.copy')"
            @click="copy"
          />
        </div>
        <p class="text-sm text-muted">
          {{ t('elections.voted.receipt-help') }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <UButton
          :to="`/elections/${encodeURIComponent(electionId)}`"
          color="neutral"
          variant="outline"
          :label="t('elections.voted.back')"
        />
        <UButton
          v-if="receipt"
          to="/elections/receipt"
          color="neutral"
          variant="ghost"
          :label="t('elections.voted.check')"
        />
      </div>
    </div>
  </PageSection>
</template>
