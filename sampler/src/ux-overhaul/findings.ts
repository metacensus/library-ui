/** The UX overhaul's review sheet: each place library-ui departs from a rule of
 *  the `ux` skill, grouped by the Task that makes the change. The audit writes
 *  each finding; the Task that takes it fills in its outcome. */

/** Each group names the Task whose write-set holds the change. */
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
      'The sampler’s app in sampler/src/review-desk: its composition and copy.',
  },
} as const

export type Group = keyof typeof GROUPS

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
  /** What is there now, with its values. */
  now: string
  /** The change it calls for. */
  change: string
  /** Sampler paths that show it, a hash naming an example. */
  see: string[]
  /** `additive` adds a prop, export, token or class; `breaking` removes or
   *  renames one a consumer may target. */
  api: 'none' | 'additive' | 'breaking'
  /** How much the change alters what a consumer sees. */
  impact: 'high' | 'medium' | 'low'
  /** The sheet's, once the group's Task has taken it or not. */
  outcome?:
    { disposition: 'changed' } | { disposition: 'not taken'; reason: string }
  /** The pull request that made the change. */
  pr?: number
  before?: string
  after?: string
  /** Why the change stays, or what reverting it would take. */
  keep?: string
}

/** Each group's findings, highest impact first. */
export const FINDINGS: Record<Group, Finding[]> = {
  T: [
    {
      id: 'T-01',
      title: 'Dark mode keeps the brand colours at full saturation',
      where: [
        '--mc-action',
        '--mc-fill-solid',
        '--mc-line-accent',
        '--mc-fill-check',
        '--mc-series-1',
        '--mc-series-2',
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
      now: 'The dark branch of each role reads the light palette as is: --mc-action and --mc-fill-solid stay Deep Royal Purple #3b0e75 (S 79%, L 26%) on the night ground #121318, a dark fill on a dark page that CreateButton patches with a line-accent border; Coral #ff6f5e (S 100%) is the dark alert ink, red tint ink and signal; Azure #3d9bd1 (S 62%) and Amethyst #915eda (S 63%) are the dark series, accent line and check fill.',
      change:
        'Give each of these roles a **dark value of its own, the same hue at lower saturation**, mixed from the palette (for example `color-mix(in oklch, var(--mc-purple-mid) 70%, var(--mc-grey-tint))`), with lightness set so text on it and it on the ground still pass. The primary fill moves off #3b0e75 in dark, and `--mc-ink-on-fill` follows it where white no longer passes. The palette’s named colours do not change.',
      see: [
        '/tokens-css#scope',
        '/button#variants',
        '/notice#role-alert',
        '/chart-frame#forest-plot',
        '/create-button#corner',
      ],
      api: 'none',
      impact: 'high',
    },
    {
      id: 'T-02',
      title:
        'No motion tokens: each transition picks its own duration and curve',
      where: ['tokens.css', 'theme.css', 'styles.css'],
      rule: {
        chapter: 'motion',
        anchor: 'timing-and-easing',
        says: 'Tune custom curves and keep them as tokens.',
      },
      now: 'Durations are written in place: 120ms (choice input), 150ms (Card marker, Drawer and Float exits), 200ms (Drawer, Float, CommentThread), 600ms (Reveal); curves are the keywords `ease-out`, `ease-in` and the default `ease`.',
      change:
        'Add **`--mc-ease-out: cubic-bezier(0.23, 1, 0.32, 1)`**, **`--mc-ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`**, and durations `--mc-duration-press: 120ms`, `--mc-duration: 200ms`, `--mc-duration-exit: 150ms`, with their `@theme` names; every transition and animation reads them.',
      see: ['/tokens-css#scope', '/drawer#sides', '/card#collapsible'],
      api: 'additive',
      impact: 'medium',
    },
    {
      id: 'T-03',
      title:
        'Reduced motion drops the fades with the movement, and needs the script',
      where: [
        ':root.still',
        'Reveal',
        'Drawer',
        'Card',
        'Float',
        'CommentThread',
      ],
      rule: {
        chapter: 'motion',
        anchor: 'when-to-animate',
        says: 'Under prefers-reduced-motion: reduce, keep opacity fades and drop movement.',
      },
      now: '`:root.still` sets `animation: none` or `transition: none`, so a Reveal appears at once, the Drawer’s scrim snaps in, and nothing says a state changed. Only `.mc-choice-input` and `.mc-float` also read `@media (prefers-reduced-motion: reduce)`; every other rule waits for `displayScript` to set `.still`.',
      change:
        'Under `.still` and under the media query, **drop transform, translate, scale and rotate and keep each opacity fade** at the motion tokens’ durations: Reveal fades without rising, the Drawer fades in place, its scrim keeps its fade. Each rule reads both, so a page without `displayScript` still honours the OS.',
      see: [
        '/reveal#scrolled',
        '/drawer#sides',
        '/display-choices#DisplayChoices',
      ],
      api: 'none',
      impact: 'medium',
    },
    {
      id: 'T-04',
      title:
        'No type scale or leading: body text inherits the page’s line height',
      where: ['tokens.css', 'styles.css'],
      rule: {
        chapter: 'visual',
        anchor: 'type',
        says: 'Line height about 1.1–1.2 for a headline and about 1.5 for body.',
      },
      now: 'tokens.css holds “the face only, no scale”. styles.css sets its font sizes in rem, em and px, among them 0.78125rem, 0.8125rem, 0.84375rem, 0.9375rem and 12px, and line heights of 1, 1.25, 1.3, 1.35, 1.375, 1.5 and 1.6 component by component. Notice, Toast, Dialog, the Card body, EmptyState and the DescriptionList value set none, so their wrapped text takes the page’s, `normal`, about 1.2 in Inter.',
      change:
        'Add a scale, **`--mc-text-xs` 0.75rem, `--mc-text-sm` 0.875rem, `--mc-text-base` 1rem, `--mc-text-lg` 1.25rem, `--mc-text-xl` 1.5rem**, and **`--mc-leading-body: 1.5`, `--mc-leading-heading: 1.2`**; the off-scale sizes fold onto it, and each component setting body text reads the body leading.',
      see: ['/tokens-css#scope', '/notice#role-alert', '/card#plain'],
      api: 'additive',
      impact: 'medium',
    },
    {
      id: 'T-05',
      title: 'Hover styles apply on touch, where a tap leaves them stuck',
      where: [
        'Button',
        'IconButton',
        'CreateButton',
        'ToggleGroup',
        'SegmentedControl',
        'the choice input',
        'Tabs',
        'Nav',
        'Rail',
        'Card',
        'DataTable',
        'Tree',
        'Chip',
        'SearchInput',
        'SplitView',
        'the chart marks',
        'KeyControl',
      ],
      rule: {
        chapter: 'motion',
        anchor: 'touch-and-hover',
        says: 'Scope hover styles to @media (hover: hover) and (pointer: fine).',
      },
      now: 'No rule in styles.css is scoped: every `:hover` and `[data-hovered]` fill, colour and underline shows on a tap and stays until the next tap elsewhere.',
      change:
        'Wrap each hover-only rule in **`@media (hover: hover) and (pointer: fine)`**; focus and pressed states stay unscoped.',
      see: ['/button#variants', '/toggle-group#beside', '/data-table#static'],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'T-06',
      title: 'The red pair spans two hues',
      where: [
        '--mc-tint-red-fill',
        '--mc-tint-red-ink',
        '--mc-alert-fill',
        '--mc-alert-ink',
      ],
      rule: {
        chapter: 'visual',
        anchor: 'color',
        says: 'Keep one hue across every shade of a color.',
      },
      now: 'Light pairs Coral Wash #ffe5e2 (hue 6°) as the fill with Deep Garnet #91042a (hue 344°) as the ink and border, in Notice, Chip, StatusChip, the diffs and every problem tone; dark already mixes its fill from Garnet.',
      change:
        'Mix the light red fill from **Garnet into white**, as dark mixes it into the ground, so fill and ink share one hue; the palette’s Coral and Coral Wash stay named and unchanged.',
      see: ['/notice#role-alert', '/chip#families', '/status-chip#beside-chip'],
      api: 'none',
      impact: 'low',
    },
  ],
  C: [
    {
      id: 'C-01',
      title: 'Default-size targets fall short of 44px',
      where: [
        'Button',
        'IconButton',
        'SegmentedControl',
        'ToggleGroup',
        'the form kit',
        'Combobox',
        'SearchInput',
        'KeyControl',
        'DisplayControls',
        'Menu',
        'Tree',
        'SplitView',
      ],
      rule: {
        chapter: 'behaviour',
        anchor: 'input',
        says: 'Every target is at least 24×24 CSS px, and 44×44 by default.',
      },
      now: 'Button 35px tall; IconButton 40×40 (2.5rem); a segment and a toggle pill about 35px; Input and Select about 38px; a Combobox option and a Menu item about 36px; the KeyControl pill 32px; the Float button 42px; a Tree row 32px with a 24px chevron; the SearchInput clear 24×24. SplitView’s divider is a 0.75rem (12px) track, under the 24px floor.',
      change:
        'Default-size controls take **`min-block-size: 2.75rem`** (IconButton and the Float button 2.75rem square). A small drawn icon keeps its size and **grows its hit area with an `::after` at a negative `inset`** on a `position: relative` control: the clear button, the tree chevron, the divider (to at least 24px across). `compact` stays the dense exception, at 24px or more.',
      see: [
        '/button#variants',
        '/icon-button#variants',
        '/segmented-control#uncontrolled',
        '/search-input#labelled',
        '/split-view#side-by-side',
        '/tree#files',
      ],
      api: 'none',
      impact: 'high',
    },
    {
      id: 'C-02',
      title: 'A press shows nothing until its result does',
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
      now: 'No `:active` rule and no transition: a press changes nothing on the control itself.',
      change:
        'Add **`:active:not(:disabled) { scale: 0.97 }`** with `transition: scale var(--mc-duration-press) var(--mc-ease-out)` (T-02); none under reduced motion.',
      see: [
        '/button#variants',
        '/create-button#corner',
        '/toggle-group#beside',
      ],
      api: 'none',
      impact: 'medium',
    },
    {
      id: 'C-03',
      title: 'ChoiceCards bolds every card’s label',
      where: ['ChoiceCards'],
      rule: {
        chapter: 'visual',
        anchor: 'type',
        says: 'Bold one or two things per view.',
      },
      now: '`.mc-choice-card-label` is 700 on every card, so three cards carry three bolds before any is chosen.',
      change:
        'Set the label at **500**, the weight of the kit’s other labels; the chosen card stays marked by its fill and 3px outline.',
      see: ['/choice-cards#plain', '/app/#/topics/t-1/votes'],
      api: 'none',
      impact: 'medium',
    },
    {
      id: 'C-04',
      title: 'The form kit leaves the space between fields to each form',
      where: ['Field', 'the form kit'],
      rule: {
        chapter: 'laws',
        anchor: 'law-of-proximity',
        says: 'Set the space within a group smaller than the space between groups.',
      },
      now: 'A Field spaces its label, description and control 0.375rem apart and nothing outside it; a form that stacks Fields without a gap sets each label as close to the control above it as to its own (R-01).',
      change:
        'Add a **`.mc-form` class: a grid at a 1rem gap, its actions row last**, so the between-field space is always the larger, and use it in the field pages.',
      see: ['/field#plain', '/app/#/people'],
      api: 'additive',
      impact: 'low',
    },
    {
      id: 'C-05',
      title: 'No size for a landing page’s call to action',
      where: ['Button', 'SiteHeader'],
      rule: {
        chapter: 'visual',
        anchor: 'controls-and-copy',
        says: 'Make a landing page’s primary call to action much larger than feels normal.',
      },
      now: 'Button has `default` (35px) and `compact` (28px); a site’s hero action can be no larger than every other button.',
      change:
        'Add **`size="large"`**: about 1.5× the default, `min-block-size: 3.5rem`, 1.125rem text, padding `0.875rem 1.75rem`, for the one hero action of a landing page.',
      see: ['/button#variants'],
      api: 'additive',
      impact: 'low',
    },
    {
      id: 'C-06',
      title: 'Inputs pad 1.5× on the sides',
      where: ['Input', 'Select', 'Textarea', 'Combobox', 'SearchInput'],
      rule: {
        chapter: 'visual',
        anchor: 'space-and-depth',
        says: 'Pad a control about twice as much on the sides as on the top and bottom.',
      },
      now: '`.mc-control` pads `0.5rem 0.75rem`.',
      change: 'Pad **`0.5rem 1rem`**, as Button does.',
      see: ['/input#field', '/select#field', '/combobox#field'],
      api: 'none',
      impact: 'low',
    },
  ],
  F: [
    {
      id: 'F-01',
      title: 'Notice tells its tones apart by colour alone',
      where: ['Notice', 'ErrorState'],
      rule: {
        chapter: 'laws',
        anchor: 'von-restorff-effect',
        says: 'Carry the difference in shape or text as well as colour.',
      },
      now: 'Alert, info and success are one box in three tints; nothing but the colour, or a title the caller may leave out, says which.',
      change:
        'Lead each tone with **its glyph, as StatusChip and Toast already do**: AlertIcon for alert, an info glyph for info, CheckIcon for success, hidden from assistive technology.',
      see: ['/notice#role-alert', '/error-state#plain', '/app/#/topics/t-1'],
      api: 'additive',
      impact: 'high',
    },
    {
      id: 'F-02',
      title: 'Reveal runs 600ms on a keyword curve',
      where: ['Reveal'],
      rule: {
        chapter: 'motion',
        anchor: 'timing-and-easing',
        says: 'About 150–250 ms is a sound default for UI, under about 300 ms for nearly all of it.',
      },
      now: '`opacity` and `translateY(1rem)` over **600ms `ease-out`**; the sampler staggers its row by 120ms steps.',
      change:
        'Run it at **`--mc-duration` on `--mc-ease-out`** (T-02), and stagger the sampler’s row by **40ms**, the whole group inside the budget.',
      see: ['/reveal#scrolled', '/reveal#staggered'],
      api: 'none',
      impact: 'medium',
    },
    {
      id: 'F-03',
      title: 'EmptyState and NotFound centre their paragraphs',
      where: ['EmptyState', 'NotFound'],
      rule: {
        chapter: 'visual',
        anchor: 'type',
        says: 'Left-align any paragraph longer than two lines.',
      },
      now: '`.mc-empty` and `.mc-not-found` set `text-align: center`; at 375px an empty state’s sentence runs to three or more centred lines. EmptyState pads `2rem 1rem`, more above than beside.',
      change:
        'Set both **`text-align: start`**, the action under the text at its start, and pad EmptyState `1.5rem 2rem`.',
      see: [
        '/empty-state#plain',
        '/not-found#plain',
        '/app/#/topics/t-1/evidence',
      ],
      api: 'none',
      impact: 'medium',
    },
    {
      id: 'F-04',
      title: 'Float animates its width and rows, and closes on ease-in',
      where: ['Float', 'DisplayControls', 'CiteThisPage'],
      rule: {
        chapter: 'motion',
        anchor: 'finishing-touches',
        says: 'Animate transform and opacity only.',
      },
      now: '`.mc-float` transitions `width` and `grid-template-rows`, laying the page out each frame: 200ms `ease-out` open, 150ms `ease-in` close.',
      change:
        'Lay the panel out at its open size and **reveal it with `clip-path` and opacity from the button’s corner**; close on **`--mc-ease-out`** at `--mc-duration-exit`.',
      see: [
        '/display-controls#DisplayControls',
        '/cite-this-page#CiteThisPage',
      ],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'F-05',
      title: 'Toast stays 6 seconds whatever it says',
      where: ['ToastProvider'],
      rule: {
        chapter: 'behaviour',
        anchor: 'waiting-and-failing',
        says: 'A toast stays about 1 second per 3 words, never under 4 seconds.',
      },
      now: '`LIFE = 6000` for every toast without an action.',
      change:
        'Set each toast’s life from **its title and body: one second per three words, at least 4 seconds**; the pauses stay.',
      see: ['/toast-provider#tones'],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'F-06',
      title: 'The Drawer closes on ease-in',
      where: ['Drawer'],
      rule: {
        chapter: 'motion',
        anchor: 'timing-and-easing',
        says: 'Ease out for enter and exit.',
      },
      now: 'Enter is 200ms `ease-out`; exit plays the same keyframes in reverse at 150ms `ease-in`, for the panel and its scrim.',
      change:
        'Exit on **`--mc-ease-out` at `--mc-duration-exit`**; under reduced motion the panel fades in place (T-03).',
      see: ['/drawer#sides'],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'F-07',
      title: 'Toast’s failed tone reads as the place for an error',
      where: ['ToastProvider', 'useToast'],
      rule: {
        chapter: 'behaviour',
        anchor: 'waiting-and-failing',
        says: 'An error that needs action is never a toast.',
      },
      now: '`tone: "failed"` is offered beside `done` and `info` with nothing saying when it fits.',
      change:
        'Its comment says **`failed` is for a failure that needs nothing more** of the reader; one that needs action goes in an ErrorState or alert Notice beside what it concerns.',
      see: ['/toast-provider#tones'],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'F-08',
      title: 'EmptyState’s action reads as optional',
      where: ['EmptyState'],
      rule: {
        chapter: 'visual',
        anchor: 'controls-and-copy',
        says: 'Give every empty state a call to action.',
      },
      now: '`action` is “the view’s next step, usually a Button”, and the catalogue’s first example has none.',
      change:
        'Its comment asks for **the one step that fills the view** wherever one exists, and the catalogue leads with the action example.',
      see: ['/empty-state#plain', '/empty-state#action'],
      api: 'none',
      impact: 'low',
    },
  ],
  L: [
    {
      id: 'L-01',
      title: 'EntityRef and Backlinks draw links in the browser’s blue',
      where: ['EntityRef', 'Backlinks'],
      rule: {
        chapter: 'laws',
        anchor: 'law-of-similarity',
        says: 'Give things that behave alike one look.',
      },
      now: 'Neither sets a link colour, so its links take the user agent’s (#0000ee, and purple once visited), unreadable on the dark ground, while Prose, PageHeader’s crumbs and KeyControl draw theirs in `--mc-ink-accent`.',
      change:
        'Draw both in **`--mc-ink-accent` with Prose’s underline** (`max(1px, 0.08em)` at `0.2em` offset).',
      see: ['/entity-ref#paper', '/backlinks#cited', '/app/#/people'],
      api: 'none',
      impact: 'high',
    },
    {
      id: 'L-02',
      title: 'DataTable’s filter has no visible label',
      where: ['DataTable'],
      rule: {
        chapter: 'visual',
        anchor: 'controls-and-copy',
        says: 'Put a field’s label above it.',
      },
      now: 'The toolbar’s SearchInput is named by `aria-label` alone (“Filter rows” unless `filterLabel` is set): a sighted reader sees an empty box.',
      change:
        'Show **`filterLabel` as the SearchInput’s visible `label`** above the box.',
      see: ['/data-table#static', '/app/#/topics'],
      api: 'none',
      impact: 'medium',
    },
    {
      id: 'L-03',
      title: 'DataTable sets numbers left-aligned in proportional digits',
      where: ['DataTable', 'DataTableColumn'],
      rule: {
        chapter: 'visual',
        anchor: 'type',
        says: 'Set numbers in tables with tabular numerals and right-align them.',
      },
      now: 'Every `th` and `td` is `text-align: start`, with no `font-variant-numeric`; a column cannot say it holds numbers.',
      change:
        'Add **`numeric?: boolean` to `DataTableColumn`**, drawing that column’s header and cells `text-align: end; font-variant-numeric: tabular-nums`.',
      see: ['/data-table#static', '/app/#/topics'],
      api: 'additive',
      impact: 'medium',
    },
    {
      id: 'L-04',
      title: 'Containers pad evenly on every side',
      where: ['Card', 'Tabs', 'Dialog', 'Drawer', 'Popover', 'Notice'],
      rule: {
        chapter: 'visual',
        anchor: 'space-and-depth',
        says: 'Pad a control or container about twice as much on the sides as on the top and bottom.',
      },
      now: 'The Card box, a folded Card’s head, the tab panel, Dialog and Drawer pad `1rem` all round; Popover and Notice `0.75rem 1rem`.',
      change:
        'Pad **`1rem 1.5rem`**, and Popover and Notice `0.75rem 1.25rem`.',
      see: ['/card#plain', '/tabs#panels', '/dialog#cases', '/popover#about'],
      api: 'none',
      impact: 'medium',
    },
    {
      id: 'L-05',
      title: 'Each row of a Timeline or CommentThread bolds its actor',
      where: ['Timeline', 'CommentThread', 'Attribution', 'Excerpt'],
      rule: {
        chapter: 'visual',
        anchor: 'type',
        says: 'Bold one or two things per view.',
      },
      now: '`.mc-actor-name` is 600 on every entry, `.mc-attribution-value` on every step and `.mc-excerpt-quote` on every quote: a ten-entry history carries ten bolds.',
      change:
        'Set actor names and attribution values at **500**, leaving 600 to the one quote an Excerpt is about.',
      see: [
        '/timeline#people-and-tools',
        '/comment-thread#open',
        '/attribution#tool-value',
      ],
      api: 'none',
      impact: 'medium',
    },
    {
      id: 'L-06',
      title: 'The section bar hides the heading an anchor scrolls to',
      where: ['.mc-section-bar', 'SiteHeader'],
      rule: {
        chapter: 'behaviour',
        anchor: 'loading',
        says: 'Every anchor target clears the sticky header.',
      },
      now: 'The section bar is sticky at `top: 0` with nothing setting `scroll-padding` or `scroll-margin` for it; StickyBar clears itself, the section bar does not.',
      change:
        'Set **`:root:has(.mc-section-bar) { scroll-padding-block-start }`** to the bar’s height plus the 0.25rem ring room, as StickyBar does: a root padding matches StickyBar’s own, so it clears every target without a `scroll-margin-top` on each.',
      see: ['/site-header#section-links'],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'L-07',
      title: 'Headings are set looser than a headline’s 1.1–1.2',
      where: ['Prose', 'Card', 'Compare'],
      rule: {
        chapter: 'visual',
        anchor: 'type',
        says: 'Set headlines tighter than body text.',
      },
      now: 'Prose `h2`–`h4` are 1.25; the Card title and the Compare label 1.35.',
      change: 'Set them at **`--mc-leading-heading`, 1.2** (T-04).',
      see: ['/prose#body', '/card#plain', '/compare#reviewers'],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'L-08',
      title: 'A title and its status chip align on their centres',
      where: ['PageHeader', 'Card'],
      rule: {
        chapter: 'visual',
        anchor: 'type',
        says: 'Align text of mixed sizes on a shared baseline, never on their centers.',
      },
      now: 'PageHeader’s title row is `align-items: center` (a 1.5rem heading beside a 0.8125rem chip); the Card head is `align-items: start`.',
      change: 'Align both on **`baseline`**.',
      see: ['/page-header#status', '/card#plain'],
      api: 'none',
      impact: 'low',
    },
  ],
  R: [
    {
      id: 'R-01',
      title: 'The invite form stacks its fields with no space between them',
      where: ['InviteDialog'],
      rule: {
        chapter: 'laws',
        anchor: 'law-of-proximity',
        says: 'A label sits closer to its own field than to the one above.',
      },
      now: 'The form has no layout: each label sits 0.375rem above its own control and flush under the previous field’s, so “Email” reads as the Name field’s caption.',
      change:
        'Lay the form out as the desk’s other forms are, **a grid at a 1rem gap** (or C-04’s `.mc-form`).',
      see: ['/app/#/people'],
      api: 'none',
      impact: 'high',
    },
    {
      id: 'R-02',
      title: 'A reversible vote asks to be confirmed',
      where: ['Votes'],
      rule: {
        chapter: 'laws',
        anchor: 'teslers-law',
        says: 'Move complexity into the system.',
      },
      now: 'Choosing a card opens a ConfirmDialog, “Cast vote”, whose own text says the vote can be changed while voting is open; ConfirmDialog is for a step that cannot be taken back.',
      change:
        '**Record the vote on the choice**, the StatusLine saying it and offering a retry on failure; no dialog.',
      see: ['/app/#/topics/t-1/votes'],
      api: 'none',
      impact: 'medium',
    },
    {
      id: 'R-03',
      title: 'Screen headings have as much space below as above',
      where: ['Screen', 'Votes', 'Summary', 'Evidence'],
      rule: {
        chapter: 'visual',
        anchor: 'type',
        says: 'Give a heading more space above it than below, about twice.',
      },
      now: '`.review-desk-screen` is a grid at a 1rem gap and keeps the `h2`’s default margins, so “Your vote”, “Tally”, “Next step” and “State” sit 36px under the section before and 36px over their own.',
      change:
        'Set the screen’s **`h2` margins to `1rem 0`**, so 32px above and 16px below.',
      see: ['/app/#/topics/t-1/votes', '/app/#/topics/t-1'],
      api: 'none',
      impact: 'medium',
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
      now: 'Settings’ “Save”, the invite form’s “Invite”, and the topic’s “Report” and “Audit”, where the Report and Audit screens already say “Audit the claims” and “Read the report”.',
      change:
        'Write **“Save notifications”, “Send invite”, “Read the report” and “Audit the claims”**.',
      see: ['/app/#/settings', '/app/#/people', '/app/#/topics/t-1'],
      api: 'none',
      impact: 'medium',
    },
    {
      id: 'R-05',
      title: 'For is purple on its card and blue on its chip',
      where: ['Votes'],
      rule: {
        chapter: 'laws',
        anchor: 'law-of-similarity',
        says: 'Give things that behave alike one look.',
      },
      now: 'The For card and its Meter read the positive tone (purple); each voter’s “for” Chip is `blue`, while Against is red in all three.',
      change: 'Draw the “for” Chip **`purple`**, the positive tone’s family.',
      see: ['/app/#/topics/t-1/votes'],
      api: 'none',
      impact: 'medium',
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
      now: 'Evidence’s “Nothing to compare yet” and the tally’s “No votes have been cast yet.” name no step; the tally has no title.',
      change:
        'Evidence’s offers **“Open the papers”** to the first paper left unplotted; the tally’s is titled and, while voting is open, points to the vote above it.',
      see: ['/app/#/topics/t-1/evidence', '/app/#/topics/t-1/votes'],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'R-07',
      title: 'Fields are first checked on submit, never on leaving them',
      where: ['InviteDialog', 'ExtractForm', 'Revise', 'OpenThread'],
      rule: {
        chapter: 'behaviour',
        anchor: 'input',
        says: 'A field validates when it loses focus, and again on submit.',
      },
      now: 'Each `useForm` takes react-hook-form’s default `mode: "onSubmit"`.',
      change:
        'Set **`mode: "onTouched"`**: checked on blur, then as it is edited.',
      see: [
        '/app/#/people',
        '/app/#/topics/t-1/history',
        '/app/#/topics/t-1/protocol',
      ],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'R-08',
      title: 'A failed extraction offers no retry',
      where: ['ExtractForm'],
      rule: {
        chapter: 'behaviour',
        anchor: 'waiting-and-failing',
        says: 'Every request has an error state with a retry.',
      },
      now: 'The ErrorState under the form names the failure and has no `onRetry`.',
      change:
        'Give it **`onRetry`, sending the same value again**, as Disagreements’ does.',
      see: ['/app/#/topics/t-1/papers/pa-1'],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'R-09',
      title: 'A vote is announced twice',
      where: ['Votes'],
      rule: {
        chapter: 'laws',
        anchor: 'cognitive-load',
        says: 'Keep only the elements, choices and words the task needs.',
      },
      now: 'A recorded vote raises a “Vote recorded” toast while the StatusLine beside the cards says “You voted for.”',
      change: 'Let the **StatusLine alone** say it; drop the toast.',
      see: ['/app/#/topics/t-1/votes'],
      api: 'none',
      impact: 'low',
    },
    {
      id: 'R-10',
      title: 'Topics sets its paper counts as text',
      where: ['Topics'],
      rule: {
        chapter: 'visual',
        anchor: 'type',
        says: 'Set numbers in tables with tabular numerals and right-align them.',
      },
      now: 'The Papers column is left-aligned in proportional digits.',
      change: 'Mark it **`numeric`** once L-03 lands.',
      see: ['/app/#/topics'],
      api: 'none',
      impact: 'low',
    },
  ],
}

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
