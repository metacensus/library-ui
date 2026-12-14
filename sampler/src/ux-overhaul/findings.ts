/** The UX overhaul's review sheet: each place library-ui departed from a rule
 *  of the `ux` skill, what the change made of it, and what keeping or
 *  reverting it takes; the public API the changes add or alter; and the rules
 *  already met or not applied. */

/** Each group names the Task whose write-set held the change. */
export const GROUPS = {
  T: {
    name: 'Tokens and foundations',
    holds:
      'tokens.css, theme.css, fonts.css, and the rules in styles.css every component reads.',
  },
  C: {
    name: 'Controls and forms',
    holds:
      'Button, IconButton, CreateButton, Tooltip, the form kit, Combobox, SearchInput, SegmentedControl, ToggleGroup, ChoiceCards, RadioGroup, CheckboxGroup, KeyControl, DisplayControls.',
  },
  F: {
    name: 'Feedback, status and overlays',
    holds:
      'Notice, StatusLine, Toast, the view states, NotFound, Stepper, Meter, StatusChip, Chip, Dialog, ConfirmDialog, Drawer, Menu, Popover, Float, Reveal.',
  },
  L: {
    name: 'Chrome, layout, records, reading and charts',
    holds:
      'Header, Nav, Rail, Tabs, PageHeader, SectionShell, Footer, the site and Astro chrome, SplitView, StickyBar, Card, DescriptionList, Checklist, DataTable, Tree, Prose, PersonMark, Timeline, Attribution, CommentThread, Compare, the diffs, the evidence elements, glyphs, charts, CiteThisPage, ContributorCard.',
  },
  R: {
    name: 'Review desk',
    holds:
      'The sampler’s app in sampler/src/review-desk: its composition and copy. No consuming app sees these changes.',
  },
} as const

export type Group = keyof typeof GROUPS

/** A finding's group, from its id. */
export const groupOf = ({ id }: Pick<Finding, 'id'>) =>
  id.split('-')[0] as Group

/** The skill's chapters, each a file under its `references/`. */
export const CHAPTERS = {
  laws: 'Laws of UX',
  visual: 'Visual craft',
  persuasion: 'Persuasion',
  behaviour: 'Interaction behaviour',
  motion: 'Motion',
} as const

export type Chapter = keyof typeof CHAPTERS

const SKILL =
  'https://github.com/metacensus/skills/blob/ux-skill/skills/ux/references'

/** Where a rule is written: its chapter's file, at the heading over it. */
export const ruleHref = ({ chapter, anchor }: Rule) =>
  `${SKILL}/${chapter}.md#${anchor}`

export const prHref = (pr: number) =>
  `https://github.com/metacensus/library-ui/pull/${pr}`

export type Rule = {
  chapter: Chapter
  /** The heading's anchor in the chapter's file. */
  anchor: string
  /** The rule, quoted short. */
  says: string
}

export type Finding = {
  /** Stable once written: its group's key, then a number never reused. */
  id: `${Group}-${number}`
  /** The finding in a line. */
  title: string
  /** The components, tokens or screens it is in. */
  where: string[]
  rule: Rule
  /** Sampler paths that show it, a hash naming an example. */
  see: string[]
  /** `additive` adds a prop, export, token or class; `breaking` removes or
   *  renames one a consumer may target. */
  api: 'none' | 'additive' | 'breaking'
  /** How much the change alters what a consumer sees; for the Review desk,
   *  what a person using the desk sees. */
  impact: 'high' | 'medium' | 'low'
  outcome:
    { disposition: 'changed' } | { disposition: 'not taken'; reason: string }
  /** The pull requests that made the change. */
  pr?: number[]
  /** What was there, with its values. */
  before: string
  /** What is there now, with its values. */
  after?: string
  /** Where what landed differs from the audit's proposal, or goes past it. */
  departs?: string
  /** Why the change stays, and the commits on `ux-overhaul` reverting it
   *  takes, newest first. */
  keep?: string
}

/** The sheet, in its order: the library's changes by how much they alter
 *  what a consumer sees, most first, then the Review desk's. */
