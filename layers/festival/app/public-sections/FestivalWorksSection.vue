<!-- An exhibition's works on its production's public page (P6, P7; FE-10, WK-6, WK-7): a grid of
     works, each opening a drawer whose address is ?work=<id>, so a work can be shared. -->
<script setup lang="ts">
import type { PublicWork, PublicWorks } from '../../shared/works'

const props = defineProps<{ productionId: string }>()
const { t } = useT()
const { money } = useMoneyText()
const route = useRoute()
const router = useRouter()
const { data } = await useAPI<PublicWorks>(() => `/api/festival/public/productions/${encodeURIComponent(props.productionId)}/works`, { key: `festival:public-works:${props.productionId}` })
const works = computed(() => data.value?.works ?? [])
const chosen = computed(() => works.value.find(w => w.id === route.query.work) ?? null)
const open = computed({
  get: () => !!chosen.value,
  set: (v) => {
    if (!v) router.replace({ query: { ...route.query, work: undefined } })
  },
})
const price = (w: PublicWork) => w.sale === 'sold' ? t('festival.works.sale.sold') : w.price !== null ? money(w.price, data.value!.currency) : null
const facts = (w: PublicWork) => [w.medium, w.dimensions, w.year].filter(Boolean).join(', ')
const enquire = (w: PublicWork) => data.value?.enquiriesEmail ? `mailto:${data.value.enquiriesEmail}?subject=${encodeURIComponent(w.title)}` : null
</script>

<template>
  <section
    v-if="works.length"
    aria-labelledby="works-heading"
    class="space-y-3"
  >
    <h2
      id="works-heading"
      class="text-lg font-semibold text-highlighted"
    >
      {{ t('festival.works.public.heading') }}
    </h2>
    <ul class="grid grid-cols-2 gap-4 sm:grid-cols-3">
      <li
        v-for="w in works"
        :key="w.id"
      >
        <NuxtLink
          :to="{ query: { ...route.query, work: w.id } }"
          replace
          class="group block space-y-1 rounded focus-visible:outline-2 focus-visible:outline-primary"
        >
          <img
            v-if="w.image"
            :src="w.image.url"
            :alt="w.image.altText ?? ''"
            loading="lazy"
            class="aspect-square w-full rounded object-cover"
          >
          <div
            v-else
            class="flex aspect-square w-full items-center justify-center rounded bg-elevated text-muted"
          >
            <UIcon
              name="i-lucide-image"
              class="size-8"
            />
          </div>
          <p class="font-medium text-highlighted group-hover:underline">
            {{ w.title }}
          </p>
          <p class="text-sm text-muted">
            {{ w.artistName }}
          </p>
          <p
            v-if="price(w)"
            class="text-sm"
          >
            {{ price(w) }}
          </p>
        </NuxtLink>
      </li>
    </ul>
    <USlideover
      v-model:open="open"
      :title="chosen?.title ?? ''"
      :description="chosen?.artistName"
    >
      <template #body>
        <div
          v-if="chosen"
          class="space-y-4"
        >
          <figure v-if="chosen.image">
            <img
              :src="chosen.image.url"
              :alt="chosen.image.altText ?? ''"
              class="w-full rounded"
            >
            <figcaption class="mt-1 text-xs text-muted">
              {{ chosen.image.credit ? t('festival.works.public.credit', { credit: chosen.image.credit }) : t('festival.works.public.copyright') }}
            </figcaption>
          </figure>
          <p
            v-if="facts(chosen)"
            class="text-sm text-muted"
          >
            {{ facts(chosen) }}
          </p>
          <p
            v-if="chosen.description"
            class="whitespace-pre-line"
          >
            {{ chosen.description }}
          </p>
          <p
            v-if="price(chosen)"
            class="font-semibold"
          >
            {{ price(chosen) }}
          </p>
          <UButton
            v-if="enquire(chosen) && chosen.sale === 'for-sale'"
            :to="enquire(chosen)!"
            :label="t('festival.works.public.ask')"
            icon="i-lucide-mail"
            external
          />
        </div>
      </template>
    </USlideover>
  </section>
</template>
