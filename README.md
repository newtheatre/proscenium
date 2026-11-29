# Proscenium website

The public page for [Proscenium](https://github.com/newtheatre/proscenium): what it is, how to set up
your own copy with the Deploy to Cloudflare button, what it costs, and a place for the hosted version.

This branch (`website`) shares no history with the application. Theatre copies never pick it up: the
deploy button and GitHub forks copy the default branch only.

## Working on it

```bash
bun install
bun run dev        # http://localhost:3000
bun run build      # prerenders to .output/public
bun run preview    # serves the built files under wrangler, as Cloudflare will
bun run typecheck
```

Nuxt 4 and Nuxt UI 4, like the application. Every outside address the page links to is in
`app/utils/site.ts`; the module list is in `app/utils/modules.ts`, shortened from each module's own
description. Screenshots in `public/shots/` come from the application's fixture theatre, never a real one.

## Deploying

A Worker of its own, `proscenium-website`, connected to this repository in Workers Builds with `website`
as its production branch. Build command `bun run build`; deploy command `bunx wrangler deploy`.
`wrangler.jsonc` serves `.output/public` as static assets, so there is no server code.

The address is a placeholder, `https://proscenium.dev` (`app/utils/site.ts`). Once the domain is held
on the Cloudflare account, add `"routes": [{ "pattern": "proscenium.dev", "custom_domain": true }]`
to `wrangler.jsonc`.

## Licence

GNU Affero General Public License v3.0. See [LICENSE](LICENSE).
