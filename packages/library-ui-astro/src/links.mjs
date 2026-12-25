// Where a public page may link: route-inventory's default `deniedLinks`. A
// page may link to the organization's public hosts and public repositories;
// any other host under its domain, a loopback host, or another of its
// repositories is denied.
import { URL } from 'node:url'

const ORG = 'metacensus'
const DOMAIN = 'metacensus.org'

// The organization's hosts a public page may name.
const PUBLIC_HOSTS = new Set([
  'metacensus.org',
  'www.metacensus.org',
  'research.metacensus.org',
  'cite.metacensus.org',
])

// The organization's repositories a public page may name.
// Refresh with: gh repo list metacensus --visibility public --json name -L 200
const PUBLIC_REPOS = new Set([
  'comparanda',
  'fabric-contract-api-go',
  'library-agents',
  'library-api',
  'library-temporal-kube',
  'library-ui',
  'microfab',
  'service-api-chain',
  'service-api-standard',
  'service-ui-app',
  'skills',
  'software-factory-test',
  'workers-app',
  'workers-chain',
  'workers-stats',
])

const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])$/

const ORG_REPO = /^\/([^/]+)\/([^/]+)/

// Hosts that serve a repository's content, and where each puts `<org>/<repo>`.
// Other GitHub hosts name no repository and stay allowed.
const REPO_PATH = new Map([
  ['github.com', ORG_REPO],
  ['www.github.com', ORG_REPO],
  ['raw.githubusercontent.com', ORG_REPO],
  ['codeload.github.com', ORG_REPO],
  ['ghcr.io', ORG_REPO],
  ['api.github.com', /^\/repos\/([^/]+)\/([^/]+)/],
])

// Resolves protocol-relative hrefs to their host and relative ones to none of ours.
const PAGE = 'https://page.invalid/'

/** The hrefs a public page may not link to. @param {string[]} hrefs */
export const deniedLinks = (hrefs) =>
  hrefs.filter((href) => {
    if (!URL.canParse(href, PAGE)) return false
    const url = new URL(href, PAGE)
    // A trailing dot names the same host.
    const hostname = url.hostname.replace(/\.$/, '')
    const [, org, repo] =
      REPO_PATH.get(hostname)?.exec(url.pathname.toLowerCase()) ?? []
    return (
      LOOPBACK.test(hostname) ||
      ((hostname === DOMAIN || hostname.endsWith(`.${DOMAIN}`)) &&
        !PUBLIC_HOSTS.has(hostname)) ||
      (org === ORG && !PUBLIC_REPOS.has(repo.replace(/\.git$/, '')))
    )
  })