export const FINDINGS: Finding[] = [
  {
    id: 'T-01',
    title: 'Dark mode kept the brand colours at full saturation',
    where: [
      '--mc-action',
      '--mc-fill-solid',
      '--mc-fill-check',
      '--mc-action-risk',
      '--mc-ink-on-fill',
      '--mc-line-accent',
      '--mc-series-1',
      '--mc-alert-ink',
      '--mc-tint-red-ink',
      '--mc-tint-blue-ink',
      '--mc-signal',
    ],
    rule: {
      chapter: 'visual',
      anchor: 'color',
      says: 'Lower the saturation of brand colors in dark mode, and set lightness so contrast still passes.',
    },
    see: [
      '/button#variants',
      '/notice#role-alert',
      '/create-button#corner',
      '/chart-frame#forest-plot',
      '/tokens-css#scope',
    ],
    api: 'additive',
    impact: 'high',
    outcome: { disposition: 'changed' },
    pr: [653],
    before:
      'Dark read the light palette: `--mc-action` and `--mc-fill-solid` Deep Royal Purple #3b0e75 (S 79%, L 26%) on the night ground #121318, white ink on them; `--mc-fill-check` and `--mc-line-accent` Amethyst #915eda (S 63%); `--mc-action-risk` Garnet #91042a; `--mc-alert-ink`, `--mc-tint-red-ink` and `--mc-signal` Coral #ff6f5e (S 100%); `--mc-tint-blue-ink` and `--mc-series-1` Azure #3d9bd1 (S 62%).',
    after:
      'Dark only. The action, solid and check fills are **Amethyst 70% into Cloud Grey, #ab87df** (S 58%, L 70%; 6.4:1 on night), with **night #121318 ink on every fill** (4.5:1 or more, hover included); `--mc-action-risk` #dc7972. The alert ink, red tint ink and signal are Coral 70% into Slate Mist, #dc7972 (S 60%); the blue tint ink and `--mc-series-1` Azure 80% into Slate Mist, #4c99c8 (S 53%); `--mc-line-accent` Amethyst 70% into Slate Mist, #8f6dc9 (S 46%). Light is unchanged; the inverse Button keeps white on Purple through `--mc-fill-inverse` and `--mc-ink-inverse`.',
    departs:
      '`--mc-action-risk` lifts too, since the dark ink on fills covers it. `--mc-series-2` stays Amethyst (see Known issues).',
    keep: 'Keep: the primary fill was a dark purple on a dark page, and coral glared at full saturation. Revert: `git revert 00606ef`.',
  },
  {
    id: 'C-01',
    title: 'Default-size targets fell short of 44px',
    where: [
      'Button',
      'IconButton',
      'SegmentedControl',
      'ToggleGroup',
      'the form kit',
      'Combobox',
      'SearchInput',
      'KeyControl',
      'Float',
    ],
    rule: {
      chapter: 'behaviour',
      anchor: 'input',
      says: 'Every target is at least 24×24 CSS px, and 44×44 by default.',
    },
    see: [
      '/button#variants',
      '/icon-button#variants',
      '/segmented-control#uncontrolled',
      '/toggle-group#beside',
      '/input#field',
      '/combobox#field',
      '/search-input#labelled',
      '/key-control#key-control',
    ],
    api: 'none',
    impact: 'high',
    outcome: { disposition: 'changed' },
    pr: [656, 655],
    before:
      'Button 35px tall; IconButton 40×40; a segment and a toggle pill about 35px; Input, Textarea and Select about 38px; a Combobox option about 36px; KeyControl’s pill 32px; the Float button 42px; SearchInput’s clear 24×24.',
    after:
      'Default-size controls are **44px**: `.mc-button` `min-block-size: 2.75rem`, IconButton 44×44, Input, Textarea, Select, a segment, a toggle pill and a Combobox option 44px. KeyControl’s pill is 44px, its lift over the toasts 3.5rem and over the footer 3.75rem. The Float button is 2.75rem square (#655, F-04). SearchInput’s clear keeps its 24px box, its hit area 44px through an `::after` at `inset: -0.625rem`. `compact` stays at 24px or more.',
    departs:
      'KeyControl’s inline padding grows from 0.75rem to 1rem, so it stays about twice its block padding. A Menu item, a Tree row and SplitView’s divider stay as they were (see Known issues).',
    keep: 'Keep: every default control is a touch-sized target. Revert: `git revert 0598e62`.',
  },
  {
    id: 'T-04',
    title:
      'No type scale or leading: body text inherited the page’s line height',
    where: ['tokens.css', 'theme.css', 'styles.css', 'the Review desk'],
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Line height about 1.1–1.2 for a headline and about 1.5 for body.',
    },
    see: [
      '/tokens-css#type',
      '/notice#role-alert',
      '/card#plain',
      '/prose#body',
      '/dialog#cases',
    ],
    api: 'additive',
    impact: 'high',
    outcome: { disposition: 'changed' },
    pr: [653, 656, 655, 654, 659],
    before:
      'tokens.css held the face only, no scale. Sizes were set in rem, em and px, among them 0.78125rem, 0.8125rem, 0.9375rem and 12px, and line heights of 1, 1.25, 1.35, 1.375, 1.5 and 1.6 component by component. Notice, Toast, Dialog, the Card body, EmptyState, the DescriptionList and most other wrapped text set none and took the page’s `normal`, about 1.2 in Inter.',
    after:
      '**`--mc-text-xs` 0.75rem, `--mc-text-sm` 0.875rem, `--mc-text-base` 1rem, `--mc-text-lg` 1.25rem, `--mc-text-xl` 1.5rem, `--mc-leading-body` 1.5, `--mc-leading-heading` 1.2**, and their `@theme` names. Every size on the scale reads them. Wrapped text goes from `normal` to 1.5 in every component the Public API lists; Prose from 1.6 to 1.5; Chip and StatusChip from 0.8125rem to 0.75rem; Excerpt’s words from 0.9375rem to 1rem; ContributorCard’s bio from 0.78125rem to 0.75rem. The Review desk’s body is 1.5, its h3 20px (was 18.72px).',
    departs:
      'Chip and StatusChip fold down to `--mc-text-xs`, not up, to stay smaller than the text they mark. Left off the scale: PersonMark’s compact initials and the flavor sigma, sized to their marks; Prose’s `em` steps, relative to its `size`; ContributorCard’s 1.375 role and bio leading, which its fixed footprint and six-line clamp need.',
    keep: 'Keep: body text reads at 1.5 and headings at 1.2 everywhere, every size on five steps. Revert the applications `git revert d26c8b2 7ff60be b94577c a17136f`, then 35303a0 (L-06), ef9c2e9 (L-07) and df84501 (C-05), which read the tokens, then the tokens, `git revert c983312`.',
  },
  {
    id: 'F-01',
    title: 'Notice told its tones apart by colour alone',
    where: ['Notice', 'ErrorState'],
    rule: {
      chapter: 'laws',
      anchor: 'von-restorff-effect',
      says: 'Carry the difference in shape or text as well as colour.',
    },
    see: ['/notice#role-alert', '/error-state#plain', '/app/#/topics/t-1'],
    api: 'additive',
    impact: 'high',
    outcome: { disposition: 'changed' },
    pr: [655],
    before:
      'Alert, info and success were one box in three tints; only the colour, or a title the caller may leave out, said which.',
    after:
      'Each Notice **leads with its tone’s glyph**, hidden from assistive technology: `AlertIcon` for alert (and so ErrorState), the new `InfoIcon` for info, `CheckIcon` for success. Its title and words sit beside it in `.mc-notice-body`.',
    keep: 'Keep: the tone reads by shape as well as colour. Revert: `git revert e471428`.',
  },
  {
    id: 'L-01',
    title: 'EntityRef and Backlinks drew links in the browser’s blue',
    where: ['EntityRef', 'Backlinks', 'DataTable'],
    rule: {
      chapter: 'laws',
      anchor: 'law-of-similarity',
      says: 'Give things that behave alike one look.',
    },
    see: ['/entity-ref#paper', '/backlinks#cited', '/app/#/topics'],
    api: 'additive',
    impact: 'high',
    outcome: { disposition: 'changed' },
    pr: [654],
    before:
      'Neither set a link colour, so their links took the user agent’s (#0000ee, purple once visited), unreadable on the dark ground; Backlinks’ rows inherited the text colour. Prose, PageHeader’s crumbs and KeyControl drew theirs in `--mc-ink-accent`.',
    after:
      'EntityRef (new class `mc-entity-ref`) and Backlinks’ rows draw links in **`--mc-ink-accent`, underlined at `max(1px, 0.08em)`, offset `0.2em`**, focus ring 2px at 2px, as Prose does; Backlinks’ dashed and dotted states stay.',
    departs:
      'Beyond the finding, under its rule: a plain `<a>` in a DataTable cell is drawn the same, while a Button link in a cell keeps its look. The EntityRef sampler page gains the space Astro dropped before each EntityRef.',
    keep: 'Keep: a link reads as a link in both schemes. Revert: `git revert d05238b e7d981c`.',
  },
  {
    id: 'L-04',
    title: 'Containers padded evenly on every side',
    where: ['Card', 'Tabs', 'Dialog', 'Drawer', 'Popover', 'Notice'],
    rule: {
      chapter: 'visual',
      anchor: 'space-and-depth',
      says: 'Pad a control or container about twice as much on the sides as on the top and bottom.',
    },
    see: [
      '/card#plain',
      '/card#collapsible',
      '/tabs#panels',
      '/dialog#cases',
      '/drawer#sides',
      '/popover#about',
    ],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [654, 655],
    before:
      'The Card box, a folded Card’s head, the tab panel, Dialog and the Drawer’s panel padded `1rem` all round, a folded Card’s body `0 1rem 1rem`; Popover’s panel and Notice `0.75rem 1rem`.',
    after:
      '**`1rem 1.5rem`**, a folded Card’s body `0 1.5rem 1rem`; Popover’s panel and Notice **`0.75rem 1.25rem`**.',
    departs:
      'Card and Tabs landed in #654; Dialog, Drawer, Popover and Notice in #655, whose write-set held them.',
    keep: 'Keep: containers pad their sides about twice their top. Revert: `git revert a97ea6e 73fd8ef`.',
  },
  {
    id: 'L-02',
    title: 'DataTable’s filter had no visible label',
    where: ['DataTable'],
    rule: {
      chapter: 'visual',
      anchor: 'controls-and-copy',
      says: 'Put a field’s label above it.',
    },
    see: ['/data-table#static', '/app/#/topics'],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [654],
    before:
      'The toolbar’s SearchInput was named by `aria-label` alone (“Filter rows” unless `filterLabel` was set): a sighted reader saw an empty box.',
    after:
      '**`filterLabel`** (default “Filter rows”) **shows as the box’s label above it**; the toolbar aligns its items to the end, so Columns lines up with the box.',
    keep: 'Keep: the filter says what it filters. Revert: `git revert c618d24`.',
  },
  {
    id: 'F-03',
    title: 'EmptyState and NotFound centred their paragraphs',
    where: ['EmptyState', 'NotFound'],
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Left-align any paragraph longer than two lines.',
    },
    see: [
      '/empty-state#plain',
      '/not-found#plain',
      '/app/#/topics/t-1/evidence',
    ],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [655],
    before:
      '`.mc-empty` and `.mc-not-found` `text-align: center`, NotFound’s actions centred; at 375px an empty state’s sentence ran to three or more centred lines. EmptyState padded `2rem 1rem`.',
    after:
      'Both **start at the start edge**, their actions too; EmptyState pads `1.5rem 2rem`.',
    keep: 'Keep: an empty state reads as a paragraph. Revert: `git revert 0b8a6d8`.',
  },
  {
    id: 'C-02',
    title: 'A press showed nothing until its result did',
    where: [
      'Button',
      'IconButton',
      'CreateButton',
      'ToggleGroup',
      'SegmentedControl',
    ],
    rule: {
      chapter: 'motion',
      anchor: 'touch-and-hover',
      says: 'Scale a pressed button to 0.97 on :active, over about 100–150 ms.',
    },
    see: [
      '/button#variants',
      '/create-button#corner',
      '/toggle-group#beside',
      '/segmented-control#uncontrolled',
    ],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [656],
    before: 'No `:active` rule: a press changed nothing on the control.',
    after:
      '**`scale: 0.97` on `:active`**, over `--mc-duration-press` on `--mc-ease-out`, on Button (so IconButton), CreateButton, a toggle pill and a segment; none when disabled, under `.still`, or under reduced motion unless `.full`.',
    departs:
      'A trigger carrying `aria-expanded` (Menu’s, Popover’s) does not scale, since its panel is placed from its box.',
    keep: 'Keep: a press answers at once, before its result. Revert: `git revert 420b763`.',
  },
  {
    id: 'L-05',
    title: 'Each row of a Timeline or CommentThread bolded its actor',
    where: ['Timeline', 'CommentThread', 'Attribution'],
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Bold one or two things per view.',
    },
    see: [
      '/timeline#people-and-tools',
      '/comment-thread#open',
      '/attribution#tool-value',
    ],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [654],
    before:
      '`.mc-actor-name` 600 on every entry and `.mc-attribution-value` on every step: a ten-entry history carried ten bolds.',
    after:
      'Both **500**; `.mc-excerpt-quote` stays 600, the one quote an Excerpt is about.',
    keep: 'Keep: bold is left for what the reader finds first. Revert: `git revert b94466c`.',
  },
  {
    id: 'C-03',
    title: 'ChoiceCards bolded every card’s label',
    where: ['ChoiceCards'],
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Bold one or two things per view.',
    },
    see: ['/choice-cards#plain', '/app/#/topics/t-1/votes'],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [656],
    before:
      '`.mc-choice-card-label` 700 on every card: three cards carried three bolds before any was chosen.',
    after:
      '**500**, the kit’s other labels’ weight; the chosen card stays marked by its fill and 3px outline.',
    keep: 'Keep: the chosen card, not every card, stands out. Revert: `git revert 8904658`.',
  },
  {
    id: 'F-02',
    title: 'Reveal ran 600ms on a keyword curve',
    where: ['Reveal'],
    rule: {
      chapter: 'motion',
      anchor: 'timing-and-easing',
      says: 'About 150–250 ms is a sound default for UI, under about 300 ms for nearly all of it.',
    },
    see: ['/reveal#scrolled', '/reveal#staggered'],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [655],
    before:
      '`opacity` and `translateY(1rem)` over 600ms `ease-out`; the catalogue’s row staggered 0/120/240ms.',
    after:
      '**`--mc-duration` (200ms) on `--mc-ease-out`**; the row staggers 0/40/80ms.',
    keep: 'Keep: a reveal finishes inside the UI budget. Revert: `git revert 3b31143`.',
  },
  {
    id: 'C-06',
    title: 'Inputs padded 1.5× on the sides',
    where: ['Input', 'Select', 'Textarea', 'Combobox', 'SearchInput'],
    rule: {
      chapter: 'visual',
      anchor: 'space-and-depth',
      says: 'Pad a control about twice as much on the sides as on the top and bottom.',
    },
    see: ['/input#field', '/select#field', '/combobox#field'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [656],
    before: '`.mc-control` padded `0.5rem 0.75rem`.',
    after: '**`0.5rem 1rem`**, as Button pads.',
    keep: 'Keep: a field pads like a button. Revert: `git revert ccf7ba1`.',
  },
  {
    id: 'L-08',
    title: 'A title and its status chip aligned on their centres',
    where: ['PageHeader', 'Card', 'StatusChip'],
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Align text of mixed sizes on a shared baseline, never on their centers.',
    },
    see: ['/page-header#status', '/card#plain', '/status-chip#beside-chip'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [654, 655],
    before:
      'PageHeader’s title row `align-items: center` (a 1.5rem heading beside a 0.8125rem chip); the Card head `start`; StatusChip `center`, which took its baseline from its glyph’s bottom edge, about 2px below the title’s.',
    after:
      'PageHeader’s title row (from 36rem) and the Card head **`align-items: baseline`**; StatusChip `baseline`, its glyph `align-self: center`, so its words give it its baseline.',
    departs: 'StatusChip’s half landed in #655, whose write-set held it.',
    keep: 'Keep: a title and its status share a line. Revert: `git revert 5867de7 fbf25cf`.',
  },
  {
    id: 'L-07',
    title: 'Headings were set looser than a headline’s 1.1–1.2',
    where: ['Prose', 'Card', 'Compare'],
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Set headlines tighter than body text.',
    },
    see: ['/prose#body', '/card#plain', '/compare#reviewers'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [654],
    before:
      'Prose `h2`–`h4` at 1.25; the Card title and the Compare label 1.35.',
    after: '**`--mc-leading-heading`, 1.2.**',
    keep: 'Keep: headings hold together as one block. Revert: `git revert ef9c2e9`.',
  },
  {
    id: 'T-06',
    title: 'The red pair spanned two hues',
    where: ['--mc-tint-red-fill', '--mc-alert-fill'],
    rule: {
      chapter: 'visual',
      anchor: 'color',
      says: 'Keep one hue across every shade of a color.',
    },
    see: ['/notice#role-alert', '/chip#families', '/status-chip#beside-chip'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [653],
    before:
      'Light filled with Coral Wash #ffe5e2 (hue 6°) under Deep Garnet #91042a ink and border (hue 344°), in Notice, Chip, StatusChip, the diffs and every problem tone.',
    after:
      'Light fills with **Garnet 12% into white, #f2e1e5** (hue 346°), the ink’s hue; 7.4:1 under it. Coral and Coral Wash stay named and unchanged.',
    keep: 'Keep: fill and ink read as one red. Revert: `git revert 24ccf8d`.',
  },
  {
    id: 'T-05',
    title: 'Hover styles applied on touch, where a tap left them stuck',
    where: ['styles.css'],
    rule: {
      chapter: 'motion',
      anchor: 'touch-and-hover',
      says: 'Scope hover styles to @media (hover: hover) and (pointer: fine).',
    },
    see: ['/button#variants', '/toggle-group#beside', '/data-table#static'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [653],
    before:
      '29 `:hover` rules unscoped: a tap left a fill, colour or underline until the next tap elsewhere.',
    after:
      'Each **inside `@media (hover: hover) and (pointer: fine)`**; the focus, pressed and current-page halves of shared rules stay unscoped.',
    departs:
      'The audit named the `[data-hovered]` rules too; they stay as they are, since React Aria never sets it on a tap.',
    keep: 'Keep: a tapped control does not stay looking hovered. Revert: `git revert 7e8c138`.',
  },
  {
    id: 'F-04',
    title: 'Float animated its width and rows, and closed on ease-in',
    where: ['Float', 'DisplayControls', 'CiteThisPage'],
    rule: {
      chapter: 'motion',
      anchor: 'finishing-touches',
      says: 'Animate transform and opacity only.',
    },
    see: ['/display-controls#DisplayControls', '/cite-this-page#CiteThisPage'],
    api: 'additive',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [655],
    before:
      '`.mc-float` transitioned `width` and `grid-template-rows`, laying the page out each frame: 200ms `--mc-ease-out` open, 150ms `ease-in` close; nothing under reduced motion.',
    after:
      'The button stays 2.75rem; the panel is laid out at its open size above it, its surface (`::before`) reaching behind the button, and **grows from the button’s centre by `clip-path: circle()` and opacity**: `--mc-duration` open, `--mc-duration-exit` close, both on `--mc-ease-out`. Under reduced motion it fades in place.',
    departs:
      'A circle from the button’s centre, not an inset from its corner, so one rule serves a float at either corner; the new `--mc-float-x` places it. CiteThisPage’s panel anchors through `--mc-float-x` and `inset-inline`.',
    keep: 'Keep: the reveal moves paint, not layout, and grows from the control that opened it. Revert: `git revert db02b7e`.',
  },
  {
    id: 'F-06',
    title: 'The Drawer closed on ease-in',
    where: ['Drawer'],
    rule: {
      chapter: 'motion',
      anchor: 'timing-and-easing',
      says: 'Ease out for enter and exit.',
    },
    see: ['/drawer#sides'],
    api: 'additive',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [655],
    before:
      'Exit played the enter keyframes in reverse at 150ms `ease-in`, for the panel and its scrim.',
    after:
      'Its own keyframes, `mc-drawer-out` and `mc-fade-out`, forward **at `--mc-duration-exit` on `--mc-ease-out`**; under reduced motion the panel fades out through `mc-vanish`.',
    keep: 'Keep: the Drawer is quick from its first frame out. Revert: `git revert 985724a`.',
  },
  {
    id: 'F-05',
    title: 'Toast stayed 6 seconds whatever it said',
    where: ['ToastProvider'],
    rule: {
      chapter: 'behaviour',
      anchor: 'waiting-and-failing',
      says: 'A toast stays about 1 second per 3 words, never under 4 seconds.',
    },
    see: ['/toast-provider#tones'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [655],
    before: '`LIFE = 6000` for every toast without an action.',
    after:
      '**A second per three words of its title and body, at least 4000ms**; the pauses stay.',
    keep: 'Keep: a short toast leaves sooner, a long one stays to be read. Revert: `git revert 4cb9276`.',
  },
  {
    id: 'T-02',
    title:
      'No motion tokens: each transition picked its own duration and curve',
    where: ['tokens.css', 'theme.css', 'styles.css'],
    rule: {
      chapter: 'motion',
      anchor: 'timing-and-easing',
      says: 'Tune custom curves and keep them as tokens.',
    },
    see: ['/tokens-css#motion', '/drawer#sides', '/card#collapsible'],
    api: 'additive',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [653],
    before:
      'Durations written in place: 120ms (choice input), 150ms (Card’s marker, the Drawer and Float exits), 200ms (Drawer, Float, CommentThread), 600ms (Reveal); curves the keywords `ease-out`, `ease-in` and the default `ease`.',
    after:
      '**`--mc-ease-out` `cubic-bezier(0.23, 1, 0.32, 1)`, `--mc-ease-in-out` `cubic-bezier(0.77, 0, 0.175, 1)`, `--mc-duration-press` 120ms, `--mc-duration` 200ms, `--mc-duration-exit` 150ms.** The choice input (press, on ease-out), Card’s marker (150ms `ease` → 200ms ease-in-out), CommentThread’s ring (200ms `ease` → ease-out), the Drawer and Float read them; Reveal, the exits and the press take them in F-02, F-04, F-06 and C-02.',
    departs:
      'Tailwind 4 has no duration namespace, so the durations have no `@theme` name: write `duration-(--mc-duration)`. The spinner (1s linear) and loading pulse (1.5s) are loops, not transitions, and stay.',
    keep: 'Keep: every transition moves alike, and a retune is one line. Revert 985724a (F-06), db02b7e (F-04), 3b31143 (F-02) and 420b763 (C-02), which read the tokens, then `git revert 33f2392`.',
  },
  {
    id: 'T-03',
    title:
      'Reduced motion dropped the fades with the movement, and needed the script',
    where: [
      ':root.still',
      'Reveal',
      'Drawer',
      'Card',
      'CommentThread',
      'the choice input',
      'StatusLine',
      'LoadingState',
    ],
    rule: {
      chapter: 'motion',
      anchor: 'when-to-animate',
      says: 'Under prefers-reduced-motion: reduce, keep opacity fades and drop movement.',
    },
    see: [
      '/reveal#scrolled',
      '/drawer#sides',
      '/display-choices#DisplayChoices',
    ],
    api: 'additive',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [653],
    before:
      '`:root.still` set `animation: none` or `transition: none`: a Reveal appeared at once, the Drawer’s scrim snapped in. Only the choice input and Float also read `prefers-reduced-motion: reduce`; every other rule waited for `displayScript` to set `.still`.',
    after:
      'Each rule reads **`:root.still` and `prefers-reduced-motion: reduce`** (unless `:root.full`). Reveal fades without lifting; the Drawer’s panel fades in place (`mc-appear`), its scrim keeps its fade; the choice input’s tick appears at once, its fill keeps its fade; the spinner, loading pulse, Card’s marker and CommentThread honour both.',
    departs:
      'Beyond the finding: `displayScript` and `useStill` put `full` on `<html>` when the viewer runs animations against the OS, so the media query does not override that choice.',
    keep: 'Keep: a reader who asks for less motion still sees each change of state, with or without the script. Revert 985724a (F-06), db02b7e (F-04) and 420b763 (C-02), which read `.full`, then `git revert 81181d2`.',
  },
  {
    id: 'L-06',
    title: 'The section bar hid the heading an anchor scrolled to',
    where: ['.mc-section-bar', 'Header'],
    rule: {
      chapter: 'behaviour',
      anchor: 'loading',
      says: 'Every anchor target clears the sticky header.',
    },
    see: ['/site-header#astro'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [654],
    before:
      'The section bar sticks at `top: 0`, and nothing set `scroll-padding` or `scroll-margin` for it: a `#` link’s heading landed under it.',
    after:
      '**`:root:has(.mc-section-bar) { scroll-padding-block-start: calc(var(--mc-text-sm) * var(--mc-leading-body) + 1.25rem + 1px + 0.25rem) }`**, 0 while focus is in the bar, as StickyBar’s; the bar sets its own `line-height: var(--mc-leading-body)`, so its height is known.',
    keep: 'Keep: following a link lands with its heading in view. Revert: `git revert 35303a0`.',
  },
  {
    id: 'L-03',
    title: 'DataTable set numbers left-aligned in proportional digits',
    where: ['DataTable', 'DataTableColumn'],
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Set numbers in tables with tabular numerals and right-align them.',
    },
    see: ['/data-table#static', '/app/#/topics'],
    api: 'additive',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [654],
    before:
      'Every `th` and `td` `text-align: start`, with no `font-variant-numeric`; a column could not say it holds numbers.',
    after:
      '**`DataTableColumn.numeric`**: that column’s header, header button and cells are `text-align: end; font-variant-numeric: tabular-nums` (class `mc-data-table-numeric`); a sortable numeric header’s arrow sits in the end padding, so the header ends where the digits do.',
    keep: 'Keep: additive; a table changes only where a column sets it. Revert 532e038 (R-10), which sets it, then `git revert 58d9d20`.',
  },
  {
    id: 'C-04',
    title: 'The form kit left the space between fields to each form',
    where: ['Field', 'the form kit'],
    rule: {
      chapter: 'laws',
      anchor: 'law-of-proximity',
      says: 'Set the space within a group smaller than the space between groups.',
    },
    see: ['/field#form', '/app/#/people'],
    api: 'additive',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [656],
    before:
      'A Field spaced its label, description and control 0.375rem apart and nothing outside it; a form stacking Fields without a gap set each label as close to the control above as to its own.',
    after:
      '**`.mc-form`**: a grid at `gap: 1rem`; **`.mc-form-actions`**: its last row, flex at `gap: 0.5rem`. The field pages use it.',
    keep: 'Keep: additive; the space between Fields is always the larger. Revert 0b6621e (R-01), whose forms use it, then `git revert caa9c57`.',
  },
  {
    id: 'C-05',
    title: 'No size for a landing page’s call to action',
    where: ['Button'],
    rule: {
      chapter: 'visual',
      anchor: 'controls-and-copy',
      says: 'Make a landing page’s primary call to action much larger than feels normal.',
    },
    see: ['/button#large'],
    api: 'additive',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [656],
    before:
      'Button had `default` and `compact`; a site’s hero action could be no larger than every other button.',
    after:
      '**`size="large"`** (class `mc-button-large`): `min-block-size: 4rem` (64px), padding `1rem 2rem`, `font-size: var(--mc-text-lg)` (20px).',
    departs:
      'The audit proposed 3.5rem at 1.125rem against a 35px default; C-01 raised the default to 44px, so about 1.5× is 4rem, and 1.25rem is the scale’s step.',
    keep: 'Keep: additive; nothing renders large unless a caller asks. Revert: `git revert df84501`.',
  },
  {
    id: 'F-07',
    title: 'Toast’s failed tone read as the place for an error',
    where: ['ToastProvider', 'useToast'],
    rule: {
      chapter: 'behaviour',
      anchor: 'waiting-and-failing',
      says: 'An error that needs action is never a toast.',
    },
    see: ['/toast-provider#tones'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [655],
    before:
      '`tone: "failed"` sat beside `done` and `info` with nothing saying when it fits; the catalogue’s failed toast was an export failure saying what to try.',
    after:
      '`ToastInput.tone`’s comment and the README: **`failed` is for a failure that needs nothing more**; one that needs action is an ErrorState or alert Notice beside what it concerns. The catalogue’s failed toast is “Draft not synced”.',
    keep: 'Keep: guidance; no toast renders differently. Revert: `git revert 148594c`.',
  },
  {
    id: 'F-08',
    title: 'EmptyState’s action read as optional',
    where: ['EmptyState'],
    rule: {
      chapter: 'visual',
      anchor: 'controls-and-copy',
      says: 'Give every empty state a call to action.',
    },
    see: ['/empty-state#action', '/empty-state#plain'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [655],
    before:
      '`action` was “the view’s next step, usually a Button”, and the catalogue’s first example had none.',
    after:
      '`action` is **“the one step that fills the view”**, given wherever such a step exists; the catalogue leads with the action example.',
    keep: 'Keep: guidance; no empty state renders differently. Revert: `git revert 654f66e`.',
  },
  {
    id: 'R-01',
    title: 'The invite form stacked its fields with no space between them',
    where: ['InviteDialog', 'Revise', 'OpenThread', 'ExtractForm'],
    rule: {
      chapter: 'laws',
      anchor: 'law-of-proximity',
      says: 'A label sits closer to its own field than to the one above.',
    },
    see: [
      '/app/#/people',
      '/app/#/topics/t-1/protocol',
      '/app/#/topics/t-1/history',
      '/app/#/topics/t-1/papers/pa-1',
    ],
    api: 'none',
    impact: 'high',
    outcome: { disposition: 'changed' },
    pr: [659],
    before:
      'The invite form had no layout: each label 6px over its own control and flush under the field above, so “Email” read as the Name field’s caption. Revise and Open a thread set their own 1rem grids, the extraction form a 0.75rem one.',
    after:
      'Every desk form is **`.mc-form`** (C-04): Fields 16px apart, 6px label to control, the action row `.mc-form-actions` at the end; the invite form’s topic Chips sit inside their Field, 6px under the picker.',
    departs:
      'Beyond the finding: the desk’s other forms take `.mc-form` too, the extraction form going from 0.75rem to 1rem.',
    keep: 'Keep: each label binds to its own field. Revert: `git revert 0b6621e`.',
  },
  {
    id: 'R-02',
    title: 'A reversible vote asked to be confirmed',
    where: ['Votes'],
    rule: {
      chapter: 'laws',
      anchor: 'teslers-law',
      says: 'Move complexity into the system.',
    },
    see: ['/app/#/topics/t-1/votes'],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [659],
    before:
      'Choosing a card opened a “Cast vote” ConfirmDialog whose own text said the vote could be changed while voting is open.',
    after:
      '**The vote records on the choice**: the card stays checked until it settles, then shows the stored vote; a failure unchecks it and the StatusLine offers Try again.',
    keep: 'Keep: a step that can be taken back takes one press. Revert: `git revert 82359d2 e458c04`.',
  },
  {
    id: 'R-03',
    title: 'Screen headings had as much space below as above',
    where: ['Screen', 'Votes', 'Summary', 'Evidence'],
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Give a heading more space above it than below, about twice.',
    },
    see: ['/app/#/topics/t-1/votes', '/app/#/topics/t-1'],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [659],
    before:
      'A screen’s `h2` (“Your vote”, “Tally”, “Next step”, “State”) sat 36px under the section before and 36px over its own.',
    after:
      '**`.review-desk-screen > h2 { margin: 1rem 0 0 }`**: 32px above, 16px below.',
    departs:
      'The audit proposed `margin: 1rem 0`, which adds to the screen’s 1rem gap on both sides (32/32).',
    keep: 'Keep: each heading binds to the section it opens. Revert: `git revert 2244efc`.',
  },
  {
    id: 'R-04',
    title: 'Generic button labels',
    where: ['Settings', 'InviteDialog', 'TopicPage'],
    rule: {
      chapter: 'visual',
      anchor: 'controls-and-copy',
      says: 'Label every button with what it does.',
    },
    see: ['/app/#/settings', '/app/#/people', '/app/#/topics/t-1'],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [659],
    before: '“Save”, “Invite” / “Inviting”, “Report” and “Audit”.',
    after:
      '**“Save notifications”, “Send invite” / “Sending invite”, “Read the report” and “Audit the claims”.**',
    keep: 'Keep: each button says what it does. Revert: `git revert 32745e9`.',
  },
  {
    id: 'R-05',
    title: 'For was purple on its card and blue on its chip',
    where: ['Votes'],
    rule: {
      chapter: 'laws',
      anchor: 'law-of-similarity',
      says: 'Give things that behave alike one look.',
    },
    see: ['/app/#/topics/t-1/votes'],
    api: 'none',
    impact: 'medium',
    outcome: { disposition: 'changed' },
    pr: [659],
    before:
      'The For card and its Meter read the positive tone (purple); each voter’s “for” Chip was `blue`.',
    after: 'The “for” Chip is **`purple`**, the positive tone’s family.',
    keep: 'Keep: For is one colour in all three places. Revert: `git revert 883b9af`.',
  },
  {
    id: 'R-06',
    title: 'Empty states with no step to take',
    where: ['Evidence', 'Votes'],
    rule: {
      chapter: 'visual',
      anchor: 'controls-and-copy',
      says: 'Give every empty state a call to action.',
    },
    see: ['/app/#/topics/t-6/evidence', '/app/#/topics/t-2/votes'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [659],
    before:
      'Evidence’s “Nothing to compare yet” had no action; the tally’s “No votes have been cast yet.” had no title.',
    after:
      'Evidence’s offers a primary Button **“Open <cite>”** to the first unplotted paper; the tally’s is titled “No votes yet” and, while voting is open, says “Choose For, Against or Abstain above to cast the first.”',
    departs:
      'The audit proposed “Open the papers”; the button opens one paper, so it names it.',
    keep: 'Keep: each empty view offers the step that fills it. Revert: `git revert 2d7b0bd`.',
  },
  {
    id: 'R-07',
    title: 'Fields were first checked on submit, never on leaving them',
    where: ['InviteDialog', 'ExtractForm', 'Revise', 'OpenThread'],
    rule: {
      chapter: 'behaviour',
      anchor: 'input',
      says: 'A field validates when it loses focus, and again on submit.',
    },
    see: [
      '/app/#/people',
      '/app/#/topics/t-1/history',
      '/app/#/topics/t-1/protocol',
      '/app/#/topics/t-1/papers/pa-1',
    ],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [659],
    before: 'Each `useForm` took react-hook-form’s default `mode: "onSubmit"`.',
    after:
      'The desk’s **`useDeskForm`** (`sampler/src/review-desk/form.ts`): `mode` and `reValidateMode` `"onBlur"`, and a change handler that re-checks a field only while it is invalid; on the invite, revise, open-thread and extraction forms.',
    departs:
      'The audit proposed `mode: "onTouched"`, which re-checks a touched valid field on every keystroke, so a valid email being edited showed an error mid-word.',
    keep: 'Keep: a field is checked when left, and clears as soon as it is fixed. Revert: `git revert 10b9ffb 3389c81`.',
  },
  {
    id: 'R-08',
    title: 'A failed extraction offered no retry',
    where: ['ExtractForm'],
    rule: {
      chapter: 'behaviour',
      anchor: 'waiting-and-failing',
      says: 'Every request has an error state with a retry.',
    },
    see: ['/app/#/topics/t-1/papers/pa-1'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [659],
    before:
      'The ErrorState under the form named the failure, with no `onRetry`.',
    after:
      '**`onRetry` sends the failed reading again**; on success the form empties as a first send’s does.',
    keep: 'Keep: a failure offers its way out. Revert: `git revert 0f8c2ae`.',
  },
  {
    id: 'R-09',
    title: 'A vote was announced twice',
    where: ['Votes'],
    rule: {
      chapter: 'laws',
      anchor: 'cognitive-load',
      says: 'Keep only the elements, choices and words the task needs.',
    },
    see: ['/app/#/topics/t-1/votes'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [659],
    before:
      'A recorded vote raised a “Vote recorded” toast while the StatusLine beside the cards said “You voted for.”',
    after: 'The **StatusLine alone** says it.',
    keep: 'Keep: one place says it. Revert: `git revert 455a988`.',
  },
  {
    id: 'R-10',
    title: 'Topics set its paper counts as text',
    where: ['Topics'],
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Set numbers in tables with tabular numerals and right-align them.',
    },
    see: ['/app/#/topics'],
    api: 'none',
    impact: 'low',
    outcome: { disposition: 'changed' },
    pr: [659],
    before: 'The Papers column was left-aligned in proportional digits.',
    after: 'It is **`numeric`** (L-03): end-aligned, in tabular numerals.',
    keep: 'Keep: the counts line up down the column. Revert: `git revert 532e038`.',
  },
]

/** A prop, export, token, CSS custom property or class the overhaul added
 *  (`additive`) or whose value or behaviour it changed (`changed default`).
 *  None is removed or renamed. */
export type ApiChange = {
  /** The component, an export of the package's root; or the stylesheet,
   *  for a token or a rule no one component owns. */
  component: string
  name: string
  change: 'additive' | 'changed default'
  what: string
  pr: number
}

const leading = (component: string, name: string, pr: number): ApiChange => ({
  component,
  name,
  change: 'changed default',
  what: 'Wrapped text at `--mc-leading-body`, 1.5 (was `normal`, about 1.2).',
  pr,
})

/** In the order the sheet lists them: the stylesheets, then each component. */
export const PUBLIC_API: ApiChange[] = [
  ...(
    [
      [
        '--mc-fill-inverse',
        'White, the inverse Button’s fill in both schemes.',
      ],
      [
        '--mc-ink-inverse',
        'Purple bold, the inverse Button’s ink in both schemes.',
      ],
      ['--mc-ease-out', '`cubic-bezier(0.23, 1, 0.32, 1)`: enter and leave.'],
      [
        '--mc-ease-in-out',
        '`cubic-bezier(0.77, 0, 0.175, 1)`: move what is on screen.',
      ],
      ['--mc-duration-press', '120ms: a press, and a control’s own state.'],
      ['--mc-duration', '200ms.'],
      ['--mc-duration-exit', '150ms.'],
      ['--mc-text-xs', '0.75rem.'],
      ['--mc-text-sm', '0.875rem.'],
      ['--mc-text-base', '1rem.'],
      ['--mc-text-lg', '1.25rem.'],
      ['--mc-text-xl', '1.5rem.'],
      ['--mc-leading-body', '1.5.'],
      ['--mc-leading-heading', '1.2.'],
    ] as const
  ).map(([name, what]): ApiChange => ({
    component: 'tokens.css',
    name,
    change: 'additive',
    what,
    pr: 653,
  })),
  ...(
    [
      ['--mc-action', 'Dark #3b0e75 → Amethyst 70% into Cloud Grey, #ab87df.'],
      ['--mc-fill-solid', 'Reads `--mc-action`: dark #3b0e75 → #ab87df.'],
      ['--mc-fill-check', 'Reads `--mc-action`: dark #915eda → #ab87df.'],
      ['--mc-action-risk', 'Dark #91042a → `--mc-tint-red-ink`, #dc7972.'],
      ['--mc-ink-on-fill', 'Dark white → night #121318.'],
      [
        '--mc-line-accent',
        'Dark #915eda → Amethyst 70% into Slate Mist, #8f6dc9.',
      ],
      ['--mc-alert-ink', 'Reads `--mc-tint-red-ink`: dark #ff6f5e → #dc7972.'],
      ['--mc-signal', 'Dark #ff6f5e → `--mc-tint-red-ink`, #dc7972.'],
      [
        '--mc-tint-red-ink',
        'Dark #ff6f5e → Coral 70% into Slate Mist, #dc7972.',
      ],
      [
        '--mc-tint-blue-ink',
        'Dark #3d9bd1 → Azure 80% into Slate Mist, #4c99c8.',
      ],
      ['--mc-series-1', 'Dark #3d9bd1 → Azure 80% into Slate Mist, #4c99c8.'],
      ['--mc-tint-red-fill', 'Light #ffe5e2 → Garnet 12% into white, #f2e1e5.'],
      ['--mc-alert-fill', 'Light #ffe5e2 → Garnet 12% into white, #f2e1e5.'],
    ] as const
  ).map(([name, what]): ApiChange => ({
    component: 'tokens.css',
    name,
    change: 'changed default',
    what,
    pr: 653,
  })),
  ...[
    '--color-mc-fill-inverse',
    '--color-mc-ink-inverse',
    '--ease-mc-out',
    '--ease-mc-in-out',
    '--text-mc-xs',
    '--text-mc-sm',
    '--text-mc-base',
    '--text-mc-lg',
    '--text-mc-xl',
    '--leading-mc-body',
    '--leading-mc-heading',
  ].map((name): ApiChange => ({
    component: 'theme.css',
    name,
    change: 'additive',
    what: 'The `@theme` name of its `--mc-` token.',
    pr: 653,
  })),
  {
    component: 'styles.css',
    name: ':hover',
    change: 'changed default',
    what: 'Every `:hover` rule applies only under `@media (hover: hover) and (pointer: fine)`.',
    pr: 653,
  },
  {
    component: 'styles.css',
    name: '@keyframes mc-appear',
    change: 'additive',
    what: 'A fade in place, for reduced motion.',
    pr: 653,
  },
  {
    component: 'styles.css',
    name: '.mc-section-bar',
    change: 'changed default',
    what: 'Sets `line-height: var(--mc-leading-body)` and, while on the page, the root’s `scroll-padding-block-start`, 0 while focus is in the bar.',
    pr: 654,
  },
  {
    component: 'displayScript, useStill',
    name: ':root.full',
    change: 'additive',
    what: 'Set on `<html>` when the viewer runs animations against the OS’s reduced motion; styles.css reads `:root:not(.full)` under the media query, which every motion rule now reads beside `.still`.',
    pr: 653,
  },
  {
    component: 'Button',
    name: 'size',
    change: 'additive',
    what: 'Adds `"large"`: `min-block-size: 4rem`, padding `1rem 2rem`, `--mc-text-lg`.',
    pr: 656,
  },
  {
    component: 'Button',
    name: '.mc-button-large',
    change: 'additive',
    what: 'The class `size="large"` sets.',
    pr: 656,
  },
  {
    component: 'Button',
    name: '.mc-button',
    change: 'changed default',
    what: '`box-sizing: border-box`, `min-block-size: 2.75rem` (was 35px tall); a press scales to 0.97.',
    pr: 656,
  },
  {
    component: 'Button',
    name: 'variant="inverse"',
    change: 'changed default',
    what: 'Reads `--mc-fill-inverse` and `--mc-ink-inverse` in place of `--mc-ink-on-fill` and `--mc-action`; the same colours.',
    pr: 653,
  },
  {
    component: 'IconButton',
    name: '.mc-icon-button',
    change: 'changed default',
    what: 'Square 2.5rem → 2.75rem; a press scales to 0.97.',
    pr: 656,
  },
  {
    component: 'CreateButton',
    name: '.mc-create-button',
    change: 'changed default',
    what: 'A press scales to 0.97.',
    pr: 656,
  },
  {
    component: 'Field',
    name: '.mc-form',
    change: 'additive',
    what: 'A form: a grid at `gap: 1rem`.',
    pr: 656,
  },
  {
    component: 'Field',
    name: '.mc-form-actions',
    change: 'additive',
    what: 'A form’s last row: flex at `gap: 0.5rem`.',
    pr: 656,
  },
  {
    component: 'Field',
    name: '.mc-field-description, .mc-error',
    change: 'changed default',
    what: 'Wrapped text at `--mc-leading-body`, 1.5 (was `normal`).',
    pr: 656,
  },
  {
    component: 'Input, Select, Textarea, Combobox, SearchInput',
    name: '.mc-control',
    change: 'changed default',
    what: 'Padding `0.5rem 0.75rem` → `0.5rem 1rem`; `min-block-size: 2.75rem`.',
    pr: 656,
  },
  {
    component: 'SegmentedControl',
    name: '.mc-segment',
    change: 'changed default',
    what: '`display: inline-flex`, `min-block-size: 2.75rem`; a press scales to 0.97.',
    pr: 656,
  },
  {
    component: 'ToggleGroup',
    name: '.mc-toggle',
    change: 'changed default',
    what: '`min-block-size: 2.75rem`; a press scales to 0.97.',
    pr: 656,
  },
  {
    component: 'Combobox',
    name: '.mc-combobox-option',
    change: 'changed default',
    what: '`min-block-size: 2.75rem`.',
    pr: 656,
  },
  leading('Combobox', '.mc-combobox-empty', 656),
  {
    component: 'SearchInput',
    name: '.mc-search-clear::after',
    change: 'changed default',
    what: 'The clear button’s hit area, 44px around its 24px box.',
    pr: 656,
  },
  {
    component: 'ChoiceCards',
    name: '.mc-choice-card-label',
    change: 'changed default',
    what: 'Weight 700 → 500.',
    pr: 656,
  },
  {
    component: 'RadioGroup, CheckboxGroup',
    name: '.mc-choice-input',
    change: 'changed default',
    what: 'Transitions at `--mc-duration-press` on `--mc-ease-out`; under reduced motion the tick appears at once and the fill keeps its fade.',
    pr: 653,
  },
  {
    component: 'KeyControl',
    name: '.mc-key-control-trigger',
    change: 'changed default',
    what: '`min-block-size` and `min-inline-size` 2.75rem (was 32px tall), inline padding 0.75rem → 1rem.',
    pr: 656,
  },
  {
    component: 'KeyControl',
    name: ':root:has(.mc-key-control) .mc-toasts, .mc-footer',
    change: 'changed default',
    what: 'The lift over the toasts `+2.75rem` → `+3.5rem`, over the footer `+3rem` → `+3.75rem`.',
    pr: 656,
  },
  {
    component: 'KeyControl',
    name: '.mc-key-control-panel',
    change: 'changed default',
    what: 'Body at `--mc-leading-body` (was `normal`); its title at `--mc-leading-heading`.',
    pr: 656,
  },
  leading('Tooltip', '.mc-tooltip', 656),
  {
    component: 'InfoIcon',
    name: 'InfoIcon',
    change: 'additive',
    what: 'New export: Lucide `info`, in the glyphs family.',
    pr: 655,
  },
  {
    component: 'Notice',
    name: 'Notice',
    change: 'changed default',
    what: 'Draws its tone’s glyph first (`AlertIcon`, `InfoIcon`, `CheckIcon`, `aria-hidden`); its title and children sit in `.mc-notice-body`, no longer the Notice’s direct children.',
    pr: 655,
  },
  {
    component: 'Notice',
    name: '.mc-notice-body',
    change: 'additive',
    what: 'Wraps the title and children beside the glyph.',
    pr: 655,
  },
  {
    component: 'Notice',
    name: '.mc-notice',
    change: 'changed default',
    what: 'A flex row; padding `0.75rem 1rem` → `0.75rem 1.25rem`; `line-height: var(--mc-leading-body)` (was `normal`).',
    pr: 655,
  },
  {
    component: 'ErrorState',
    name: 'ErrorState',
    change: 'changed default',
    what: 'Draws `AlertIcon`, through Notice.',
    pr: 655,
  },
  {
    component: 'StatusLine',
    name: '.mc-status-line',
    change: 'changed default',
    what: 'Wrapped text at `--mc-leading-body` (was `normal`).',
    pr: 655,
  },
  {
    component: 'StatusLine',
    name: '.mc-status-line-spin',
    change: 'changed default',
    what: 'Its spinner stops under the OS’s reduced motion without the script.',
    pr: 653,
  },
  {
    component: 'LoadingState',
    name: '.mc-loading-bar',
    change: 'changed default',
    what: 'Its pulse stops under the OS’s reduced motion without the script.',
    pr: 653,
  },
  {
    component: 'Reveal',
    name: 'Reveal',
    change: 'changed default',
    what: '600ms `ease-out` → `--mc-duration` on `--mc-ease-out`.',
    pr: 655,
  },
  {
    component: 'Reveal',
    name: '.mc-reveal-armed',
    change: 'changed default',
    what: 'Under reduced motion it fades without lifting (was shown at once), with or without the script.',
    pr: 653,
  },
  {
    component: 'EmptyState',
    name: '.mc-empty',
    change: 'changed default',
    what: 'Text and action at the start edge (were centred); padding `2rem 1rem` → `1.5rem 2rem`; body at `--mc-leading-body`.',
    pr: 655,
  },
  {
    component: 'EmptyState',
    name: 'action',
    change: 'changed default',
    what: 'Its comment asks for the one step that fills the view, wherever one exists.',
    pr: 655,
  },
  {
    component: 'NotFound',
    name: '.mc-not-found',
    change: 'changed default',
    what: 'Text and actions at the start edge (were centred); body at `--mc-leading-body`; title `--mc-text-xl` at `--mc-leading-heading`.',
    pr: 655,
  },
  {
    component: 'ToastProvider',
    name: 'ToastProvider',
    change: 'changed default',
    what: 'A toast without `action` stays a second per three words of title and body, at least 4s (was 6s); wrapped text at `--mc-leading-body`.',
    pr: 655,
  },
  {
    component: 'ToastProvider',
    name: 'ToastInput.tone',
    change: 'changed default',
    what: 'Its comment: `failed` is for a failure that needs nothing more of the reader.',
    pr: 655,
  },
  {
    component: 'Drawer',
    name: '@keyframes mc-drawer-out, mc-fade-out, mc-vanish',
    change: 'additive',
    what: 'The exit’s own keyframes, and its reduced-motion fade.',
    pr: 655,
  },
  {
    component: 'Drawer',
    name: '.mc-drawer',
    change: 'changed default',
    what: 'Exit at `--mc-duration-exit` on `--mc-ease-out` (was the enter reversed on `ease-in`).',
    pr: 655,
  },
  {
    component: 'Drawer',
    name: '.mc-drawer',
    change: 'changed default',
    what: 'Under reduced motion the panel fades in place through `mc-appear` (was no animation) and the scrim keeps its fade, with or without the script.',
    pr: 653,
  },
  {
    component: 'Drawer',
    name: '.mc-drawer-dialog',
    change: 'changed default',
    what: 'Padding `1rem` → `1rem 1.5rem`; body at `--mc-leading-body`.',
    pr: 655,
  },
  {
    component: 'Dialog',
    name: '.mc-dialog',
    change: 'changed default',
    what: 'Padding `1rem` → `1rem 1.5rem`; body at `--mc-leading-body`; title `--mc-text-lg` at `--mc-leading-heading` (was `normal`).',
    pr: 655,
  },
  {
    component: 'Popover',
    name: '.mc-popover',
    change: 'changed default',
    what: 'Panel padding `0.75rem 1rem` → `0.75rem 1.25rem`; body at `--mc-leading-body`.',
    pr: 655,
  },
  {
    component: 'DisplayControls, CiteThisPage',
    name: '--mc-float-x',
    change: 'additive',
    what: 'The button’s centre across the panel, where the reveal grows from.',
    pr: 655,
  },
  {
    component: 'DisplayControls, CiteThisPage',
    name: '.mc-float, .mc-float-panel',
    change: 'changed default',
    what: '`.mc-float` stays 2.75rem square when open (grew to `--mc-float-width`); `.mc-float-panel` is placed absolutely above the button at `--mc-float-width`, its `::before` the open surface, revealed by `clip-path` and opacity; body at `--mc-leading-body`.',
    pr: 655,
  },
  {
    component: 'Chip, StatusChip',
    name: '.mc-chip, .mc-status-chip',
    change: 'changed default',
    what: 'Font size 0.8125rem → `--mc-text-xs`, 0.75rem.',
    pr: 655,
  },
  {
    component: 'StatusChip',
    name: '.mc-status-chip',
    change: 'changed default',
    what: '`align-items: center` → `baseline`, its glyph `align-self: center`.',
    pr: 655,
  },
  {
    component: 'EntityRef',
    name: '.mc-entity-ref',
    change: 'additive',
    what: 'The class on its anchor: `--mc-ink-accent`, underlined at `max(1px, 0.08em)`, offset `0.2em` (was the user agent’s link colour).',
    pr: 654,
  },
  leading('EntityRef', '.mc-entity-ref-preview', 654),
  {
    component: 'Backlinks',
    name: '.mc-backlinks',
    change: 'changed default',
    what: 'Row links in `--mc-ink-accent` with Prose’s underline (were `color: inherit`); body at `--mc-leading-body`.',
    pr: 654,
  },
  {
    component: 'DataTable',
    name: 'numeric',
    change: 'additive',
    what: '`DataTableColumn.numeric?: boolean`: that column’s header and cells end-aligned in tabular numerals.',
    pr: 654,
  },
  {
    component: 'DataTable',
    name: '.mc-data-table-numeric',
    change: 'additive',
    what: 'On a `numeric` column’s `th` and `td`.',
    pr: 654,
  },
  {
    component: 'DataTable',
    name: 'filterLabel',
    change: 'changed default',
    what: 'Shown as a visible label above the filter (was its `aria-label`); default still “Filter rows”. The toolbar aligns to the end.',
    pr: 654,
  },
  {
    component: 'DataTable',
    name: '.mc-data-table',
    change: 'changed default',
    what: 'A plain `<a>` in a cell in `--mc-ink-accent` with Prose’s underline (was the user agent’s blue); body at `--mc-leading-body`; the chosen count 0.8125rem → 0.75rem.',
    pr: 654,
  },
  {
    component: 'Card',
    name: '.mc-card-box',
    change: 'changed default',
    what: 'Padding `1rem` → `1rem 1.5rem` (a folded Card’s head too, its body `0 1rem 1rem` → `0 1.5rem 1rem`); body at `--mc-leading-body`; `.mc-card-head` `align-items: start` → `baseline`; `.mc-card-title` 1.35 → `--mc-leading-heading`.',
    pr: 654,
  },
  {
    component: 'Card',
    name: '.mc-card-marker',
    change: 'changed default',
    what: '150ms `ease` → `--mc-duration` on `--mc-ease-in-out`; none under the OS’s reduced motion without the script.',
    pr: 653,
  },
  {
    component: 'Tabs',
    name: '.mc-tab-panel',
    change: 'changed default',
    what: 'Padding `1rem` → `1rem 1.5rem`; body at `--mc-leading-body`.',
    pr: 654,
  },
  {
    component: 'PageHeader',
    name: '.mc-page-header-title',
    change: 'changed default',
    what: 'From 36rem, `align-items: center` → `baseline`.',
    pr: 654,
  },
  leading('PageHeader', '.mc-page-header-description', 654),
  {
    component: 'Timeline, CommentThread',
    name: '.mc-actor-name',
    change: 'changed default',
    what: 'Weight 600 → 500.',
    pr: 654,
  },
  leading('Timeline', '.mc-timeline', 654),
  {
    component: 'CommentThread',
    name: '.mc-comment-thread',
    change: 'changed default',
    what: 'Comments at `--mc-leading-body` (was `normal`).',
    pr: 654,
  },
  {
    component: 'CommentThread',
    name: '.mc-comment-thread',
    change: 'changed default',
    what: 'Its ring at `--mc-duration` on `--mc-ease-out` (was `ease`); none under the OS’s reduced motion without the script.',
    pr: 653,
  },
  {
    component: 'Attribution',
    name: '.mc-attribution-value',
    change: 'changed default',
    what: 'Weight 600 → 500.',
    pr: 654,
  },
  leading('Attribution', '.mc-attribution', 654),
  {
    component: 'Compare',
    name: '.mc-compare',
    change: 'changed default',
    what: 'Body at `--mc-leading-body` (was `normal`); `.mc-compare-label` 1.35 → `--mc-leading-heading`.',
    pr: 654,
  },
  {
    component: 'Prose',
    name: '.mc-prose',
    change: 'changed default',
    what: 'Body 1.6 → `--mc-leading-body`, 1.5; `h2`–`h4` 1.25 → `--mc-leading-heading`, 1.2.',
    pr: 654,
  },
  leading('DescriptionList', '.mc-dl', 654),
  leading('Checklist', '.mc-checklist', 654),
  leading('Footer', '.mc-footer', 654),
  leading('CiteThisPage', '.mc-cite-text', 654),
  leading('SourceRef', '.mc-source-ref-preview', 654),
  {
    component: 'ContributorCard',
    name: '.mc-contributor-name, .mc-contributor-bio',
    change: 'changed default',
    what: 'Name 1.25 → `--mc-leading-heading`, 1.2; bio 0.78125rem → `--mc-text-xs`, 0.75rem.',
    pr: 654,
  },
  {
    component: 'ContributorFlavorKey',
    name: '.mc-flavor-key',
    change: 'changed default',
    what: '`line-height: 1.25rem` → `--mc-leading-body` (21px at its 0.875rem).',
    pr: 654,
  },
  {
    component: 'Excerpt',
    name: '.mc-excerpt-words',
    change: 'changed default',
    what: '0.9375rem → `--mc-text-base`, 1rem.',
    pr: 654,
  },
]

/** What a reviewer may meet that the sheet’s changes do not fix. */
export const KNOWN_ISSUES: string[] = [
  '`browser/press.spec.ts` fails at times in WebKit: the C-02 press-scale check reads the scale mid-transition (0.982 against 0.97). A rerun of the failed job passes.',
  '`browser/review-desk-paper.spec.ts`’s 375px check fails at times in Chromium. A rerun of the failed job passes.',
  'CI’s browser jobs run near their 20-minute limit; one cancelled at it passes on rerun.',
  'Desktop WebKit draws a native `<select>` at its text’s height (23px), so C-01’s 44px does not hold there.',
  'C-01 is not met by a Menu item (about 36px), a Tree row (32px) and its 24px chevron, or SplitView’s 12px divider.',
  '`--mc-series-2` keeps dark Amethyst #915eda at full saturation (T-01): lowered, series 1 and 2 fall under the 8 apart under deutan that `test/series.test.mjs` holds.',
  'A revert can stop on a conflict where a later commit edits the same lines, most often in the README, styles.css or a spec; keep the later commit’s side.',
]

/** A rule the skill names that library-ui already meets, and where. */
export const MET: { rule: Rule; where: string }[] = [
  {
    rule: {
      chapter: 'visual',
      anchor: 'color',
      says: 'Tint grays slightly toward blue.',
    },
    where:
      'Charcoal Slate, Slate Mist and Cloud Grey sit at hue 224–240°, 10–14% saturation; the night ground at 230°.',
  },
  {
    rule: {
      chapter: 'visual',
      anchor: 'color',
      says: 'On a colored background, set text in a shade of its hue.',
    },
    where:
      'Chip, StatusChip, Notice, Stepper, ChoiceCards and the diffs set each tint’s ink from its own family.',
  },
  {
    rule: {
      chapter: 'visual',
      anchor: 'space-and-depth',
      says: 'Build a shadow from two or three layers.',
    },
    where: '`--mc-float-shadow`: a 3px contact layer and a 28px lift layer.',
  },
  {
    rule: {
      chapter: 'visual',
      anchor: 'space-and-depth',
      says: 'Pad a control twice as much on the sides.',
    },
    where:
      'Button, compact Button, segment, toggle, Chip, menu item, tooltip and KeyControl.',
  },
  {
    rule: {
      chapter: 'visual',
      anchor: 'controls-and-copy',
      says: 'Put a field’s label above it.',
    },
    where: 'Field and Label, SearchInput’s `label`, the group legends.',
  },
  {
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Labels, buttons and headings in sentence case; body text regular.',
    },
    where: 'Every label in the library and the Review desk.',
  },
  {
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Give a heading more space above than below; body leading about 1.5.',
    },
    where:
      'Prose: headings 1.75em above, 0.5em below; body 1.6 at a 68ch measure.',
  },
  {
    rule: {
      chapter: 'visual',
      anchor: 'type',
      says: 'Tabular numerals for numbers that compare.',
    },
    where: 'Meter values, chart axes, Stepper marks, DataTable facet counts.',
  },
  {
    rule: {
      chapter: 'visual',
      anchor: 'controls-and-copy',
      says: 'Place a destructive action behind its own step.',
    },
    where:
      'ConfirmDialog, focus opening on Cancel; Summary’s irreversible steps ask first.',
  },
  {
    rule: {
      chapter: 'behaviour',
      anchor: 'loading',
      says: 'The theme is set before first paint.',
    },
    where: '`displayScript`, inlined in the head.',
  },
  {
    rule: {
      chapter: 'behaviour',
      anchor: 'loading',
      says: 'Every image reserves its box.',
    },
    where:
      'PersonMark’s fixed box, ContributorCard’s fixed footprint, the PDF page’s size from its geometry.',
  },
  {
    rule: {
      chapter: 'behaviour',
      anchor: 'input',
      says: 'Fields sit in a form with a submit button; a form submits once.',
    },
    where: 'Every Review desk form; ExtractForm guards a second send.',
  },
  {
    rule: {
      chapter: 'behaviour',
      anchor: 'waiting-and-failing',
      says: 'A toast’s timer pauses while hovered or focused.',
    },
    where: 'ToastProvider pauses on hover, focus and a hidden document.',
  },
  {
    rule: {
      chapter: 'behaviour',
      anchor: 'waiting-and-failing',
      says: 'An error that needs action stays in place, in a role="alert" notice.',
    },
    where: 'ErrorState and StatusLine’s failed state, each with its retry.',
  },
  {
    rule: {
      chapter: 'motion',
      anchor: 'when-to-animate',
      says: 'Show what is used many times a day instantly; swap tooltips instantly.',
    },
    where:
      'Tabs, menus, selection and popovers show at once; Tooltip waits 500ms once, then swaps at once.',
  },
  {
    rule: {
      chapter: 'laws',
      anchor: 'uniform-connectedness',
      says: 'Connect the steps of a sequence.',
    },
    where: 'Stepper’s chevrons and Timeline’s rule.',
  },
  {
    rule: {
      chapter: 'laws',
      anchor: 'goal-gradient-effect',
      says: 'Show progress through steps, counting steps done.',
    },
    where: 'Summary’s Stepper and sign-off Checklist.',
  },
  {
    rule: {
      chapter: 'persuasion',
      anchor: 'the-test',
      says: 'No lever moves a person against their interest or past what is true.',
    },
    where:
      'No lever in the library or the Review desk: the tallies and progress shown are real and current.',
  },
]

/** A rule judged not to apply here, and why. */
export const NOT_APPLIED: { rule: Rule; where: string; reason: string }[] = [
  {
    rule: {
      chapter: 'motion',
      anchor: 'timing-and-easing',
      says: 'Keep a transition short.',
    },
    where: 'EvidenceConsensus, LogoArrowMorph',
    reason: 'The marks are not touched, their animation included.',
  },
  {
    rule: {
      chapter: 'visual',
      anchor: 'space-and-depth',
      says: 'Build a shadow from two or three layers.',
    },
    where: '--mc-shadow',
    reason:
      'A hard 5px offset with no blur, the public site’s graphic device rather than a cast shadow; no component reads it.',
  },
  {
    rule: {
      chapter: 'behaviour',
      anchor: 'waiting-and-failing',
      says: 'The timeout ends the spinner.',
    },
    where: 'LoadingState',
    reason:
      'The timeout is the app’s session seam’s; LoadingState shows only what the app says is pending.',
  },
  {
    rule: {
      chapter: 'behaviour',
      anchor: 'waiting-and-failing',
      says: 'Every request has an error state with a retry.',
    },
    where: 'ErrorState’s optional `onRetry`',
    reason:
      'A form’s own submit is its retry; the prop stays optional and each caller supplies it (R-08).',
  },
  {
    rule: {
      chapter: 'motion',
      anchor: 'finishing-touches',
      says: 'Roll a changing number like an odometer.',
    },
    where: 'Meter',
    reason:
      'A tally changes once per action, and the bar already shows which way.',
  },
  {
    rule: {
      chapter: 'motion',
      anchor: 'origin-and-path',
      says: 'Move along an arc; lift what is in the air.',
    },
    where: 'the library',
    reason:
      'Nothing in the library travels or is dragged; SplitView’s divider moves the layout itself.',
  },
  {
    rule: {
      chapter: 'motion',
      anchor: 'origin-and-path',
      says: 'Grow a popover from the button that opened it.',
    },
    where: 'Popover, Menu, Combobox',
    reason:
      'They open without animation, as the rule to show what is used many times a day instantly asks.',
  },
]
