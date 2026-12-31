# @metacensus/library-ui-astro

Astro adapters for [`@metacensus/library-ui`](../library-ui). Each `.astro` component renders one of its static components and adds only what Astro supplies.

## Use

```shell
npm install @metacensus/library-ui @metacensus/library-ui-astro
```

Add `@astrojs/react`, a peer: the adapters render React components at build, with no `client:` directive. `Footer.astro` adds one module script, which plays the footer's lockup, and `SectionBar.astro` one, which marks the section in view. Each fails safe: where `script-src 'self'` blocks it inline, the lockup stays still and no section is marked. `@metacensus/library-ui` is a peer at this package's own version, so a site holds one copy of it, the one it imports its components and CSS from.

## Layout

`Header.astro` renders `SiteHeader` with the route as `currentPath`, then its slot. `Footer.astro` renders `SiteFooter`, passing its `line` slot, phrasing content such as `<Fragment slot="line">`, to `SiteFooter`'s `line` and rendering none when the page gives none, `SectionShell.astro` renders `SectionShell` with its `rail` as a slot, and `SectionBar.astro` renders `SectionBar`, taking its props. `Header.astro` and `Footer.astro` each pass on `origin`, their one prop, for a site served apart from the public site; `SectionShell.astro` takes `SectionShell`'s props, its `rail` as the slot. A site's layout composes them with the display controls and passes only what is its own.

```astro
---
import Header from '@metacensus/library-ui-astro/Header.astro'
import Footer from '@metacensus/library-ui-astro/Footer.astro'
---
<Header><slot name="section-bar" /></Header>
<Footer />
```

[`browser/site`](../../browser/site) is the whole layout, which the browser suite builds. Put `Header` directly under `body`: the sticky section bar depends on it. `Header`'s slot renders after the main bar, outside it, so a page's `<SectionBar slot="section-bar" links={…} />` sticks at the viewport's top while the main bar scrolls away. The bar holds one line, and the page's scroll padding clears it, so a `#` link's heading lands below it, with no smooth scroll; the padding drops to 0 while keyboard focus is in the bar, and a click on a link keeps it. Its script marks the section in view `aria-current="location"` and slides the bar's marker to it.

## Organization JSON-LD

`OrganizationJsonLd.astro` renders `OrganizationJsonLd`, in an Astro layout's `<head>`:

```astro
---
import OrganizationJsonLd from '@metacensus/library-ui-astro/OrganizationJsonLd.astro'
---
<head>
  <OrganizationJsonLd />
</head>
```

## Route inventory

`@metacensus/library-ui-astro/route-inventory` is an Astro integration that writes `ROUTES.md` at build: every page, its audience and purpose from `src/inventory/routes.json`, and the links and forms in its built HTML. The build fails when a route has no entry or an entry has no route. `deniedLinks` takes a function from a page's hrefs to those it may not link to, and fails the build on any; it defaults to the link policy.

## Link policy

`@metacensus/library-ui-astro/links` exports `deniedLinks(hrefs)`, the hrefs a public page may not link to: a loopback host, a host under the organization's domain other than its public ones, and a repository of the organization's other than its public ones, on GitHub or any host that serves a repository's content. The public hosts and repositories are listed in [`src/links.mjs`](src/links.mjs).

## Site policy

`@metacensus/library-ui-astro/site-policy` is an Astro integration that fails the build when a built page:

- has an inline script or style its CSP `<meta>` does not hash;
- has a `default-src`, `connect-src` or `form-action` other than `'self'`;
- carries an `on*` attribute, or a `style` attribute while `styleAttributes` is false, or one its `style-src-attr` does not allow while it is true;
- has a serious or critical axe WCAG 2.2 AA violation.

It runs at `astro:build:done` over every built page, under the policy Astro writes from `security.csp`; an inline script Astro does not bundle is hashed with `Astro.csp.insertScriptHash`. axe runs in jsdom, which lays nothing out, so contrast is a browser test's.

```js
// astro.config.mjs
import routeInventory from '@metacensus/library-ui-astro/route-inventory'
import sitePolicy from '@metacensus/library-ui-astro/site-policy'

export default defineConfig({
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "connect-src 'self'",
        "form-action 'self'",
      ],
    },
  },
  integrations: [routeInventory(), sitePolicy({ styleAttributes: false })],
})
```

## Sitemap

`@metacensus/library-ui-astro/sitemap` exports `sitemapXml(site, paths)`, the `Response` a sitemap endpoint returns: each path, its base included, resolved against `site`.

```ts
// src/pages/sitemap.xml.ts
import type { APIRoute } from 'astro'
import { sitemapXml } from '@metacensus/library-ui-astro/sitemap'

export const GET: APIRoute = ({ site }) =>
  sitemapXml(site, ['/blog/', '/blog/posts/first/'])
```

## Security override

`astro` pulls `svgo` 4.1, which asks for `css-select` ^6 and so installs a `domutils` with high-severity advisories. An `overrides` entry in this package's own `package.json` does not reach a site, and a direct `css-select` dependency here is installed beside svgo's copy rather than in its place, so the site's `package.json` carries the entry:

```json
{
  "overrides": {
    "svgo": { "css-select": "^7.0.0" }
  }
}
```

`npm audit --omit=dev --audit-level=high` then exits 0. The entry goes when `svgo` releases past 4.1.0 with `css-select` ^7 (its pull request is open, [svg/svgo#2357](https://github.com/svg/svgo/pull/2357)) and the site's `astro` requires that release.

## License

The code is [`AGPL-3.0-only`](LICENSE).
