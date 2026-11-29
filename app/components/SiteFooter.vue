<template>
  <UFooter>
    <template #left>
      <p class="text-sm text-muted">
        Proscenium is free software under the
        <ULink :to="site.licence" target="_blank" class="underline">GNU Affero General Public Licence v3.0</ULink>.
        Cloudflare is a trademark of Cloudflare, Inc.; Proscenium is not made or endorsed by Cloudflare.
      </p>
    </template>

    <template #right>
      <UButton :to="site.repo" target="_blank" icon="i-simple-icons-github" color="neutral" variant="ghost" label="GitHub" />
    </template>
  </UFooter>
</template>
