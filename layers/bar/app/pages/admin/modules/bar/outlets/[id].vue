<!-- An outlet (S13) on its own page: what it is and where, how it sells, and how its till looks, then
     its latest openings for someone who may read bar sales. `new` makes one. Retiring and bringing
     back stay on the outlets list. -->
<script setup lang="ts">
import { outletInput, outletPatch } from '../../../../../../server/input'
import type { BarOutlets } from '../../../../../composables/useBarOutlet'

interface Opening { id: string, operatingDay: string, state: 'open' | 'closed', openedAt: number, closedAt: number | null, paidMinor: number, sales: number }

const { t } = useT()
const route = useRoute()
const { money } = await useMoney()
const { day, time } = useDates()
const { toRefusal, fieldErrors } = useRefusal()
const id = computed(() => String(route.params.id))
const { data: may } = await useAPI<{ sales?: { view: boolean } }>('/api/bar/may', { key: 'bar:may' })
const { data, status, error, refresh } = await useAPI<BarOutlets>('/api/bar/outlets', { key: 'bar:outlets' })
const { isNew, outlet, form, dirty, reset, save } = useBarOutletEditor(() => id.value, () => data.value ?? null, refresh)
const { kindItems, listItems, spaceItems, locationItems, layoutItems, sizeItems } = useBarOutletChoices(() => data.value ?? null, () => form.value)
watch([id, () => !!data.value], reset, { immediate: true })
useLeaveGuard(dirty)

const { data: openings } = await useAPI<{ openings: Opening[] }>(() => `/api/bar/outlets/${id.value}/openings`, {
  key: `bar:outlet-openings:${id.value}`,
  immediate: !isNew.value && !!may.value?.sales?.view,
})
const openingLine = (o: Opening) => [
  t('bar.screens.openings.takings', { amount: money(o.paidMinor), count: o.sales }),
  o.state === 'open' ? t('bar.screens.openings.since', { time: time(o.openedAt) }) : t('bar.screens.openings.closed-at', { time: time(o.closedAt!) }),
].join(' · ')

const title = computed(() => isNew.value ? t('bar.screens.outlets.new') : outlet.value?.name ?? t('bar.navigation.outlets.label'))
const trail = computed(() => [{ label: t('bar.navigation.outlets.label'), to: '/admin/modules/bar/outlets' }])
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const formEl = useFormRef('formEl')
async function submit() {
  refusal.value = null
  try {
    const saved = await save()
    if (isNew.value) await navigateTo(`/admin/modules/bar/outlets/${saved}`, { replace: true })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <PageFrame
    :title="title"
    :trail="trail"
  >
    <template #status>
      <StatusBadge
        v-if="outlet && !outlet.active"
        tone="neutral"
        :label="t('bar.screens.retired')"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="data && !isNew && !outlet"
        icon="i-lucide-store"
        :title="t('bar.screens.outlet.missing')"
        :action="{ label: t('bar.screens.outlet.back'), to: '/admin/modules/bar/outlets', icon: 'i-lucide-arrow-left' }"
      />
      <div
        v-else-if="data"
        class="space-y-6"
      >
        <UForm
          id="bar-outlet"
          ref="formEl"
          :state="form"
          :validate="() => bodyErrors(isNew ? outletInput : outletPatch, barOutletBody(form))"
          class="space-y-6"
          novalidate
          @submit="submit"
        >
          <RefusalNotice :refusal="refusal" />
          <PageSection :title="t('bar.screens.outlet.about')">
            <UFormField
              :label="t('bar.screens.outlets.name')"
              :help="t('bar.screens.outlets.name-help')"
              name="name"
              required
            >
              <UInput v-model="form.name" />
            </UFormField>
            <UFormField
              :label="t('bar.screens.outlets.kind')"
              :help="t('bar.screens.outlets.kind-help')"
              name="kind"
            >
              <USelect
                v-model="form.kind"
                :items="kindItems"
              />
            </UFormField>
            <UFormField
              :label="t('bar.screens.outlets.space')"
              :help="t('bar.screens.outlets.space-help')"
              name="spaceId"
            >
              <USelectMenu
                v-model="form.spaceId"
                :items="spaceItems"
                value-key="value"
              />
            </UFormField>
          </PageSection>
          <PageSection :title="t('bar.screens.outlet.selling')">
            <UFormField
              :label="t('bar.screens.outlets.list')"
              name="priceListId"
            >
              <USelectMenu
                v-model="form.priceListId"
                :items="listItems"
                value-key="value"
              />
            </UFormField>
            <UFormField
              v-if="data.locations.length"
              :label="t('bar.screens.outlets.stock')"
              :help="t('bar.screens.outlets.stock-help')"
              name="stockLocationId"
            >
              <USelectMenu
                v-model="form.stockLocationId"
                :items="locationItems"
                value-key="value"
              />
            </UFormField>
            <BarSellRequirementField
              v-model="form.sellRequirement"
              :choices="data.requirementChoices"
            />
            <UCheckbox
              v-if="form.kind !== 'desk'"
              v-model="form.selfService"
              name="selfService"
              :label="t('bar.screens.outlets.self-service')"
              :description="t('bar.screens.outlets.self-service-help')"
            />
          </PageSection>
          <PageSection :title="t('bar.screens.outlet.till')">
            <UFormField
              :label="t('bar.screens.outlets.layout')"
              :help="t('bar.screens.outlets.layout-help')"
              name="tillLayout"
            >
              <USelect
                v-model="form.tillLayout"
                :items="layoutItems"
              />
            </UFormField>
            <UFormField
              :label="t('bar.screens.outlets.favourites')"
              :help="t('bar.screens.outlets.favourites-help')"
              name="favourites"
            >
              <USelectMenu
                v-model="form.favourites"
                :items="sizeItems"
                value-key="value"
                multiple
                :placeholder="t('bar.screens.outlets.favourites-none')"
              />
            </UFormField>
          </PageSection>
        </UForm>

        <PageSection
          v-if="openings"
          :title="t('bar.screens.outlet.openings')"
          :description="t('bar.screens.outlet.openings-help')"
        >
          <template #actions>
            <UButton
              color="neutral"
              variant="outline"
              :to="`/console/bar/sales?outlet=${id}`"
              :label="t('bar.screens.outlet.all-sales')"
            />
          </template>
          <p
            v-if="!openings.openings.length"
            class="text-sm text-muted"
          >
            {{ t('bar.screens.outlet.openings-none') }}
          </p>
          <RecordList
            v-else
            flush
            :label="t('bar.screens.outlet.openings')"
          >
            <RecordListItem
              v-for="o in openings.openings"
              :key="o.id"
              :to="`/console/bar/sales/openings/${o.id}`"
              :name="day(o.operatingDay)"
              :description="openingLine(o)"
            >
              <StatusBadge
                v-if="o.state === 'open'"
                tone="success"
                :label="t('bar.screens.openings.trading')"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>
    <template
      v-if="data && (isNew || outlet)"
      #footer
    >
      <UButton
        type="submit"
        form="bar-outlet"
        :loading="formEl?.loading"
        :label="isNew ? t('bar.screens.outlets.create') : t('bar.screens.save')"
      />
    </template>
  </PageFrame>
</template>
