# Contributing

Contributions are accepted under this repository's license, and you keep your copyright.

The marks in `packages/library-ui/marks/`, and the copy of `mark.svg` in `marks/`, are not contributed to or licensed for reuse; see [TRADEMARKS.md](packages/library-ui/TRADEMARKS.md). The copy in `marks/` stays for good: every release's Organization JSON-LD names it as the logo, and a test keeps it identical to the shipped mark.

Before a pull request:

```shell
make check
```

## An element's catalogue page

Each element has one page in the sampler, `sampler/src/pages/<slug>.astro`, and adding that file is the whole edit: the sampler's home lists it with its rule. The slug is the element's published name in kebab case, its path prefix dropped and its dot folded: `DataTable` is `data-table`, `pdf/PdfReader` is `pdf-reader`, `tokens.css` is `tokens-css`.

The page exports two constants and hands both to the `CataloguePage` layout:

- `shows`, the element first, then each other export it owns, such as a helper or a constant. Every published name is on exactly one page.
- `rule`, one sentence as one string literal: when to use the element, and what to use instead.

`CataloguePage` takes `shows`, `rule` and `props`, the element's props in one line, and renders each `Example` in its `variants` and `states` slots under those headings, leaving out a heading whose slot is empty. [`reveal.astro`](sampler/src/pages/reveal.astro) is one:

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

`npm test` fails on a page whose file name is not its element's slug, or whose `rule` is not one non-empty string.
