// Every outside address the site links to, in one place.
const repo = 'https://github.com/newtheatre/proscenium'

export const site = {
  name: 'Proscenium',
  repo,
  // The button copies the repository's default branch; point it at the release branch once there is one.
  deploy: `https://deploy.workers.cloudflare.com/?url=${repo}`,
  licence: `${repo}/blob/next/LICENSE`,
  readme: `${repo}#readme`,
  themeGuide: `${repo}/blob/next/site/README.md`,
  workersPricing: 'https://developers.cloudflare.com/workers/platform/pricing/',
  nnt: 'https://newtheatre.org.uk',
}
