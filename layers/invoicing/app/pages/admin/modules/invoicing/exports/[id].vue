<!-- Export profile (S11; IE-02, IE-06): the layout, then the code map over every ledger account, grouped
     by module, those with entries and no code first, then the other books' name for each tax code.
     A kind of posting can take its own code (E-06); each code change is audited (E-14). -->
<script setup lang="ts">
import { DATE_FORMATS, GRANULARITIES, PERIOD_RULES, SIGNS, SPLIT_BY, type ExportColumn } from '../../../../../../shared/exports'
import { unmappedOf, type ProfileAccount } from '../../../../../composables/useCodeMap'

interface Profile {
  id: string
  name: string
  format: 'journal' | 'custom'
  granularity: string
  columns: ExportColumn[]
  dateFormat: string
  signs: string
  splitBy: string
  totalLine: string
  totalLabel: string
  taxMap: Record<string, string>
  kindLabels: Record<string, string>
  unmappedCode: string
  periodRule: string
  archivedAt: number | null
}

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ profile: Profile, accounts: ProfileAccount[], taxCodes: { code: string, label: string }[] }>(() => `/api/invoicing/exports/profiles/${id.value}`, { key: `invoicing:export-profile:${id.value}` })

// The layout form, a copy of the saved profile until Save.
const form = reactive({ name: '', format: 'journal' as Profile['format'], granularity: 'entry', columns: [] as ExportColumn[], dateFormat: 'iso', signs: 'split', splitBy: 'none', totalLine: 'none', totalLabel: '', unmappedCode: 'UNMAPPED', periodRule: 'period', taxMap: {} as Record<string, string>, kindLabels: [] as { key: string, label: string }[] })
function reset() {
  const p = data.value?.profile
  if (!p) return
  Object.assign(form, {
    name: p.name, format: p.format, granularity: p.granularity, columns: p.columns.map(c => ({ ...c })), dateFormat: p.dateFormat, signs: p.signs, splitBy: p.splitBy,
    totalLine: p.totalLine, totalLabel: p.totalLabel, unmappedCode: p.unmappedCode, periodRule: p.periodRule, taxMap: { ...p.taxMap },
    kindLabels: Object.entries(p.kindLabels).map(([key, label]) => ({ key, label })),
  })
}
watch(() => data.value?.profile, reset, { immediate: true })

