# Proscenium

A free, open-source theatre management platform that runs entirely on Cloudflare: box office,
public site, accounts, settings and the modules a theatre switches on.

A theatre forks this repository, writes its own pages under `site/`, and changes everything else
from inside the application. Upstream's releases then merge into the fork without conflicts.

Work in progress. `main` holds tagged releases only; development happens on `next`.

## Running it

You need [Bun](https://bun.sh) and Linux (or WSL). No Cloudflare account is needed to work locally.

```bash
bun install        # also generates the module registry
bun run dev        # http://localhost:3000, with local D1, R2, KV and in-process jobs
bun run preview    # the built Worker under wrangler: real queues and the cron trigger
```

| Command | What it does |
| --- | --- |
| `bun run check` | Lint, type check and the conformance checks |
| `bun run test` | Unit tests (Node) and integration tests (workerd, local D1) |
| `bun run test:browser` | Builds, then runs the browser tests with axe |
| `bun run db:generate -- --name <what>` | Writes a migration after a table changes |
| `bun run verify` | All of the above |

## Setting up a new site

Deploy the fork to Cloudflare (the Deploy to Cloudflare button, or Workers Builds from your branch).
The button asks for the two secrets every site needs, `CORE_ENCRYPTION_KEY` and `CORE_SESSION_KEY`
(long random strings, kept in your password manager). Then add a third Worker secret,
`CORE_SETUP_CODE`, with any phrase you choose, open the site's `/setup`, type the phrase and make the
first Owner. Until it is set, `/setup` says where to set it and does nothing else. The code is read
only until an Owner exists, so you may delete it afterwards. Locally, put all three in `.dev.vars`.

Until the Updates screen exists, the database is built and upgraded only where the Worker has
`PROSCENIUM_AUTO_MIGRATE` set to `1`. Add it as a Worker secret before opening `/setup` (a secret,
so a deploy from your branch keeps it); without it the site has no tables and every page fails.
After each deploy, the first request applies any new migrations before it runs.

How modules, routes, the unit of work, jobs and settings fit together is in
[docs/kit/README.md](docs/kit/README.md).

## Layout

```
layers/core/        The core module and the kit every module is built with (layers/core/kit)
layers/<module>/    Upstream's modules, one Nuxt layer each
site/               The theatre's own: pages, content, overrides and x- modules
migrations/         Upstream's migrations (site/migrations holds the theatre's)
scripts/            The generator, migration writer and conformance checks
tests/              Unit, integration and browser tests, and fixture modules
```

## Licence

GNU Affero General Public License v3.0. See [LICENSE](LICENSE).
