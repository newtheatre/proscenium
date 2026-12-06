<!-- The bar till's products: the way back through folders, the category chips (or the list down the
     side), the tiles in sections, and the folders to open. What is in view is the panel's (useBarTillView). -->
<script setup lang="ts">
import type { Category, Section, Tile } from '../composables/useBarTillCatalogue'
import type { TileFacts } from './BarTillTile.vue'

const category = defineModel<string>('category', { required: true })
const path = defineModel<string[]>('path', { required: true })
defineProps<{
  layout: 'chips' | 'folders' | 'rail'
  tops: Category[]
  favourites: Tile[]
  current: Category | null
  folder: Category | null
  subFolder: Category | null
  sections: Section[]
  folders: { id: string, name: string, colour: string | null, count: number, open: () => void }[]
  /** Whether a search is in progress, which hides the categories. */
  searched: boolean
  locked: boolean
  large?: boolean
  ageCheck: { enabled: boolean, challengeAge: number }
  factsOf: (tile: Tile) => TileFacts
}>()
const emit = defineEmits<{ press: [tile: Tile] }>()

const { t } = useT()
// Nuxt UI has no --ui-neutral, so a category coloured neutral is drawn grey.
const shade = (colour: string) => (colour === 'neutral' ? 'var(--ui-color-neutral-400)' : `var(--ui-${colour})`)
const dot = (colour: string | null) => ({ backgroundColor: colour ? shade(colour) : 'var(--ui-border-accented)' })
</script>

<template>
  <p
    v-if="!tops.length"
    class="text-sm text-muted"
  >
    {{ t('bar.desk.empty-menu') }}
  </p>

  <!-- Folders: where the seller is, and the way back. -->
  <nav
    v-if="layout === 'folders' && folder"
    :aria-label="t('bar.desk.categories')"
    class="flex flex-wrap items-center gap-2"
  >
    <UButton
      color="neutral"
      variant="soft"
      icon="i-lucide-arrow-left"
      :size="large ? 'lg' : 'md'"
      :label="t('bar.desk.prompt.back')"
      @click="path = path.slice(0, -1)"
    />
    <UButton
      color="neutral"
      variant="link"
      :label="t('bar.desk.tab')"
      @click="path = []"
    />
    <span class="text-muted">›</span>
    <UButton
      v-if="subFolder"
      color="neutral"
      variant="link"
      :label="folder.name"
      @click="path = [folder.id]"
    />
    <span
      v-else
      class="font-medium"
      aria-current="page"
    >{{ folder.name }}</span>
    <template v-if="subFolder">
      <span class="text-muted">›</span>
      <span
        class="font-medium"
        aria-current="page"
      >{{ subFolder.name }}</span>
    </template>
  </nav>

  <div :class="layout === 'rail' && (tops.length > 1 || favourites.length) && !searched ? 'gap-4 md:grid md:grid-cols-[11rem_minmax(0,1fr)] md:items-start' : undefined">
    <!-- Chips over the tiles, or the same categories as a list down the side where there is room. -->
    <div
      v-if="layout !== 'folders' && (tops.length > 1 || favourites.length) && !searched"
      role="group"
      :aria-label="t('bar.desk.categories')"
      class="mb-4 flex gap-2 overflow-x-auto pe-8 pb-1"
      :class="layout === 'rail' ? 'max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] md:sticky md:top-20 md:mb-0 md:flex-col md:overflow-visible md:pe-0 md:pb-0' : '[mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)]'"
    >
      <UButton
        v-if="favourites.length"
        color="neutral"
        :variant="category === 'favourites' ? 'solid' : 'soft'"
        :aria-pressed="category === 'favourites'"
        class="shrink-0"
        :class="layout === 'rail' ? 'md:justify-start' : undefined"
        :size="large ? 'lg' : 'md'"
        icon="i-lucide-star"
        :label="t('bar.desk.favourites')"
        @click="category = 'favourites'"
      />
      <UButton
        v-if="layout === 'chips'"
        color="neutral"
        :variant="category === 'all' ? 'solid' : 'soft'"
        :aria-pressed="category === 'all'"
        class="shrink-0"
        :size="large ? 'lg' : 'md'"
        :label="t('bar.desk.all')"
        @click="category = 'all'"
      />
      <UButton
        v-for="c in tops"
        :key="c.id"
        color="neutral"
        :variant="category !== 'favourites' && current?.id === c.id ? 'solid' : 'soft'"
        :aria-pressed="category !== 'favourites' && current?.id === c.id"
        class="shrink-0"
        :class="layout === 'rail' ? 'md:justify-start' : undefined"
        :size="large ? 'lg' : 'md'"
        @click="category = c.id"
      >
        <span
          class="size-2.5 shrink-0 rounded-full"
          :style="dot(c.colour)"
        />{{ c.name }}
      </UButton>
    </div>

    <div class="min-w-0 space-y-4">
      <section
        v-for="s in sections"
        :key="s.id"
        class="space-y-2"
        :aria-label="s.heading ?? undefined"
      >
        <h3
          v-if="s.heading"
          class="flex items-center gap-1.5 text-sm font-medium text-muted"
        >
          <UIcon
            v-if="s.id === 'favourites'"
            name="i-lucide-star"
            class="size-4"
          />
          <span
            v-else
            class="size-2.5 rounded-full"
            :style="dot(s.colour)"
          />{{ s.heading }}
        </h3>
        <div
          class="grid auto-rows-fr gap-2"
          :class="large ? 'grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]'"
        >
          <BarTillTile
            v-for="tile in s.tiles"
            :key="tile.key"
            :tile="tile"
            v-bind="factsOf(tile)"
            :locked="locked"
            :large="large"
            :age-check="ageCheck"
            @press="emit('press', tile)"
          />
        </div>
      </section>

      <p
        v-if="searched && !sections.length"
        class="text-sm text-muted"
      >
        {{ t('bar.desk.search.none') }}
      </p>

      <section
        v-if="folders.length"
        class="space-y-2"
        :aria-label="t('bar.desk.folders')"
      >
        <h3
          v-if="!folder"
          class="text-sm font-medium text-muted"
        >
          {{ t('bar.desk.folders') }}
        </h3>
        <div
          class="grid auto-rows-fr gap-2"
          :class="large ? 'grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]'"
        >
          <UButton
            v-for="f in folders"
            :key="f.id"
            color="neutral"
            variant="soft"
            block
            class="h-full flex-col items-stretch justify-between gap-1 text-start"
            :class="large ? 'min-h-20' : 'min-h-16'"
            @click="f.open()"
          >
            <span class="flex items-center gap-2 font-medium">
              <UIcon
                name="i-lucide-folder"
                class="size-4 shrink-0"
                :style="f.colour ? { color: shade(f.colour) } : undefined"
              />
              <span class="line-clamp-2 min-w-0 break-words">{{ f.name }}</span>
            </span>
            <span class="flex items-center justify-between text-sm font-normal text-muted">
              {{ t('bar.desk.folder-count', { count: f.count }) }}
              <UIcon
                name="i-lucide-chevron-right"
                class="size-4"
              />
            </span>
          </UButton>
        </div>
      </section>
    </div>
  </div>
</template>