const choice = (group: string, values: readonly string[]) => values.map(value => ({ value, label: t(`invoicing.screens.profile.${group}.${value}`) }))
const totalItems = computed(() => [
  { value: 'none', label: t('invoicing.screens.profile.total.none') },
  { value: 'net', label: t('invoicing.screens.profile.total.net') },
  ...(data.value?.accounts ?? []).filter(a => a.money).map(a => ({ value: a.code, label: `${a.name} (${a.code})` })),
])
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
async function save() {
  refusal.value = null
  try {
    await $api(`/api/invoicing/exports/profiles/${id.value}`, { method: 'PATCH', body: {
      name: form.name, format: form.format, granularity: form.granularity, dateFormat: form.dateFormat, signs: form.signs, splitBy: form.splitBy,
      totalLine: form.totalLine, totalLabel: form.totalLabel, unmappedCode: form.unmappedCode, periodRule: form.periodRule,
      ...(form.format === 'custom' ? { columns: form.columns } : {}),
      taxMap: Object.fromEntries(Object.entries(form.taxMap).filter(([, v]) => v.trim())),
      kindLabels: Object.fromEntries(form.kindLabels.filter(k => k.key.trim() && k.label.trim()).map(k => [k.key.trim(), k.label.trim()])),
    } })
    toast.add({ title: t('invoicing.screens.profile.saved'), color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

const tabs = computed(() => [
  { label: t('invoicing.screens.profile.tabs.layout'), slot: 'layout' as const, value: 'layout' },
  { label: t('invoicing.screens.profile.tabs.codes'), slot: 'codes' as const, value: 'codes', badge: unmappedOf(data.value?.accounts ?? []).length || undefined },
  { label: t('invoicing.screens.profile.tabs.tax'), slot: 'tax' as const, value: 'tax' },
])
const tab = ref(route.hash === '#codes' ? 'codes' : 'layout')

const previewOpen = ref(false)
</script>

<template>
  <PageFrame
    :title="data?.profile.name ?? t('invoicing.navigation.export-profiles.label')"
    :description="t('invoicing.screens.profile.help')"
    :trail="[{ label: t('invoicing.navigation.export-profiles.label'), to: '/admin/modules/invoicing/exports' }]"
    long-title
  >
    <template #primary>
      <UButton
        :label="t('invoicing.screens.profile.preview')"
        icon="i-lucide-eye"
        color="neutral"
        variant="outline"
        @click="previewOpen = true"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <UTabs
        v-model="tab"
        :items="tabs"
        variant="link"
        :unmount-on-hide="false"
      >
        <template #layout>
          <UForm
            :state="form"
            class="space-y-6 pt-4"
            :validate="() => needs({ name: form.name, unmappedCode: form.unmappedCode })"
            novalidate
            @submit="save"
          >
            <RefusalNotice :refusal="refusal" />
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField
                name="name"
                :label="t('invoicing.screens.profiles.name')"
                required
                :error="refusal?.fields?.name ? refusal.reason : undefined"
              >
                <UInput
                  v-model="form.name"
                  maxlength="60"
                />
              </UFormField>
              <UFormField
                name="format"
                :label="t('invoicing.screens.profile.format')"
                :help="t(`invoicing.screens.profile.format-help.${form.format}`)"
              >
                <USelect
                  v-model="form.format"
                  :items="choice('formats', ['journal', 'custom'])"
                />
              </UFormField>
              <UFormField
                name="granularity"
                :label="t('invoicing.screens.profile.granularity-label')"
              >
                <USelect
                  v-model="form.granularity"
                  :items="choice('granularity', GRANULARITIES)"
                />
              </UFormField>
              <UFormField
                v-if="form.granularity === 'daily'"
                name="splitBy"
                :label="t('invoicing.screens.profile.split-by-label')"
              >
                <USelect
                  v-model="form.splitBy"
                  :items="choice('split-by', SPLIT_BY)"
                />
              </UFormField>
              <UFormField
                name="dateFormat"
                :label="t('invoicing.screens.profile.date-format-label')"
              >
                <USelect
                  v-model="form.dateFormat"
                  :items="choice('date-format', DATE_FORMATS)"
                />
              </UFormField>
              <UFormField
                name="signs"
                :label="t('invoicing.screens.profile.signs-label')"
              >
                <USelect
                  v-model="form.signs"
                  :items="choice('signs', SIGNS)"
                />
              </UFormField>
              <UFormField
                name="periodRule"
                :label="t('invoicing.screens.profile.period-rule-label')"
                :help="t('invoicing.screens.profile.period-rule-help')"
              >
                <USelect
                  v-model="form.periodRule"
                  :items="choice('period-rule', PERIOD_RULES)"
                />
              </UFormField>
              <UFormField
                name="unmappedCode"
                :label="t('invoicing.screens.profile.unmapped-code')"
                :help="t('invoicing.screens.profile.unmapped-code-help')"
                required
              >
                <UInput
                  v-model="form.unmappedCode"
                  maxlength="20"
                  class="font-mono"
                />
              </UFormField>
              <UFormField
                name="totalLine"
                :label="t('invoicing.screens.profile.total-line')"
                :help="t('invoicing.screens.profile.total-line-help')"
              >
                <USelect
                  v-model="form.totalLine"
                  :items="totalItems"
                />
              </UFormField>
              <UFormField
                v-if="form.totalLine !== 'none'"
                name="totalLabel"
                :label="t('invoicing.screens.profile.total-label')"
              >
                <UInput
                  v-model="form.totalLabel"
                  maxlength="80"
                />
              </UFormField>
            </div>

            <InvoicingProfileColumns
              v-if="form.format === 'custom'"
              v-model:columns="form.columns"
              v-model:kind-labels="form.kindLabels"
            />

            <div class="flex gap-2">
              <UButton
                type="submit"
                loading-auto
                :label="t('invoicing.screens.profile.save')"
              />
              <UButton
                color="neutral"
                variant="ghost"
                :label="t('invoicing.screens.profile.discard')"
                @click="reset"
              />
            </div>
          </UForm>
        </template>

        <template #codes>
          <InvoicingCodeMap
            v-if="data"
            :profile-id="id"
            :accounts="data.accounts"
            @saved="refresh()"
          />
        </template>

        <template #tax>
          <div class="space-y-4 pt-4">
            <p class="text-sm text-muted">
              {{ t('invoicing.screens.profile.tax-help') }}
            </p>
            <UForm
              :state="form"
              class="space-y-3"
              novalidate
              @submit="save"
            >
              <UFormField
                v-for="c in data?.taxCodes ?? []"
                :key="c.code"
                :name="`tax-${c.code}`"
                :label="c.label"
                :hint="c.code"
              >
                <UInput
                  :model-value="form.taxMap[c.code] ?? ''"
                  maxlength="50"
                  class="sm:w-64"
                  @update:model-value="form.taxMap[c.code] = String($event)"
                />
              </UFormField>
              <UButton
                type="submit"
                loading-auto
                :label="t('invoicing.screens.profile.save')"
              />
            </UForm>
          </div>
        </template>
      </UTabs>
    </DataBoundary>

    <InvoicingProfilePreview
      v-model:open="previewOpen"
      :profile-id="id"
    />
  </PageFrame>
</template>
