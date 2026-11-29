<script setup lang="ts">
const steps = [
  { title: 'Press the button', description: 'Cloudflare asks you to sign in to GitHub and Cloudflare, then copies Proscenium into your GitHub account.' },
  { title: 'Name your site', description: 'Cloudflare creates the database, file storage, cache and queues, names them after your site and publishes it.' },
  { title: 'Set up your theatre', description: 'Open your new address. Add yourself as the owner, then your theatre\'s name, time zone and country, and save a passkey.' },
  { title: 'Make it yours', description: 'Add your logo and colours, switch on the modules you want and put your first show on sale. Nothing is public until you open the site.' },
]
</script>

<template>
  <div class="space-y-10">
    <ol class="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
      <li v-for="(step, index) in steps" :key="step.title">
        <span class="flex size-8 items-center justify-center rounded-full border border-default font-semibold text-highlighted">
          {{ index + 1 }}
        </span>
        <h3 class="mt-4 font-semibold text-highlighted">
          {{ step.title }}
        </h3>
        <p class="mt-1 text-muted">
          {{ step.description }}
        </p>
      </li>
    </ol>

    <div class="flex flex-col items-center gap-3">
      <a :href="site.deploy" target="_blank" rel="noopener">
        <img src="https://deploy.workers.cloudflare.com/button" alt="Deploy to Cloudflare" width="186" height="32" class="h-10 w-auto">
      </a>
      <p class="text-sm text-muted">
        Opens Cloudflare's deploy page in a new tab.
      </p>
    </div>

    <div class="grid gap-6 lg:grid-cols-2">
      <UPageCard
        title="Prefer to fork?"
        description="Fork the repository on GitHub, then import your fork in the Cloudflare dashboard under Workers. It is two steps instead of one, and you keep GitHub's Sync fork button for updates."
        icon="i-lucide-git-fork"
        variant="subtle"
        :to="site.repo"
        target="_blank"
      />
      <UPageCard
        title="Working on the code?"
        icon="i-lucide-square-terminal"
        variant="subtle"
      >
        <template #description>
          <p>You need Bun on Linux or WSL. No Cloudflare account is needed to work locally.</p>
          <pre class="mt-3 overflow-x-auto rounded-md bg-elevated px-3 py-2 text-sm text-highlighted"><code>bun install
bun run dev</code></pre>
        </template>
      </UPageCard>
    </div>
  </div>
</template>
