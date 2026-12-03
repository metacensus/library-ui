# Contributing

Contributions are accepted under this repository's license, and you keep your copyright.

The marks in `packages/library-ui/marks/`, and the copy of `mark.svg` in `marks/`, are not contributed to or licensed for reuse; see [TRADEMARKS.md](packages/library-ui/TRADEMARKS.md). The copy in `marks/` stays for good: every release's Organization JSON-LD names it as the logo, and a test keeps it identical to the shipped mark.

Before a pull request:

```shell
make check
```

## An element's catalogue page

Each element has one page in the sampler, `sampler/src/pages/<slug>.astro`, directly in `pages/`, and the sampler's home lists it with its rule. A newly published element of `@metacensus/library-ui` also needs its line in `FAMILY_OF`, in `packages/library-ui/src/families.ts`. The slug is the element's published name in kebab case: its path prefix dropped, each dot and underscore a hyphen, and a hyphen before each word, a run of capitals counting as one: `DataTable` is `data-table`, `pdf/PdfReader` is `pdf-reader`, `tokens.css` is `tokens-css`, `PDFReader` is `pdf-reader`.

The page exports two constants and hands both to the `CataloguePage` layout:

- `shows`, the element first, then each other export it owns, such as a helper or a constant, written `export const shows = ['A', 'b']`.
- `rule`, one sentence: when to use the element, and what to use instead, written `export const rule = '…'` (or `"…"`), with no type, template literal or escape.

`CataloguePage` takes `shows`, `rule` and, where the element has props, `props`, its props in one line, and renders each `Example` in its `variants` and `states` slots under those headings, leaving out a heading whose slot is missing or renders nothing. [`reveal.astro`](sampler/src/pages/reveal.astro) is one:

```astro
---
import { Reveal } from '@metacensus/library-ui'
import Example from '../components/Example.astro'
import CataloguePage from '../layouts/CataloguePage.astro'

export const shows = ['Reveal']
export const rule = 'Reveal fades a section in … renders plainly.'
---

<CataloguePage shows={shows} rule={rule} props="as, delay (ms), children">
  <Fragment slot="variants">
    <Example id="scrolled" title="Scrolled into view">…</Example>
  </Fragment>
  <Fragment slot="states">
    <Example id="no-js" title="Without JavaScript">…</Example>
  </Fragment>
</CataloguePage>
```

`npm test` fails on a page whose file name is not its element's slug, whose `shows` or `rule` is not written as above, that shows a name another page shows or no package publishes, and on a published name no page shows.
