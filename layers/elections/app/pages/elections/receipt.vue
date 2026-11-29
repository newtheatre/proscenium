<!-- Check a receipt (screen 8, EL-21): anyone types a receipt code and is told which contests of
     which election hold a ballot with it. Never how anyone voted (B6). -->
<script setup lang="ts">
import { z } from 'zod'

const { t } = useT()
const { $api } = useNuxtApp()
const { refusalOf } = useElectionWords()
const RECEIPT = 40 // not-policy: the receipt route's bound on a code with its dashes and spaces
const schema = z.object({ code: z.string().trim().min(1).max(RECEIPT) })
const state = reactive({ code: '' })
const found = ref<{ election: string, contests: string[] } | null | undefined>(undefined)
const refusal = ref<ReturnType<typeof refusalOf> | null>(null)

async function check() {
  refusal.value = null
  try {
    found.value = (await $api<{ found: { election: string, contests: string[] } | null }>('/api/elections/receipt', { query: { code: state.code } })).found
  }
  catch (error) {
    refusal.value = refusalOf(error)
  }
}
</script>

<template>
  <PageFrame
    :title="t('elections.receipt.title')"
    :description="t('elections.receipt.description')"
    width="reading"
  >
    <div class="space-y-6">
      <PageSection :title="t('elections.receipt.enter')">
        <UForm
          :schema="schema"
          :state="state"
          class="space-y-4"
          novalidate
          @submit="check"
        >
          <RefusalNotice :refusal="refusal" />
          <UFormField
            name="code"
            :label="t('elections.receipt.code')"
            :help="t('elections.receipt.code-help')"
            required
          >
            <UInput
              v-model="state.code"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              class="font-mono"
            />
          </UFormField>
          <UButton
            type="submit"
            icon="i-lucide-search"
            loading-auto
            :label="t('elections.receipt.check')"
          />
        </UForm>
      </PageSection>
      <div
        role="status"
        aria-live="polite"
      >
        <PageSection
          v-if="found"
          :title="t('elections.receipt.found', { election: found.election })"
          :description="t('elections.receipt.found-help')"
        >
          <ul class="list-disc space-y-1 ps-5 text-sm">
            <li
              v-for="contest in found.contests"
              :key="contest"
            >
              {{ contest }}
            </li>
          </ul>
        </PageSection>
        <UAlert
          v-else-if="found === null"
          color="warning"
          variant="subtle"
          icon="i-lucide-search-x"
          :title="t('elections.receipt.not-found')"
          :description="t('elections.receipt.not-found-help')"
        />
      </div>
    </div>
  </PageFrame>
</template>
