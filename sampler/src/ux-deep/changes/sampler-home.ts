import type { Task } from '../changes'

export const task: Task = {
  issue: 792,
  name: 'The sampler home and catalogue frame',
  changes: [
    {
      id: 'home-desk-first',
      title:
        'The home opens on what library-ui is and one raised panel leading to the Review desk, with both review sheets one step below.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Make the one action that matters most the one that differs, in shape or text as well as colour.',
        },
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'Make a landing page’s primary call to action much larger than feels normal.',
        },
        {
          chapter: 'region',
          anchor: 'uniform-connectedness',
          says: 'Connect the steps of a sequence.',
        },
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'Put the most important items at the start and end of a list.',
        },
        {
          chapter: 'screen',
          anchor: 'occams-razor',
          says: 'Remove parts until removing another would lose something the person needs.',
        },
      ],
      where: ['/'],
      before:
        'A hero of the MetaCensusMark beside an h1 "Sampler", a lede naming the counts, and one default-size "Browse the elements" button; then two bordered cards, "Review desk" and "UX overhaul", each with hand-written copy, alike to every element card below.',
      after:
        'An eyebrow "MetaCensus sampler", an h1 "library-ui" in `.mc-type-display`, a one-sentence lede in `.mc-type-subheading` at 60ch, and the counts "{n} elements · {n} families · {n} pages", computed from the pages. Beside them at 64rem and up, the page’s only raised panel (`--mc-shadow-raised` on `--mc-card`): the desk’s `title` and `summary` read from `pages/app/index.astro`, its six steps as nodes on one accent line, and the page’s one `size="large"` Button, "Open the Review desk", the home’s only link to `/app/`. Below, "Review this branch": two tiles, Deep pass (tagged "This branch", "{n} changes" from `CHANGES`) and First pass ("{n} findings" from `FINDINGS`), each in its page’s own `title` and `summary`. The mark leaves the hero; the header’s lockup carries the brand.',
      breaks: [
        '`pages/ux-overhaul/index.astro` exports `title` (“First pass”) and `summary`, and its h1 reads “First pass”',
      ],
      keep: 'Keep: the reviewer’s job and the desk open the page, and no copy of the desk’s or sheets’ words lives on the home. A revert restores the old hero and cards in `pages/index.astro` and drops the two exports.',
      reach: 1,
    },
    {
      id: 'home-finder',
      title:
        'A sticky finder filters the catalogue by name, rule or family as you type, and keeps the query in the address.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show options, recent items and current values instead of asking for them from memory.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Show what is used many times a day instantly: a filter.',
        },
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'Give every empty state a call to action.',
        },
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'Every anchor target clears the sticky header.',
        },
      ],
      where: ['/?q=table', '/?q=zzz'],
      before:
        'The home listed every element with no way to search; finding one meant scrolling every card or recalling its family.',
      after:
        '`div.home-find`, sticky at the top of the catalogue: "Find an element", described by "By name or by what it is for", and a "Families" nav of each family with its count. A tile matches when every typed word is in its name, rule or family; the words are wrapped in `<mark>`, non-matching tiles and empty families take `hidden`, and family counts become match counts, a zero dimmed. A polite status says "{n} of {total} elements match" 300ms after typing stops. `/` focuses the field, Escape clears it, Enter opens the first match; the query rides in `?q=` by `replaceState`. No match shows an EmptyState, "No element matches “{q}”", whose "Clear the search" clears and focuses the field. Without JS the bar stays hidden and every tile shows. Family headings clear the bar with `scroll-margin-top`. The logic is the plain module `components/find.ts`, shared with the catalogue nav.',
      breaks: [],
      keep: 'Keep: any element is two keys away. A revert deletes `components/find.ts` and the bar, its script and its empty state from `pages/index.astro`.',
      reach: 1,
    },
    {
      id: 'home-families-as-regions',
      title:
        'Each family on the home is one surface region holding bare tiles, each rule clamped to three lines.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'Draw a background around a group where spacing alone cannot separate it, and nest regions sparingly.',
        },
        {
          chapter: 'screen',
          anchor: 'cognitive-load',
          says: 'Keep only the elements and words the task needs.',
        },
        {
          chapter: 'element',
          anchor: 'space-and-depth',
          says: 'Pad a container about twice as much on the sides as on top and bottom.',
        },
        {
          chapter: 'motion',
          anchor: 'touch-and-hover',
          says: 'Scope hover styles to fine pointers that hover.',
        },
      ],
      where: ['/#input'],
      before:
        'Each family was an h2 and its sentence over a grid of bordered `--mc-card` cards, the border turning accent on hover, every card at full rule length.',
      after:
        '`section.family` is the region: `--mc-surface`, `--mc-radius-lg`, padding `--mc-space-xl` by `--mc-space-3xl`, with its h2, sentence and "{n} elements". Tiles have no border or ground of their own: the name in the code face and accent ink over its rule, clamped to three lines with `line-clamp` (the full text stays in the DOM). Hover, under `(hover: hover) and (pointer: fine)`, and focus tint a tile `--mc-tint-purple-fill`.',
      breaks: [],
      keep: 'Keep: one boundary per family replaces a box per element. A revert restores the `.card` grid in `pages/index.astro`.',
      reach: 1,
    },
    {
      id: 'home-entrance',
      title:
        'On a session’s first load the home’s top staggers in; a reload, Back or no script shows it at once.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Stagger a group’s entrance, the whole group inside the duration budget.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Under reduced motion keep opacity fades and drop movement.',
        },
      ],
      where: ['/'],
      before: 'The home appeared in one frame.',
      after:
        'An inline head script sets `data-enter` on `<html>` when session storage holds no `sampler:entered`, then sets it. Under `[data-enter]` the eyebrow, h1, lede, counts, desk panel, sheets band (its heading with the first tile), second tile and the finder rise in on the kit’s `mc-rise-in`, `--mc-duration-enter` and `--mc-ease-out`, each `--mc-i` × `--mc-stagger-step` after the last, the families with the finder: 410ms in all. `--mc-move` and `--mc-pace` stop it as they stop the kit.',
      breaks: [],
      keep: 'Keep: the first visit reads top to bottom, and no later one waits. A revert removes the head script and the `.home-enter` rule and classes from `pages/index.astro`.',
      reach: 1,
    },
    {
      id: 'sampler-header-nav',
      title:
        'Every sampler page’s header links Elements, the Review desk, the deep pass and the first pass, the current one marked.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show options instead of asking for them from memory.',
        },
      ],
      where: ['/button/', '/ux-deep/'],
      before:
        'The header’s nav slot held a bare "Sample UI elements" span; the desk and the sheets were reachable only from the home.',
      after:
        'The slot holds the library `Nav`, labelled "Sampler sections": Elements (`/#elements`), Review desk (`/app/`), Deep pass (`/ux-deep/`), First pass (`/ux-overhaul/`). Elements is current on the home and every element page, a sheet on its own page. The home leaves the Review desk out, since its panel is the page’s one link there.',
      breaks: ['The `.sampler-title` class is gone'],
      keep: 'Keep: the desk and the sheets are one click from every page. A revert puts the span back in `layouts/Sampler.astro`.',
      reach: 1,
    },
    {
      id: 'catalogue-head-and-api',
      title:
        'An element page opens with its family, name and rule, then an API block: the import line, its props a line each, and its other exports.',
      rules: [
        {
          chapter: 'element',
          anchor: 'type',
          says: 'Set body text in the regular weight; give a heading more space above it than below.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'Set the space within a group smaller than the space between groups.',
        },
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Move complexity into the system: infer, default and compute what you can.',
        },
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Swap elements in place: one label replacing another crossfades within the same box.',
        },
      ],
      where: ['/button/', '/pdf-reader/', '/tokens-css/', '/data-table/'],
      before:
        'An h1, then the family link under it, the rule at 1.125rem, "Props:" with the whole props string as one code run, and "Also here:" with the other names.',
      after:
        '`header.catalogue-head`: the family link as eyebrow, the h1 in `.mc-type-title`, the rule in `.mc-type-subheading` at regular weight and 60ch, then `section.catalogue-api` on `--mc-surface`. Its rows: **Import**, derived from `shows` (a bare name from the root, `<entry>/<name>` from an entry the package exports, a `.css` file for its effect, a mark’s svg or an Astro component left out), with a "Copy" button whose label swaps in place to "Copied" for 1.5s with a polite status; **Props**, the `props` string split at each top-level `;` into code lines; **Also exports**, the other names as chips. A line under them counts "Variants · n" and "States · n", linking each section.',
      breaks: [
        'The page DOM moves from `main > h1 + .family` and `main > .rule` to `main > header.catalogue-head > .family + h1 + .rule`',
        '"Also here:" is the **Also exports** row; the `.props` paragraph is the **Props** row',
      ],
      keep: 'Keep: the API surface reads at a glance and no author splits their own props. A revert restores the old head in `layouts/CataloguePage.astro` and deletes `importLines` and `splitProps` from `components/catalogue.ts`.',
      reach: 1,
    },
    {
      id: 'catalogue-example-frame',
      title:
        'Each example is a surface bar over a stage on the true ground, and a page-wide ground control flips every stage between page, light and dark at once.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'Draw a border or background around a group where spacing alone cannot separate it.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Show what is used many times a day instantly.',
        },
        {
          chapter: 'motion',
          anchor: 'touch-and-hover',
          says: 'Put the hover on a parent that does not move.',
        },
        {
          chapter: 'region',
          anchor: 'text-and-tables',
          says: 'Give a heading more space above it than below.',
        },
      ],
      where: ['/button/#variants', '/tokens-css/', '/data-table/'],
      before:
        'An example was a bare `section` with an h3 link and its props as a paragraph; `main section { margin-block: 2.5rem }` reached every section on a page. A light and a dark Ground were rendered side by side where a page wanted both.',
      after:
        '`section.example`: `header.example-bar` on `--mc-surface` with the h3 link (a "#" shows on hover of the still bar), the Example’s `props` as a code caption, and a "Flip ground" button; then `div.example-stage` on `--mc-ground` with a hairline border. `wide` scrolls inside the stage and fades its end edge while more lies to the side. The page-level "Ground: Page / Light / Dark" segments, a `Choice look="segments"` of native radios rendered without hydration, set `.light` or `.dark` on every stage at once, with no transition, and persist as `sampler:ground` in local storage; each bar’s flip turns its own stage. `Ground` takes the stage’s padding and border. Sections are `section#catalogue-variants` and `#catalogue-states`, each h2 in `.mc-type-heading`, its space above twice its space below.',
      breaks: [
        'The global `main section { margin-block: 2.5rem }` is `.example { margin-block: var(--mc-space-2xl) }`',
        'An example’s h3 sits in `section.example > header.example-bar`, and its slot in `div.example-stage`',
      ],
      keep: 'Keep: a family can be walked in dark without duplicating any example. A revert restores `components/Example.astro` and `Ground.astro`, and removes the ground script from `layouts/CataloguePage.astro`.',
      reach: 1,
    },
    {
      id: 'catalogue-contents-and-pager',
      title:
        'An element page lists its own contents beside it, marking the example in view, and ends on links to the elements before and after it.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show options and current values instead of asking for them from memory.',
        },
        {
          chapter: 'flow',
          anchor: 'progressive-disclosure',
          says: 'Put the rest one labelled step behind the common path.',
        },
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'Put the most important items at the start and end of a list.',
        },
      ],
      where: ['/button/', '/data-table/'],
      before:
        'A page had no contents; it ended on its last example, with no way on but the side nav.',
      after:
        'At 64rem and up a sticky third column, `nav.catalogue-contents` "On this page", lists API, each section and each example’s title, and holds the ground control; an IntersectionObserver marks the example in view `aria-current="true"`, at once. Below 64rem it folds into a `details` "On this page" under the API block. `nav.catalogue-pager` "More elements" ends `main`: "Previous: X" and "Next: Y" in the home’s order, across family edges, each over its family’s name.',
      breaks: [],
      keep: 'Keep: a long page can be skipped through, and the next step sits at its end. A revert removes the contents, its script and the pager from `layouts/CataloguePage.astro`.',
      reach: 1,
    },
    {
      id: 'catalogue-nav-find',
      title:
        'The catalogue nav takes a find field, shows each family’s count, and marks the current page as the Rail does.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show options instead of asking for them from memory.',
        },
      ],
      where: ['/data-table/'],
      before:
        'Folded families with no counts; the current link on `--mc-surface` in accent ink; a long nav left the current link out of view.',
      after:
        'A "Find an element" field tops the nav: typing opens every family with a match and hides the links without one; Enter opens the first, `/` focuses it. Each summary carries its count through `data-count` and `::after`. The current link takes the Rail’s 3px accent bar and `--mc-tint-purple-fill`, and the nav scrolls itself, never the page, to bring it into view.',
      breaks: [],
      keep: 'Keep: the nav reads like the Rail and finds an element from any page. A revert restores `components/CatalogueNav.astro`.',
      reach: 1,
    },
    {
      id: 'sampler-css',
      title:
        'The sampler’s page helpers and frame styles live in one stylesheet, a layer above the library’s.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'occams-razor',
          says: 'Remove parts until removing another would lose something the person needs.',
        },
      ],
      where: ['/stepper/'],
      before:
        '`.row`, `.grid`, `.grid3`, `.note`, `table.sampler` and `pre.sampler` were global styles in `Example.astro`, and the body and wide-box rules global styles in `Sampler.astro`.',
      after:
        '`sampler/src/sampler.css`, imported once by `Sampler.astro`, holds them under `@layer sampler`, ordered after the library’s `mc` layer, with the example frame; body text takes `--mc-text-base` at `--mc-leading-body`. The class names are unchanged.',
      breaks: [],
      keep: 'Keep: one place styles every sampler page. A revert moves the rules back into the two components.',
      reach: 1,
    },
  ],
}
