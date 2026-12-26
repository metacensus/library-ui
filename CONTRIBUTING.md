# Contributing

Contributions are accepted under this repository's license, and you keep your copyright.

The marks in `packages/library-ui/marks/`, and the copy of `mark.svg` in `marks/`, are not contributed to or licensed for reuse; see [TRADEMARKS.md](packages/library-ui/TRADEMARKS.md). The copy in `marks/` stays for good: every release's Organization JSON-LD names it as the logo, and a test keeps it identical to the shipped mark.

Before a pull request:

```shell
make check
```

Two worktrees can run `make check` at once: the browser harness picks its own free ports. `HARNESS_PORT=<n>` pins it to `n` and the two ports after it.

## An element's catalogue page

Each element has one page in the sampler, `sampler/src/pages/<slug>.astro`, directly in `pages/`, and the sampler's home lists it with its rule. An element's family is declared once, by its line in `FAMILY_OF` in `packages/library-ui/src/families.ts`, which a newly published element of `@metacensus/library-ui` also needs; the page does not repeat it, and the sampler files the page under that family on the home page and in the catalogue's nav, and names it under the `h1`. The slug is the element's published name in kebab case: its path prefix dropped before a capital and kept before a lowercase name, each slash, dot and underscore a hyphen, and a hyphen before each word, a run of capitals counting as one: `DataTable` is `data-table`, `pdf/PdfReader` is `pdf-reader`, `tokens.css` is `tokens-css`, `PDFReader` is `pdf-reader`, `organization/organizationJsonLd` is `organization-organization-json-ld`.

The page exports two constants and hands both to the `CataloguePage` layout:

- `shows`, the element first, then each other export it owns, such as a helper or a constant, written `export const shows = ['A', 'b']`.
- `rule`, one sentence: when to use the element, and what to use instead, written `export const rule = '…'` (or `"…"`), with no type, template literal or escape.

`CataloguePage` takes `shows`, `rule` and, where the element has props, `props`, its props in one line, and renders each `Example` in its `variants` and `states` slots under those headings, leaving out a heading whose slot is missing or renders nothing. `Example` takes an `id`, a `title` and, only where the sampler spec's check that no page scrolls sideways at 375px fails, `wide`, which scrolls the example inside its own box. [`reveal.astro`](sampler/src/pages/reveal.astro) is one:

```astro
---
import { Reveal } from '@metacensus/library-ui'
import Example from '../components/Example.astro'
import CataloguePage from '../layouts/CataloguePage.astro'

export const shows = ['Reveal']
export const rule = 'Reveal fades a section in … renders plainly.'
---

<CataloguePage shows={shows} rule={rule} props="as, children">
  <Fragment slot="variants">
    <Example id="scrolled" title="Scrolled into view">…</Example>
  </Fragment>
  <Fragment slot="states">
    <Example id="no-js" title="Without JavaScript">…</Example>
  </Fragment>
</CataloguePage>
```

`pnpm test` fails on a page whose file name is not its element's slug, whose `shows` or `rule` is not written as above, that shows a name another page shows or no package publishes, on a published name no page shows, on a page whose element has no family, and on two names in `FAMILY_OF` that fold to one slug.

## Motion

An element that animates stands on the motion kit, the `motion` family and the Motion groups of `tokens.css` and `styles.css`:

- It reads the kit's tokens and classes (`--mc-ease-out`, `--mc-duration-enter`, `.mc-grow`, `Swap`), never a literal curve or duration.
- It multiplies each distance, scale offset and blur by `--mc-move` and each duration by `--mc-pace`, and has no reduced-motion block of its own: `:root.still` and the OS's reduced motion set move to 0, leaving its fades, and a key press sets pace to 0, landing it at once.
- It leaves motion out of a change that happens many times a day: a selection, a tab, a sort or filter, a menu item's focus, a tree's expand. Three selections are the exception: a check's entry, the segments' thumb and a tab bar's marker animate, as the one selection language draws them, delaying nothing, land at once after a key, and do not move under reduced motion.
- Its spec runs `stops` with `expectFadeOnly`, and `expectInstant` after a key press, from [`browser/rules/motion.ts`](browser/rules/motion.ts).
