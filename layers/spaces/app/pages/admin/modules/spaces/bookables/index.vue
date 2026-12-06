<!-- Rooms and resources (spec part 5): core's spaces by venue, each bookable or not, and the
     theatre's resources. A space is edited in the programme; here it is only made bookable, as an
     external room when the theatre does not run it (SP-05, SP-10, SP-11). -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

interface SpaceRow { id: string, name: string, managed: boolean, capacity: number | null, bookableId: string | null, state: string | null }
interface Bookable { id: string, kind: 'space' | 'resource', name: string, venueName: string | null, control: 'own' | 'external', state: 'active' | 'paused' | 'archived' }

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const undo = useUndo()
const { data, status, error, refresh } = await useAPI<{ venues: { id: string, name: string, spaces: SpaceRow[] }[], bookables: Bookable[] }>('/api/spaces/bookables', { key: 'spaces:bookables' })

const resources = computed(() => (data.value?.bookables ?? []).filter(b => b.kind === 'resource' && b.state !== 'archived'))
const archived = computed(() => (data.value?.bookables ?? []).filter(b => b.state === 'archived'))
const showArchived = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const describeSpace = (s: SpaceRow) => [
  s.state ? t(`spaces.bookables.state.${s.state}`) : t('spaces.bookables.not-bookable'),
  s.managed ? null : t('spaces.bookables.external'),
  s.capacity ? t('spaces.bookables.capacity', { count: s.capacity }) : null,
].filter(Boolean).join(' · ')
const describeResource = (b: Bookable) => [t(`spaces.bookables.state.${b.state}`), b.venueName, b.control === 'external' ? t('spaces.bookables.external') : null].filter(Boolean).join(' · ')

// One dialog adds a resource or makes an unmanaged space an external room.
const open = ref(false)
const making = ref<SpaceRow | null>(null)

function addResource() {
  making.value = null
  open.value = true
}

async function makeBookable(space: SpaceRow) {
  refusal.value = null
  if (!space.managed) {
    making.value = space
    open.value = true
    return
  }
  try {
    const made = await $api<{ bookableId: string }>('/api/spaces/bookables', { method: 'POST', body: { spaceId: space.id } })
    toast.add({ title: t('spaces.bookables.made', { name: space.name }), color: 'success', actions: [{ label: t('spaces.bookables.open'), to: `/admin/modules/spaces/bookables/${made.bookableId}` }] })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

async function restore(b: Bookable) {
  refusal.value = null
  try {
    await $api(`/api/spaces/bookables/${b.id}/state`, { method: 'POST', body: { to: 'active' } })
    undo.offer(t('spaces.bookables.restored', { name: b.name }), async () => {
      await $api(`/api/spaces/bookables/${b.id}/state`, { method: 'POST', body: { to: 'archived' } })
      await refresh()
    })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

// A bookable space's row is its link; only an archived one, which is not, keeps Open in a menu.
const spaceActions = (s: SpaceRow): DropdownMenuItem[][] => [[{ label: t('spaces.bookables.open'), icon: 'i-lucide-pencil', to: `/admin/modules/spaces/bookables/${s.bookableId}` }]]
const route = useRoute()
const origin = computed(() => typeof route.query.origin === 'string' && route.query.origin.includes(':') ? route.query.origin : null)
</script>

<template>
  <PageFrame
    :title="t('spaces.navigation.bookables.label')"
    :description="t('spaces.bookables.description')"
  >
    <template #primary>
      <UButton
        icon="i-lucide-plus"
        :label="t('spaces.bookables.add-resource')"
        @click="addResource"
      />
    </template>
    <div class="space-y-4">
      <SpacesOriginOffer
        v-if="origin"
        :origin="origin"
      />
      <RefusalNotice :refusal="refusal" />
      <DataBoundary
        :data="data"
        :status="status"
        :error="error"
        @retry="refresh()"
      >
        <template #default="{ data: d }">
          <div class="space-y-4">
            <EmptyState
              v-if="!d.venues.length && !resources.length"
              :title="t('spaces.bookables.empty.title')"
              :description="t('spaces.bookables.empty.description')"
              icon="i-lucide-door-open"
            />
            <PageSection
              v-for="venue in d.venues"
              :key="venue.id"
              :title="venue.name"
            >
              <RecordList
                :label="t('spaces.bookables.spaces-in', { venue: venue.name })"
                flush
              >
                <RecordListItem
                  v-for="space in venue.spaces"
                  :key="space.id"
                  :name="space.name"
                  :description="describeSpace(space)"
                  :to="space.bookableId && space.state !== 'archived' ? `/admin/modules/spaces/bookables/${space.bookableId}` : undefined"
                  :muted="!space.bookableId || space.state === 'archived'"
                >
                  <template #trailing>
                    <UButton
                      v-if="!space.bookableId"
                      color="neutral"
                      variant="outline"
                      size="sm"
                      icon="i-lucide-plus"
                      :label="space.managed ? t('spaces.bookables.make') : t('spaces.bookables.make-external')"
                      :aria-label="t(space.managed ? 'spaces.bookables.make-named' : 'spaces.bookables.make-external-named', { name: space.name })"
                      loading-auto
                      @click="makeBookable(space)"
                    />
                    <RowActions
                      v-else-if="space.state === 'archived'"
                      :items="spaceActions(space)"
                      :label="t('spaces.bookables.actions-for', { name: space.name })"
                    />
                  </template>
                </RecordListItem>
              </RecordList>
            </PageSection>
            <PageSection
              v-if="d.venues.length || resources.length"
              :title="t('spaces.bookables.resources')"
              :description="t('spaces.bookables.resources-help')"
            >
              <RecordList
                v-if="resources.length"
                :label="t('spaces.bookables.resources')"
                flush
              >
                <RecordListItem
                  v-for="b in resources"
                  :key="b.id"
                  :name="b.name"
                  :description="describeResource(b)"
                  :to="`/admin/modules/spaces/bookables/${b.id}`"
                />
              </RecordList>
              <p
                v-else
                class="text-sm text-muted"
              >
                {{ t('spaces.bookables.no-resources') }}
              </p>
            </PageSection>
            <CollapsibleDivider
              v-model:open="showArchived"
              :label="t('spaces.bookables.archived')"
              :count="archived.length"
            >
              <RecordList :label="t('spaces.bookables.archived')">
                <RecordListItem
                  v-for="b in archived"
                  :key="b.id"
                  :name="b.name"
                  :description="b.venueName ?? undefined"
                  muted
                >
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="sm"
                    icon="i-lucide-archive-restore"
                    :label="t('spaces.bookables.restore')"
                    :aria-label="t('spaces.bookables.restore-named', { name: b.name })"
                    loading-auto
                    @click="restore(b)"
                  />
                </RecordListItem>
              </RecordList>
            </CollapsibleDivider>
          </div>
        </template>
      </DataBoundary>
    </div>

    <SpacesNewBookableDialog
      v-model:open="open"
      :making="making"
      :venues="data?.venues ?? []"
    />
  </PageFrame>
</template>
