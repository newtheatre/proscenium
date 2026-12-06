<!-- An export profile's code map: each ledger account's code in the other books, and a code of its own
     for a kind of posting where the books want one (E-06). Each code is saved on its own. -->
<script setup lang="ts">
import type { ProfileAccount } from '../composables/useCodeMap'

const props = defineProps<{ profileId: string, accounts: ProfileAccount[] }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useT()
const { groups, codeOf, draftOf, codeError, saveCode, addKind, kindsLeft } = useCodeMap(() => props.profileId, () => props.accounts, async () => emit('saved'))
const kindsOf = (a: ProfileAccount) => [null, ...a.codes.filter(c => c.postingKind).map(c => c.postingKind)]
</script>

<template>
  <div class="space-y-6 pt-4">
    <p class="text-sm text-muted">
      {{ t('invoicing.screens.profile.codes-help') }}
    </p>
    <PageSection
      v-for="g in groups"
      :key="g.module"
      :title="t(`${g.module}.module.name`)"
    >
      <RecordList
        flush
        :label="t(`${g.module}.module.name`)"
      >
        <RecordListItem
          v-for="a in g.accounts"
          :key="a.id"
          :muted="!a.used"
          align="start"
        >
          <template #name>
            {{ a.name }} <span class="font-mono text-muted">({{ a.code }})</span>
          </template>
          <template #description>
            <span v-if="!a.used">{{ t('invoicing.screens.profile.no-entries') }}</span>
          </template>
          <StatusBadge
            v-if="a.used && !codeOf(a)?.code"
            tone="warning"
            :label="t('invoicing.screens.profile.unmapped')"
          />
          <template #below>
            <div class="space-y-2">
              <UForm
                v-for="kind in kindsOf(a)"
                :key="kind ?? ''"
                :state="draftOf(a.id, kind)"
                class="flex flex-wrap items-start gap-2"
                novalidate
                @submit="saveCode(a, kind)"
              >
                <span class="w-40 pt-1.5 text-sm text-muted">{{ kind ? t(`invoicing.screens.profile.kinds.${kind}`) : t('invoicing.screens.profile.every-kind') }}</span>
                <UFormField :error="codeError[`${a.id}|${kind ?? ''}`] || undefined">
                  <UInput
                    v-model="draftOf(a.id, kind).code"
                    maxlength="50"
                    class="font-mono sm:w-40"
                    :placeholder="t('invoicing.screens.profile.code-placeholder')"
                    :aria-label="t('invoicing.screens.profile.code-for', { account: a.name })"
                  />
                </UFormField>
                <UInput
                  v-model="draftOf(a.id, kind).codeName"
                  maxlength="80"
                  class="sm:w-56"
                  :placeholder="t('invoicing.screens.profile.code-name-placeholder')"
                  :aria-label="t('invoicing.screens.profile.code-name-for', { account: a.name })"
                />
                <UButton
                  type="submit"
                  size="sm"
                  color="neutral"
                  variant="outline"
                  loading-auto
                  :label="t('invoicing.screens.profile.code-save')"
                />
                <IconButton
                  v-if="kind"
                  icon="i-lucide-x"
                  size="sm"
                  :label="t('invoicing.screens.profile.kind-remove', { kind: t(`invoicing.screens.profile.kinds.${kind}`) })"
                  @click="saveCode(a, kind, true)"
                />
              </UForm>
              <div class="flex flex-wrap items-center gap-2">
                <USelect
                  :model-value="undefined"
                  :items="kindsLeft(a).map(k => ({ value: k, label: t(`invoicing.screens.profile.kinds.${k}`) }))"
                  :placeholder="t('invoicing.screens.profile.kind-add')"
                  size="sm"
                  class="sm:w-64"
                  :aria-label="t('invoicing.screens.profile.kind-add')"
                  @update:model-value="addKind(a, $event ? String($event) : undefined)"
                />
              </div>
            </div>
          </template>
        </RecordListItem>
      </RecordList>
    </PageSection>
  </div>
</template>
