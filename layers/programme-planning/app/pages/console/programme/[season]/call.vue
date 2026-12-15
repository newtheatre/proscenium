<!-- The call (screen 7): the season's call form, attached through forms' own slot control, and the
     slots it offers. A slot is made and changed in its dialogue (screen 8). -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { OfferedSlot } from '../../../../../shared/slots'

definePageMeta({ layout: 'console' })

interface Page { season: { id: string, slug: string, name: string }, plan: { id: string, state: string } | null, may: { manage: boolean } }
interface Slots { version: number, from: string, to: string, slots: OfferedSlot[], spaces: { id: string, name: string, venue: string }[], presets: { id: string, name: string, slots: RunSlot[] }[], usualPreset: string | null, forms: boolean }

const { t } = useT()
const route = useRoute()
const { $api } = useNuxtApp()
const toast = useToast()
const { confirm } = useConfirm()
const { toRefusal } = useRefusal()
const { range } = useDates()
const key = computed(() => String(route.params.season))
const { data: page, status, error, refresh } = await useAPI<Page>(() => `/api/programme-planning/seasons/${encodeURIComponent(key.value)}`, { key: `programme-planning:season:${key.value}` })
const plan = computed(() => page.value?.plan ?? null)
const { data: offered, refresh: refreshSlots } = await useAPI<Slots>(() => `/api/programme-planning/plans/${plan.value?.id}/slots`, { key: `programme-planning:slots:${key.value}`, immediate: !!plan.value })
const may = computed(() => !!page.value?.may.manage && plan.value?.state !== 'closed')
const trail = computed(() => [{ label: t('programme-planning.navigation.plans.label'), to: '/console/programme' }, { label: page.value?.season.name ?? '', to: `/console/programme/${key.value}` }])

const editing = ref(false)
const chosen = ref<OfferedSlot | null>(null)
function edit(slot: OfferedSlot | null) {
  chosen.value = slot
  editing.value = true
}
const summary = (s: OfferedSlot) => [`${s.venue}, ${s.space}`, range(s.firstDay, s.lastDay), slotsInWords(s.pattern), t('programme-planning.slot.taken', { taken: s.taken, takes: s.takes })].join(' · ')

async function remove(slot: OfferedSlot) {
  if (!await confirm({ verb: t('programme-planning.slot.delete'), thing: slot.label, consequence: t('programme-planning.slot.delete-consequence') })) return
  try {
    await $api(`/api/programme-planning/plans/${plan.value!.id}/slots/${slot.id}` as string, { method: 'DELETE', body: { version: offered.value!.version } })
    toast.add({ title: t('programme-planning.slot.deleted', { label: slot.label }), color: 'success' })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
  await refreshSlots()
}
const actions = (s: OfferedSlot): DropdownMenuItem[] => [
  { label: t('programme-planning.slot.edit'), icon: 'i-lucide-pencil', onSelect: () => edit(s) },
  { label: t('programme-planning.slot.delete'), icon: 'i-lucide-trash-2', color: 'error', reason: s.taken > 0 ? t('programme-planning.slot.delete-taken') : undefined, onSelect: () => remove(s) },
]

useSeoMeta({ title: () => t('programme-planning.call-page.title') })
</script>

<template>
  <DataBoundary
    :data="page"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageFrame
      v-if="page"
      :title="t('programme-planning.call-page.title')"
      :description="t('programme-planning.call-page.description', { season: page.season.name })"
      :trail="trail"
    >
      <EmptyState
        v-if="!plan"
        :title="t('programme-planning.plan.none.title')"
        :description="t('programme-planning.plan.none.description', { season: page.season.name })"
        icon="i-lucide-layout-dashboard"
      />
      <template v-else-if="offered">
        <PageSection
          :title="t('programme-planning.call-page.form')"
          :description="t('programme-planning.call-page.form-help')"
        >
          <FormsSlotForms
            v-if="offered.forms"
            slot-id="programme-planning.call"
            :subject="page.season.id"
          />
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ t('programme-planning.call-page.no-forms') }}
          </p>
        </PageSection>
        <PageSection
          :title="t('programme-planning.call-page.slots')"
          :description="t('programme-planning.call-page.slots-help')"
        >
          <template
            v-if="may"
            #actions
          >
            <UButton
              :label="t('programme-planning.slot.add')"
              icon="i-lucide-plus"
              @click="edit(null)"
            />
          </template>
          <RecordList
            v-if="offered.slots.length"
            :label="t('programme-planning.call-page.slots')"
            flush
          >
            <RecordListItem
              v-for="s in offered.slots"
              :key="s.id"
              icon="i-lucide-calendar-range"
              :name="s.label"
              :description="summary(s)"
            >
              <template
                v-if="may"
                #trailing
              >
                <RowActions
                  :items="actions(s)"
                  :label="t('programme-planning.slot.actions', { label: s.label })"
                />
              </template>
            </RecordListItem>
          </RecordList>
          <EmptyState
            v-else
            :title="t('programme-planning.call-page.slots-empty.title')"
            :description="t('programme-planning.call-page.slots-empty.description')"
            icon="i-lucide-calendar-range"
          />
        </PageSection>
        <ProgrammePlanningSlotDialog
          v-model:open="editing"
          :editing="chosen"
          :plan-id="plan.id"
          :version="offered.version"
          :from="offered.from"
          :to="offered.to"
          :spaces="offered.spaces"
          :presets="offered.presets"
          :usual-preset="offered.usualPreset"
          @saved="refreshSlots()"
        />
      </template>
    </PageFrame>
  </DataBoundary>
</template>
