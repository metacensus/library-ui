# @metacensus/library-ui

MetaCensus's brand layer and a small set of UI tools, as one ESM React package (React 19 peer).

The first release's contents are tracked in this repository's issues. So far it ships the marks, the brand tokens, the components, the shared layout and the PDF anchor format.

## Use

```shell
npm install @metacensus/library-ui
```

Marks are importable as `@metacensus/library-ui/marks/mark.svg` and its siblings.

## Components

```css
@import '@metacensus/library-ui/fonts.css';
@import '@metacensus/library-ui/tokens.css';
@import '@metacensus/library-ui/styles.css';
```

`styles.css` is plain CSS, every class `mc-` prefixed and none scoped to a site, reading the roles in `tokens.css`. No Tailwind is needed. Set `font-family: var(--mc-font-sans)` on your page.

`styles.css` declares `@layer mc`, so its rules sit in a cascade layer and lose to any unlayered rule of yours. `tokens.css` stays unlayered: custom properties do not compete with utilities. With Tailwind 4, put this line first so utilities beat the components, and `className="p-0"` or `"hidden"` on `Button`, `Header`, `Nav` or `DisplayControls` wins without `!important`:

```css
@layer theme, base, mc, components, utilities;
```

Any unlayered rule of yours now beats the package's, whatever its specificity: a bare `button { ... }` beats `.mc-button`, which it did not before. That is how your own CSS wins. To choose the layer's name, import it as `@import '@metacensus/library-ui/styles.css' layer(brand);`, which nests the rules as `brand.mc`, and name `brand` in the ordering line in place of `mc`.

Components render on the server: no router, auth or API client, and no browser global while rendering. In Astro, add `@astrojs/react`; the marks and chrome render at build with no `client:` directive. Only `DisplayControls`, `DisplayChoices`, `ContributorCard`, `SearchInput`, `DataTable`, `ToggleGroup`, `Compare`, `CommentThread` given a callback, `Tabs` in panel mode, `StickyBar` and `ChartFrame` need one, as `client:visible`, and `Reveal`, as `client:idle`.

### Families

Each element sits in one family, a folder of its own, `src/<family>/`. `FAMILIES` (`@metacensus/library-ui/families`) lists them in import order, and `FAMILY_OF` gives each published name's family: an element imports only from its own family or one before it, and a lint rule fails one that imports upward. Content from a higher family reaches a lower element through a slot, such as `children` or `actions`, never an import.

- **Ground**: `cn`, the `LinkProps` type and `Reveal`; app: `useTheme`, `useStill` and `displayScript`, the theme and motion runtime.
- **Glyphs and marks**: the [icons](#icons) `AlertIcon`, `CheckIcon`, `ChevronLeftIcon`, `ChevronRightIcon`, `CloseIcon`, `MinusIcon`, `PlusIcon`, `ProgressIcon`, `QuoteIcon`, `SlidersIcon` and `ToolIcon`; the marks, `MetaCensusMark`, `MetaCensusLockup`, `MetaCensusWordmark` (the lockup's letters alone, in `WORDMARK_VIEWBOX`), `MetaCensusArrow`, `LogoArrowMorph`, `EvidenceConsensus` (the lockup, which plays evidence becoming consensus once it scrolls into view, and stays the lockup under `.still`) and `playEvidenceConsensus` (which starts it on a page React does not run), and the shared geometry, including the lockup's spacing (`LOCKUP_VIEWBOX`, and `LOCKUP_MARK_BOX` for the mark's box within it); `AudienceIcon` for each of `AUDIENCES`, labelled from `AUDIENCE_LABELS`; the content glyphs `CodeGlyph`, `ResearchGlyph`, `RegulationGlyph`, `FundingGlyph` and `PartnershipGlyph`, each the pictogram `AudienceIcon` draws beside a person for one kind of content, drawn bare and filled in `currentColor`, taking an icon's `label`, `className` and size; and `ContributorFlavorKey`.
- **Input**: `Button`, `CreateButton`, the form kit (`Field`, whose `description` is a hint under its first child that describes the control before its error, `Label`, `Input`, `Textarea`, `Select`, `Checkbox`, `FieldError`) and [the Choice family](#the-choice-family) (`SegmentedControl`, `RadioGroup`, `ChoiceCards`); app: `IconButton`, `SearchInput`, `ToggleGroup`, `Tooltip`. An icon-only control is an `IconButton`, or a `Tooltip` round an icon-only link or trigger, and never carries the primary or a risky action, which need words.
- **Containers and overlays**: `Card` (one thing: `title`, a heading at the required `level`, 2 to 6; `meta`; `status`, one StatusChip; `tags`, Chips and nothing clickable; `actions`, Buttons; the body as `children`; `as`, `article` by default. With `href` the title is the card's one link, stretched over it, and only what a reader can press rises above it; `current` sets `aria-current="page"` and draws a bar inside the border, and `linkProps` passes the rest of the link's attributes, such as a router's. With `collapsible` it is a native `<details>` with the heading in its summary, which opens with no JS and prints open: folded, it shows the title, `meta`, `status`, `tags` and `foldedSummary`; open, the body and actions. `defaultOpen`, or `open` with `onOpenChange`, which reports each toggle as a boolean; cards sharing a `name` open one at a time. `href` with `collapsible`, and `current` without `href`, do not type-check. Under 24rem of the card's width the status sits under the title. A Card is a size container, so it takes the width of its slot and has none of its own: in a flex row or a `justify-items: start` grid, give it a width or a `flex-basis`), `Chip`; app: `ConfirmDialog`, `Dialog`, `Drawer`, `Menu`, `Popover`.
- **Status**: `Notice`, `StatusChip` (`tone`: a `Tone`, and its state as `children`, a string: the words are its only accessible text, and its drawn glyph, one per tone, is `aria-hidden`; each tone reads only its `--mc-tone-*` roles), `StatusLine`, `LoadingState`, `EmptyState`, `ErrorState`, `NotFound`, `Stepper` (`label`, `steps`, `current`, where a record is in an ordered process; a done step shows a tick, the others their number, and each says its state in words, `doneLabel`, `currentLabel` and `todoLabel`; `current` equal to the step count marks every step done, and outside 0 to the count throws a `RangeError`; it fills its container's width, and below 30rem of it only the current step's label shows; it is never clicked, and a step that acts is a `Button`); app: `ToastProvider`, `useToast`.
- **App layout**: `Header` (`homeHref`, `homeLinkProps`, `nav` and `actions` slots, which wrap on a narrow screen; with no `nav`, the `actions` sit at the end of the row), `Footer` (`brand` replaces the linked lockup and its link is the consumer's; `tagline`; link columns as children; `line`, one line of the consumer's own under both regions), `Nav` (`links`, each with `linkProps`), `PageHeader` (`title`, `level`, `breadcrumb`, each crumb with `linkProps`, `breadcrumbLabel`, `status`, `description`, `actions`, `className`), `Rail` (`sections`, each with `linkProps` and `icon`, `label`, `footer`) and `SectionShell` (`rail` slot, `links`, `label`, the content as children); app: `DisplayControls`, `DisplayChoices`, `SplitView`, `StickyBar`, [`Tabs`](#tabs).
- **Records**: `DescriptionList` (label–value pairs as a `<dl>`, in as many 12rem columns as its width holds; an empty value shows an em dash), `Checklist` (items done or not done: read-only, each draws its mark and says its state in hidden words, `doneLabel` and `notDoneLabel`; with `onToggle`, each is a native checkbox); app: `DataTable`, `EntityRef`, `ContributorCard` (a person's photo, name, role, flavor chip and bio, whose bio floats open on hover or focus until Escape; the floating card is portaled into `<body>`, so import `tokens.css` and set the theme on `:root`, not on a wrapper).
- **Review and provenance**: `Attribution` (where one value came from, as below), `Timeline` (what happened to one record, as below), `TextDiff` and `ListDiff` (what only one of two versions holds, struck through or underlined, as below); app: `Compare` and `differingFields`, `CommentThread` (what people said about one thing, as below).
- **Charts**: `scaleLinear`, `scaleLog`, `scaleTime` and `scaleBand` (functions that map data to pixels: `scale(value)`, with `domain`, `range`, `ticks(count)`, `format(value)` and `invert(px)`; the band scale has `keys` and `bandwidth` in place of the last three, and its `scale(key)` is the band's start). `scaleLinear`'s ticks fall on 1, 2 or 5 × 10^k, and its `nice` option widens the domain to them. `scaleLog`, over a domain above 0 (else a `RangeError`), ticks 1, 2, 5 per decade across up to three decades, and on powers of ten beyond; `count` does not change them, and a domain inside one decade has few; pass your own `ticks` there. `scaleTime`, over UTC, ticks on the starts of a day, a week (Monday), a month, a quarter or a year, whichever is nearest the spacing `count` asks for; its `format` always writes the full date, so pass your own `format` for coarser labels. `format` writes numbers and dates as `locale` does (`en-GB` by default), the same on the server and in the browser. A zero-width domain maps to the middle of the range and has its one value as a tick. A scale is frozen); the chart parts, SVG placed in px by those scales and painted in the series and ink roles: `Axis` (`scale`, `side`, `bottom` or `left`, `label`, `grid`, and `plot`, the plot's size, else the SVG viewport it sits in) thins its ticks to 48px apart along the bottom, further for wider labels, and 20px along the left, and labels every key of a band scale, which it takes on the left side only. Without `plot` it spans the SVG it sits in, which needs `overflow: visible`, since its labels draw outside it. Given `ticks` or `format`, it uses them and never the scale's: pass `ticks` where the scale gives too few, as `scaleLog` does inside one decade, such as a hazard ratio's 0.8 to 1.25, and pass a time axis a `format` matched to its tick step, so yearly ticks read `1990`, not `01/01/1990`. `PointMark` (`x`, `y`, `shape`, a `circle`, `square`, `diamond` or `triangle`, and `size`, never under 8px) and `IntervalMark` (`x0`, `x1` and `y`, or `y0`, `y1` and `x`, with `open` at the `start`, `end` or `both` for an arrowhead in place of a cap) take `series`, 1, 2, 3 or `'ink'` for a summary. `ReferenceLine` is a dashed line at `x` or `y` with an optional `label`, across the SVG it sits in, which needs `overflow: visible`, since its label draws outside it. `Legend` (`items`, each a `label`, `series` and `shape`, and `label`, "Legend") lists each series' shape in its colour beside its words. Under forced colours every part draws in a system colour; app: `ChartFrame` (`label`, its accessible name; `height`; `margin` around the plot; `marks`, each focusable mark's words in reading order; `table`, required, the same data as a table; `legend`; `tableLabel`, "Show the data as a table"; `hint`, "Arrow keys move between marks"; `initialWidth`, 640; and `children`, a function of the plot's `{ width, height }` that draws it) is a figure: the legend, the chart as one tab stop named by `label`, a line under it showing the words of the mark in focus, under the pointer or tapped, and `table` in a closed `<details>` that opens with no JS and shows in print. On the server it draws at `initialWidth` behind a `viewBox`, scaled to its box; hydrated, it redraws at its container's width. The plot is an SVG of the plot's size that its parts may draw outside, so `Axis` and `ReferenceLine` need no `plot` in it. `ChartMark` (`index` into `marks`, `hit`, the box `{ x, y, width, height }` that takes the pointer, grown to 24px each way about its centre, and the mark as `children`) is each focusable mark: Tab enters on the last active mark, ← and ↑ move to the previous, → and ↓ to the next, Home and End to the ends, and Tab leaves. In development the frame warns when its `ChartMark`s number other than `marks`. A chart drawn without the frame has neither keyboard nor table.
- **Evidence**: `MatchBadge` (how a place lands on the paper in hand), `Excerpt` (one place, its quote and context), and `resolutionOf` with the evidence model's types, as below; app: `SourceRef` (the words that carry evidence, previewing it), `Backlinks` (what else cites a place) and the [PDF](#pdf) reader, `ReviewLayout`, `ReadingLayout` and `AuditLayout`, at `@metacensus/library-ui/pdf`.
- **Public site**: the chrome, `SiteHeader` (`currentPath`, `origin`, `actions`) and `SiteFooter` (`origin`, `line`; its lockup is `EvidenceConsensus`), as [Layout](#layout) says; `OrganizationJsonLd`, the formatters `formatRis`, `formatBibtex` and `formatCitationText`, the [organization's facts](#organization-facts) and the site links; app: `CiteThisPage`.

Entries with no family directory belong to a family all the same: `tokens.css`, `fonts.css` and `styles.css` to Ground, `pdf.css` to Evidence, and `marks/*.svg` to Glyphs and marks.

Within a family, each component is in one of two layers:

- **Static** (`src/<family>/`): the server's HTML does the component's whole job. A reader with no JavaScript gets its content and its function; JS, where present, only enhances, as `Reveal`'s motion or `LoadingState`'s announcement. A callback you pass, such as `onClick` or `onToggle`, is your JS, not the component's.
- **App** (`src/<family>/app/`): part of its job waits for hydration, such as opening, filtering, choosing or theme switching, or it renders nothing useful on the server. It still renders on the server without throwing.

A static component never imports an app component, and a lint rule fails one that does. The main entry exports both layers. A module that renders nothing, such as the PDF anchor, sits in the static layer.

- Marks take `variant`: `auto` (the default: Deep Royal Purple on a light ground, Soft Lavender on dark, one flat colour), `solid` or `reversed`. Mark usage is in [TRADEMARKS.md](TRADEMARKS.md).
- `LogoArrowMorph` is a pure function of `progress`, 0 the mark and 1 the arrow; whatever places it owns the timing. Keep it horizontal.
- `Nav`'s mobile menu and `Rail`'s fold are a checkbox and CSS, so they work without JS. Once hydrated, following a link in one closes it, as a page load does; a click with a modifier leaves it open.
- A link that a client router handles takes the router's props as `LinkProps`: an item with an `href` takes `linkProps` beside it, and a named link with a `<name>Href` prop takes `<name>LinkProps` (`Header`'s and `NotFound`'s `homeLinkProps`). The element spreads them onto its anchor first, so its own `href`, `className` and children win. A router's active state goes to the element's `current`, which sets `aria-current="page"` and wins; where the element has no `current`, or `current` is unset, an `aria-current` in `linkProps` passes through.
- `PageHeader` opens a task page and renders inside `main`, so its `<header>` is not the page's banner; it sets no outer margin or width. `title` is the page's one heading, an `h1` unless `level={2}` where the `h1` is elsewhere. `breadcrumb` lists the ancestors only, outermost first, each a plain link: the heading below it is the page, and one ancestor is the way back. `breadcrumbLabel` names the nav ("Breadcrumb"). `status` is one status chip beside the title, `description` a sentence on what to do here, and `actions` the page's buttons and menu, the primary last. It takes the inline size its parent gives it (in a flex row, `flex: 1`), since as a size container it collapses in a content-sized parent. Below 36rem of its own width the actions wrap under the description and the status under the title; above it, actions too wide to sit beside the title wrap under it.
- `Button` takes `variant` (`ref` reaches its `button`, or its `a` with `href`): `primary` (the default; one per view), `secondary`, `text`, `danger` or `inverse`. A solid Garnet fill marks only a risky action: one that destroys, discards, revokes or cannot be undone. A vote, a filter or a choice between options is not risky. `inverse` is a white fill for the call to action on a `--mc-fill-solid` or `--mc-night` ground, where `primary` is the ground's own colour or nearly so. Use it on those grounds only: it reads the same in light and dark, and `secondary` inside `.dark` is its quieter sibling.
- `CreateButton` is a page's one create action, fixed at the bottom-end corner (the bottom left in a right-to-left page) as a rounded square no other button uses: `label`, its words beside a plus (`icon` replaces `PlusIcon`) shown from 36rem of viewport width, and its accessible name at every width, below which it is the icon alone. `onPress` renders a `<button>`; `href`, with `linkProps` spread first so its own `href` and class win, renders a link that works without JS. Render it once, last in the page's main content, never inside an element that sets `container-type`, `transform` or `contain` (`PageHeader` and `Card` do), which would stop it being fixed to the viewport. Its own box leaves 5.5rem at the foot of whatever scrolls, a following `Footer` clears it, and a toast region stacks above it. It hides under a modal `Dialog`, `ConfirmDialog`, `Drawer`, `Menu` or `Popover`, and under any `inert` ancestor, and returns when it closes. Use a `Button` in the `PageHeader`'s `actions` for any other action, and not beside `CiteThisPage`, which belongs to a public reading page.
- `IconButton` is a `Button` showing only a drawn icon, `icon`, 1.5rem in a 2.5rem square; `label` is both its accessible name and the `Tooltip` over it. `variant` is `secondary` (the default) or `text`, and `href`, `onClick` and the rest are `Button`'s. `pressed` makes it a toggle with `aria-pressed`, and its label stays as it toggles: a confirmation such as "Link copied" is a status message, never a rename. `Tooltip` (`label`, a string, and one focusable child) names any other icon-only link or trigger: `label` is the child's `aria-label` and the words shown 500 ms after the pointer rests on it, or at once on keyboard focus, until Escape, blur or the pointer leaves both. A tooltip names and never describes: the child gets an empty `aria-describedby` and the tooltip is `aria-hidden`, so a screen reader hears the name once. It floats on the float tokens, portalled to the end of `<body>`; until hydrated the child is named but shows no tooltip.
- `Notice` takes `tone` (`ref` reaches its `div`): `alert` (the default, which reads the `--mc-alert-*` roles), `info` (the blue tint) or `success` (the purple tint fill with the accent ink, since the palette has no green). It renders `role="note"`; pass `role="alert"` for an error.
- A fact, a state or an event has one element each. `Notice` says a fact about the page, in place, for as long as it is true; a screen reader reads it where it stands, and with `role="alert"` announces it once. `StatusLine` says the state of one thing beside its control, for as long as that state holds; a screen reader hears each change politely, and a failure at once. A Toast says an event, once, from one region per app, and goes away; a screen reader hears it politely. A failure a toast reports is also said in place, by a `StatusLine` or an `ErrorState`.
- `StatusLine` (`ref` reaches its outer `div`) takes `state` (`idle`, `busy`, `done` or `failed`), its words as `children` (required: a state is never a colour or a glyph alone) and `fix`, usually a `Button`, shown only when `failed`. Both live regions are in the page in every state: the words sit in a `role="status"` region, and move to a `role="alert"` region when `failed`, so the failure is announced; the fix follows them outside both, so it is the next Tab stop and is not read as part of the announcement. `busy` draws `ProgressIcon`, which `still` stops, `done` `CheckIcon` and `failed` `AlertIcon`; `idle` draws none. Its `id` passes through, so the control it reports on points at it with `aria-describedby`. It sets no outer margin or width; its parent places it, outside any container it would disable.
- `ToastProvider` wraps an app's root once and renders its one toast region, portalled to the end of `<body>` at the bottom-end corner (the full width less the gutters on a phone) and named by `label` ("Notifications"). `useToast()`, under it, returns `{ show, dismiss }`, and throws outside one. `show({ id, title, body, tone, action })`, its argument typed `ToastInput`, returns the toast's id; `tone` is `info` (the default), `done` or `failed`, and `done` draws `CheckIcon` and `failed` `AlertIcon`. `show` with an `id` already shown replaces that toast in place, as "Export started" becomes "Export ready"; `dismiss(id)` removes it. A toast without `action` goes 6 s after it is shown; one with `action` (`label`, `onAction`) stays until it is dismissed, acted on or replaced. Every timer pauses while the pointer is over the region, focus is inside it or the document is hidden. At most three show; a fourth drops the oldest. A hidden polite status region announces each toast's title and body once, and showing one never moves focus; when a focused toast leaves, focus moves to the toast after it, else back to what was focused before the region. Each toast's dismiss is an `IconButton` drawing `CloseIcon`, named by `dismissLabel` ("Dismiss"), and its surface reads the float tokens. Library elements never raise toasts: the app does. A toast's action is a shortcut to something reachable in the page, as Undo beside a Restore, never the only way to it. In Astro, a page that raises toasts renders its interactive part as one island under one `ToastProvider`. A toast raised while a `Dialog` or `Drawer` is open can be neither reached nor announced, since the modal hides the rest of the page: raise it after the modal closes.
- `StickyBar` sticks its children to the `top` (the default) or the `bottom` of the viewport (`side`, `className`): a long page's steps or its actions. Keep one per side per page, in content the page itself scrolls: not inside an element that scrolls or clips (`overflow` other than `visible`), and not beside the Astro `Header`'s section bar, which already sticks at the top. The bar has no role; wrap steps in your own `nav`, which lays out its own row, since the bar's wrapping row and gap reach only its direct children. The side facing the content ends in a 1.5rem strip no control sits in, so a control half under the bar's edge keeps its distance from the bar's own controls. Once hydrated it publishes its border-box height in px as `--mc-sticky-bar-top` or `--mc-sticky-bar-bottom` on the root, and removes it on unmount; read one to offset your own fixed element. The page's scroll padding reads both, so a focused control, or a `#` link's heading, stops clear of the bars; it drops to 0 while focus is inside a bar, so tabbing through a bar never scrolls the page. A control the padding still leaves under a bar is scrolled clear. While a bottom bar is on the page, `DisplayControls`, `CiteThisPage`, `CreateButton` and the toasts rise above it. Hydrate it with `client:visible`; without JS it still sticks, but a focused control may scroll under it.
- `Reveal` (`as`, `delay` in ms) fades its children in and lifts them the first time they scroll into view; a row staggers by giving each a larger `delay`. Its content shows with no JS, at once under `still`, when focused and in print; under `client:visible` it would hydrate in view and show plainly.
- A view's states: `LoadingState` (`label`, drawn on the server and announced politely once it mounts, over `lines` placeholder bars that `still` stops), `EmptyState` (a message, a `title` and an `action`, usually a `Button`) and `ErrorState` (an alert `Notice`, with a retry button when `onRetry` is given; `retryLabel` replaces "Try again"). Put `aria-busy` on the region the view is filling, not on `LoadingState`, where it would silence the label.
- `NotFound` is a route's not-found content: a `title` ("Page not found"), an `<h1>` unless `level={2}` where the `h1` is elsewhere, the message as children, a primary link to `homeHref` (`/`, with `homeLinkProps`) reading `homeLabel` ("Go to the home page"), and `actions`, more `Button`s in its row. It draws no landmark, so render it inside the host's layout, from an Astro site's `src/pages/404.astro` or a React router's catch-all route, which set the 404 status. It offers no "Go back": that needs JS, and fails for a visitor who came from another site.
- `Dialog` is a native `<dialog>` opened with `showModal`: `open` is yours, `onClose` fires when Escape, the close control or a press on the backdrop closes it (not when `open` goes false), and focus returns to what opened it. Give it a `title`, its heading and name, or a `label`; `closeLabel` replaces "Close", and `closeControl={false}` leaves no close button, so Escape and a press on the backdrop are the ways out. Size it with `className`. `backdropClose={false}` leaves a press on the backdrop doing nothing. `busy` holds it while a step runs: Escape, the backdrop and the close control do nothing, the close control is `aria-disabled` and the dialog `aria-busy`, and focus stays where it is; `open` going false still closes it.
- `ConfirmDialog` is a `Dialog` that asks before a step: an `alertdialog` with `open`, a `title` (the question, "Send task 4 to QC?"), its body as `children` (required: what will happen, which describes the dialog), `confirmLabel` (the step, in words), `cancelLabel` ("Cancel"), `danger`, `onConfirm` and `onCancel`. Its only buttons are Cancel and the confirm (Close alone in the refusal form), which is `Button`'s `danger` variant when `danger` is set: use it for a step that destroys or discards. With neither `confirmLabel` nor `onConfirm` it states a refusal (the `title` says what cannot go ahead, the body why) and its only button is Close, `cancelLabel` defaulting to "Close"; one without the other, `danger` without a confirm, or a literal empty `confirmLabel` does not type-check. Focus opens on the first button, so a second Enter does not take the step. `onCancel` fires once for Cancel, Escape and a press on the backdrop; `open` is yours, so set it false in `onConfirm` and `onCancel`. It shows no busy state: the step's result is a `StatusLine` after the `Button` that opened it. A step is a `Button` that opens a `ConfirmDialog`, never a click on a `Stepper`, which only shows where the record is.
- `SearchInput` is a native search input with a clear button, an `IconButton`: `label`, or `aria-label` where the context already names it; `defaultValue`, or `value` with `onChange`, which reports each value as the user types and `''` once on a clear; `clearLabel` replaces "Clear search". The clear button, or Escape, empties it and keeps focus in it; in an empty input Escape passes on, so inside a `Dialog` a second Escape closes it. `className` goes to the wrapper, and every other input attribute, `name` among them, to the input. Unhydrated it is a plain labelled input that submits with its form; reporting and clearing need JS.
- `TextDiff` compares two versions of one text, word by word, where a field's text was edited: what only `before` holds is struck through, what only `after` holds underlined, and a change in spacing alone is not marked. `ListDiff` compares two versions of one list, where items were added to or dropped from a set: items are strings or `{ key, label }`, compared by key and each key unique within its list, so an item both hold is not marked wherever it sits, and a marked item leads with `MinusIcon` or `PlusIcon`. A value replaced whole, such as a verdict, is shown whole in each version, not struck. Both take `show`, `inline` (the default), `before` (the first version and its removals) or `after` (the second and its additions), and `words`, the hidden words that open each mark for a screen reader, `{ removed: 'removed', added: 'added' }` by default. Colour sits on top of the line, so a mark holds in forced colours. Past 1,000 changed words, punctuation and spaces, a text is marked removed whole and added whole.
- `Attribution` sits beside one value and says, in time order, each step that made, changed or checked it: `steps`, each a `kind` (`made`, `changed` or `checked`), an `actor`, a person (`{ kind: 'person', name }`) or a tool (`{ kind: 'tool', name }`, its version in the name), `at` (a `Date` or an ISO 8601 string), `verb` (Made, Changed or Checked by default) and `value`, what the step left or checked. A step reads "Extracted by extractor v3 (tool): 42%, 1 Dec 2026, 08:00 UTC": a tool's name is followed by `toolLabel` ("tool") and its step is quieter, a person's name stands alone, and the mark beside each, initials or `ToolIcon`, is decoration. A StatusChip says each flag the steps raise, read from their kinds and values, never from `verb`: a person's `changed` step whose last earlier `made` or `changed` step was a tool's (neutral, `personChangedLabel`), a tool's `made` or `changed` step whose last earlier one was a person's (caution, `toolReplacedLabel`), and a last `checked` step before a `made` or `changed` step whose `value` differs from the checked one, or where either has none (caution, `staleCheckLabel`). A time reads date, time and zone in `timeZone` (UTC by default), or, given `now`, relative to it ("yesterday", "3 hours ago"); it reads no clock and no reader's zone, so the server and the browser write the same words; an `at` that is not a valid instant, or an unknown `timeZone`, throws a `RangeError`. `label` names the chain ("Where this value came from"). Below 30rem of its own width the steps stack one per line; above, a drawn chevron sits between them. It takes the inline size its parent gives it, as `PageHeader` does.
- `Timeline` lists what happened to one record, in time order and read-only: `events`, each an `id` (its key), `at` (a `Date` or an ISO 8601 string), an `actor` (as on `Attribution`), `act` (what the actor did, said after its name: "answered the task") and `detail` (a second line: the answer, a change in words, a link to a thread); `label` names the list; `order` is `oldest` (the default) or `newest`, ties keeping the order given. An event reads "A. Example answered the task, 2 Dec 2026, 14:05 UTC"; a tool's name is followed by `toolLabel` ("tool") and its event reads in `--mc-ink-secondary` where a person's reads in `--mc-ink`. It renders no button or input: the only Tab stops in it are links you pass in `act` or `detail`, such as `<a href="#thread-1">` to a thread's anchor. Times follow `now` and `timeZone` as on `Attribution`. Where one value came from is `Attribution`.
- `CommentThread` holds what people said about one thing, beside or under it, open until someone resolves it: `about`, the thing, its heading at `level`; `comments`, each an `id`, an `author` (a person, as on `Attribution`: a tool's comment does not type-check), `at` and a `body`, shown in time order; `resolved`, `{ by, at }`, by a person, absent while open; `defaultOpen`, a resolved thread unfolded on first render; and `id`, its anchor, which a link such as a `Timeline` event's reaches and outlines. It is a `Card`: open, with the StatusChip "Open"; resolved, a collapsible one folded to "Resolved" and who resolved it and when, its comments and Reopen (`onReopen`) inside the fold, which opens with no JS. Given `onReply` and `me`, the person replying, it has a reply box, "Your reply", under the comments, then Reply and a `StatusLine`: "You reply as …" until a send, then "Sending your reply", "Reply sent" once `onReply`'s promise resolves and the box empties, or "Not sent. Your reply is still here." once it rejects, the text kept and "Try again" sending it again. An empty reply sends nothing and says "Write a reply first." in the field. Given `onResolve`, Resolve reads "Reply and resolve" while the box holds text, and sends the reply first; the line says "Resolving the thread", and "Not resolved. The thread is still open." if its promise rejects. One callback runs at a time: a press while a reply, resolve or reopen is pending does nothing. Resolving moves focus to the folded thread's summary, and reopening to the reply box; a rejection leaves focus where it is. Each of those words is a `…Label` prop with that English default (`openLabel`, `resolvedLabel`, `replyLabel`, `resolveLabel`, `replyAndResolveLabel`, `reopenLabel`, `yourReplyLabel`, `emptyReplyLabel`, `retryLabel`, `sendingLabel`, `sentLabel`, `notSentLabel`, `resolvingLabel`, `notResolvedLabel`); the two templates, "You reply as …" and "Resolved by …", are fixed, as `Attribution`'s "… by" is. With no callbacks it is read-only: no form and no button. Times follow `now` and `timeZone` as on `Attribution`. Whether open threads hold up a step is the app's rule; what happened to the record is a `Timeline`.
- The evidence model describes what points into a paper as four flat lists, as a store holds them and a server sends them: `Evidence = { sources, places, subjects, links }`. A `Source` is a paper by its `sha256`, with its `title`, its short in-text `cite` ('Example et al. 2026') and, where a layout reads it, `pdf`. A `Place` is a part of one source, its `source` the source's `sha256`: its `anchor` when one is known, else a `page`, else nothing; its quote is the anchor's `TextQuoteSelector`, so none is stored beside it, and `quote` holds only words sought and not anchored; `describes` says what a region shows; `resolution` is the app's own word for how it lands. A `Subject` is what cites, a claim's sentence or a value ('1,284') as `text`, with an optional `label` ('Cohort size'); a `Link` joins a `subject` to a `place` with a `relation`, the app's word ('supports'), shown and never computed on. A `Resolution` is `exact`, `approximate`, `page` or `missing`. `resolutionOf(place, landed)` reads it: `exact` for an anchor on the place's own source with no confidence or confidence 1; `approximate` for a confidence below 1, an anchor on another sha, or `landed` of `reanchored`; `page` for a page and no anchor, or `landed` of `orphan` with a page; `missing` otherwise. An app's `resolution` is kept, and `landed`, the `PdfResolution` status a reader gave it in the file in hand, may lower it and never raises it. None of this loads pdf.js.
- `MatchBadge` says how a place lands, as a `StatusChip` whose words and tone mean the same in every app: `resolution` `exact` (positive, "Exact"), `approximate` (caution, "Approximate"), `page` (caution, "Page 2 only", from `page`) or `missing` (problem, "Not found"). `exactLabel`, `approximateLabel`, `pageLabel` (`{page}` stands for the page; given none, it and the space before it go) and `missingLabel` say them otherwise. It says landing only: whether a place is a quote or a region is the `Excerpt`'s to show.
- `Excerpt` shows one place in a paper as a `figure`: the anchor's quote, framed by its `prefix` and `suffix` in `--mc-ink-secondary`, else `place.describes`, else "Only page 2 was found, not the words" (`pageOnlyLabel`), else "Nothing in this paper matches" (`missingLabel`); either sentence is followed by the words sought, `place.quote`, when it holds them. Its caption holds the `MatchBadge` for `resolution` (`resolutionOf(place)` by default), whose words are Excerpt's `badgeExactLabel`, `badgeApproximateLabel`, `badgePageLabel` and `badgeMissingLabel`, the `source`'s `cite` when given, and "p. 2" (`pageLabel`) or "no page" (`noPageLabel`); the page is the place's own, else its anchor's first quad's. `children` follow the caption, such as an `Attribution` of who found the place. The paper itself is `PdfReader`, a crop of it `PdfPage`.
- `SourceRef` is the words that carry a claim's or value's evidence, or a note's number, saying where it is. `evidence` and `subject` (a `Subject`'s id) name the places, `children` the words. Its underline says what the places hold: solid when any is found in the paper, dashed when only a page is known, dotted when nothing was; and its description, present before any hover, says it in words: "1 place", "3 places" (`summaryOneLabel`, `summaryManyLabel` with `{count}`), "page 2 only, no exact place" (`summaryPageLabel`, `{page}`) or "not found in the paper" (`summaryMissingLabel`). Hover, keyboard focus or a long press previews it as `EntityRef` does: the summary, at most two `Excerpt`s, found places first, and "and 1 more" (`moreLabel`, `{count}`); Escape closes it. A click or Enter calls `onOpen(subject)`, else the layout it sits in opens it, else shows the preview; given `href`, it is a link instead, and `linkProps` passes it a router's attributes as `Card`'s do. `look="note"` draws `children` as a bracketed superscript and takes a required `label` ("Note 1") as its name; for `words` the words are the name. A subject with no place renders `children` plain, a note's still bracketed. It activates through React Aria's press, so a click that follows a long press on a touch screen opens nothing. It takes Excerpt's eight words under the same names and passes them to its previews, so one translation table spreads onto both; the type of all thirteen is `SourceRefWords`. A layout marks the ref it has open with `aria-current` and lowers a place's badge to what its reader found, through a context internal to the package.
- `Backlinks` (`evidence`, `place`, `except`, `label`, `onOpen`, and `SourceRef`'s words) lists each subject linking to the place but `except`, once, in link order: a `SourceRef` over "label: text" or the sentence, then its relations' words, "supports", joined by ", ". The `label` names the list and is not a heading, since its level depends on where it sits. It renders nothing when no other subject is left. A row opens through `onOpen`, else the layout it sits in, else its preview.
- `Compare` lays two versions of one record field by field, and keeps one version of each field that differs where it is shown. `versions` names the two, each `name` (heading its column), `pick` (the option that keeps it) and `only` (heard before a mark only it holds, `only in ${name}` by default). `fields` each take an `id`, a `label` and two `values` of a `kind`: `value`, shown whole and unmarked in each version, through `render` where given; `text`, marked as `TextDiff` does, in one inline line where both versions keep two thirds of their words; `list`, as `ListDiff` does, by which keys it holds. Each differing field shows the StatusChip "Differs" until a version is kept, then "Resolved", and a `SegmentedControl` named "Keep for {label}". It is controlled: `value`, the version kept by field id, `'a'` or `'b'`, a field absent unresolved, and `onChange`. `level` sets each label's heading and the fold's title; `keepAll`, two buttons' words, keeps every differing field's first or second version, shown when two or more differ. The fields that match fold into one collapsible `Card`, and a `StatusLine` at its end counts what is resolved. Below 40rem of its own width each field stacks, each version under its name. It sets no outer margin or width. `differingFields(fields)` gives the ids of the fields that differ: a value at all, a text by more than spacing, a list by which keys it holds, whatever their order. A save refused because another person saved first goes through it: the app's `StatusLine` goes `failed`, saying who saved and when, with the fix `<Button variant="secondary">Compare with theirs</Button>`. Where `differingFields` is empty, the app saves again without asking; otherwise the fix replaces the form with a heading, "Your save was refused", which takes focus, then `Compare` with yours first, then the app's Save `Button` and `StatusLine`. Save holds until every differing field has a version kept, its `StatusLine` saying how many are left, then the app saves the kept versions over the one that won.
- `DataTable` filters, sorts and pages rows held in memory, or paged from a server: `label` (its accessible name), `rows`, `rowKey` and `columns`, each `key`, `header`, `value` (what it sorts and filters by; `row[key]` unless set), `render` (what its cell shows, where that differs), `description` (what the column holds: its header is dotted and its button reads the text as its description), `sortable`, `hidden` (until the column menu shows it), `facet` (filters from its header by the column's values, as checkboxes with each one's row count: `true` derives them from `rows`, an array gives them), `facetCounts` (each value's count, which DataTable computes in memory and, with `total`, takes from you) and `textFilter` (filters from its header by text the value contains). A column that filters or has a `description` is one header button that opens a panel holding its description, its Sort and its filter, so it sorts from the panel rather than by a click. `sort`, `filter`, `pageSize`, `visibleColumns`, `facets` (`Record<columnKey, string[]>`), `textFilters` (`DataTableTextFilters`, `Record<columnKey, string>`), `selected` (row keys, with `selectable` for a checkbox column) and `page` (zero-based) each take a default and an `on…Change`, controlled when given; `onOpen` (a click or Enter on a row; while rows are selected a click selects instead); `total` (`rows` is then the current page, DataTable applies no filter, facet, sort or slice and reports each change for the caller's query, so give facets their values and, for counts, `facetCounts`); `sort={undefined}` is given, and holds the rows' own order; `filterLabel` names the filter's input (`Filter rows` unless set), `pageSizes` sets the page-size choices, `loading` shows `LoadingState` and `empty` replaces "No rows.". The filter matches any visible column's value, ignoring case and accents. Hiding a filtered column clears its filter; a filter given by prop on a hidden column still applies. A change of filter, facet, text filter, sort or page size returns to the first page; hiding a filtered column keeps the page. Its first page renders with no JS as a table; its filter, sort, column menu and pager need hydration. The column menu is a `Menu`, so it carries `Menu`'s limit inside a `Dialog`.
- `Drawer` is a modal panel that slides in from the `start` or `end` edge (`side`, `end` by default) and spans the viewport's height: `open` and `onClose` as on `Dialog`, a `title` or a `label`, and `closeLabel`; size it with `className`. Focus stays inside it until it closes, then returns to its opener. It renders nothing on the server, so render it in a hydrated island (`client:load`) beside its opener. `still` stops its slide.
- `Menu` and `Popover` open a panel from a trigger button, which takes `trigger` (its content), `label` (its name and its `Tooltip`, where the content is an icon alone), `variant` (`Button`'s, `secondary` by default) and `align` (`start` or `end`, the trigger's edge the panel lines up with); `className` sizes the panel. The panel opens below the trigger, or above it where there is no room, and stays inside the viewport. It is portalled to the end of `<body>`, so it reads the page's theme, not a `.dark` wrapper's. Until hydrated the trigger does nothing: render both with `client:load` or `client:visible`.
- `Menu` takes `items`, each `id`, `label` and `disabled`, or a section of them under a `title`, and calls `onAction` with the chosen `id`. With `selected` and `onSelectionChange` its items are checkboxes, and a toggle reports the new set of ids; with `selected`, a toggle also calls `onAction`.
- `Popover` holds any content, `children`, in a dialog named by its trigger, or by `label`.
- `EntityRef` links a thing a sentence names to the app's page for it: `href`, `kind` (the app's word for it, such as Paper, Task or Person) and the name as `children`, a string. The kind opens the link's accessible name and is not shown: "Paper: Genotype-guided fluoropyrimidine dosing". With `facts`, its lines, or a `status`, `{ tone, label }` drawn as a `StatusChip`, the link previews them: hover or keyboard focus opens the preview after 600 ms, and a long press does on a touch screen. It shows the kind atop the name, each fact and the status, placed and drawn as a `Popover`'s panel, and while it is open it describes the link. The pointer may cross onto it, Escape closes it, and a click, a tap or Enter follows the link. With neither it is a plain link. `linkProps` reach the anchor, so an `onClick` there may prevent the navigation. Until hydrated it is the link alone.
- `SplitView` lays two panes side by side, `start` and `end`, each a region named by `startLabel` and `endLabel` that scrolls on its own. It fills the block size its parent gives it, so the parent sets a height. The divider between them is named `startLabel` and sets the start pane's share, held between 30% and 75%: drag it; press it to step to the next of 30%, the default and 75%; or focus it and press ArrowLeft and ArrowRight (2%, with Shift 10%), Home and End (30% and 75%) or Enter (the default). `defaultShare` (0.5) is clamped into that range. The share is remembered under `storageKey`, which is required: pages sharing a layout share a key. The server renders `defaultShare`, and the remembered share applies once it hydrates (`client:visible`). Under 40rem of its own width the panes stack, `start` first, and the divider is not shown.
- `Button` and `Notice` follow the guidelines' illustrated Actions and Callout patterns. Those patterns do not bind yet: the guidelines have yet to state their shape.
- Display: inline `displayScript` in `<head>` so the stored choices are on `<html>` before first paint. It also marks a pointer press, so a radio a click focuses rings only where the browser grants `:focus-visible`; without it, such a radio rings until focus leaves. `DisplayControls` is a round icon button fixed at the viewport's bottom-left corner; pressing it grows the button into a panel with the theme (`system`, the OS, `light` or `dark`) and a switch that stops animations. Render it once, from the layout; the panel may cover content on a phone. `DisplayChoices` is the same theme and switch in flow, for an app that places them itself, and may be mounted beside `DisplayControls`. `useTheme` and `useStill` read and set the same choices. Stopped animations put `still` on `<html>`, whether the viewer chose it or the OS prefers reduced motion, so a page styles its own animations from `:root.still`. With no stored choice the theme and `still` follow the system.

```astro
---
import { Header, Nav, Button, displayScript } from '@metacensus/library-ui'
---
<head>
  <script is:inline set:html={displayScript} />
</head>
<Header>
  <Nav slot="nav" links={[{ href: '/research', label: 'Research' }]} />
  <Button slot="actions" href="/join">Join</Button>
</Header>
<Button variant="danger">Delete account</Button>
```

`CiteThisPage` takes a `citation` (`title`, `authors` as `Family, Given`, an ISO `date`, `publisher` and `url`) plus `risHref` and `bibHref`, and renders a round `Cite this page` button fixed at the viewport's bottom-right corner, mirroring `DisplayControls` at the bottom-left. Pressing opens a panel above it with the citation as text and a download link to each file. Render it once per page, from the layout, and hydrate it alone (`client:load`); it renders nothing when `citation.url` is empty. The page owns the URL and its permanence. The formatters are pure functions: a page writes the two files at build and links to them.

```astro
---
// src/pages/a-page.astro
import { CiteThisPage } from '@metacensus/library-ui'
import { citation } from '../citation'
---
<CiteThisPage client:load citation={citation} risHref="/a-page.ris" bibHref="/a-page.bib" />
```

```ts
// src/citation.ts
export const citation = {
  title: 'A page',
  authors: ['Doe, Jane', 'Roe, Richard'],
  date: '2026-11-10',
  publisher: 'MetaCensus',
  url: 'https://example.org/a-page',
}
```

```ts
// src/pages/a-page.ris.ts, and the same with formatBibtex in a-page.bib.ts
import { formatRis } from '@metacensus/library-ui'
import { citation } from '../citation'
export const GET = () =>
  new Response(formatRis(citation), {
    headers: { 'Content-Type': 'application/x-research-info-systems' },
  })
```

In `.astro` files, pass `Header`'s `nav` and `actions` as named slots; JSX props there fail the build.

### The Choice family

Four controls pick among options with one shape of props. A builder first asks whether the control changes where the reader is, which is navigation, or what is chosen, which is this family:

| Element                  | When                                                            | Picks | Keys                                    |
| ------------------------ | --------------------------------------------------------------- | ----- | --------------------------------------- |
| `SegmentedControl`       | two to five short options, the effect at once, as a row         | one   | one Tab stop; arrows choose             |
| `RadioGroup`             | many options, or long plain labels, in a form                   | one   | one Tab stop; arrows choose             |
| `ChoiceCards`            | a few options that each need a sentence, each carrying its tone | one   | one Tab stop; arrows choose             |
| `ChoiceCards` `multiple` | any number of options that each need a sentence                 | any   | a Tab stop each; Space toggles          |
| `ToggleGroup`            | any number of options, each on or off, as separate pills        | any   | a Tab stop each; Space or Enter toggles |

Each takes `label`, which names the group; `options`, each a `value`, a `label` string (its accessible name, so its width and words hold) and `disabled`, with `RadioGroup`'s `description` beside them; `defaultValue`, or `value` with `onChange`, which is typed by the options' values and fires once per change, where `value={null}` is controlled with nothing chosen; `name`, what a form submits, generated when absent on the radio groups, while `ToggleGroup` submits nothing without it; `disabled`, for the whole group; `aria-describedby`, which inside a `Field` follows its description and, unless you set it, is its error; and `className`.

The ones that pick one are native radios in a `fieldset` under a `legend`, so an Astro page renders them with no `client:` directive and no JS: a click or an arrow key checks an option, Tab leaves the group, and the form submits `name=value`. Hydrate one (`client:visible`) where the page reacts to `onChange`. `ChoiceCards` with `multiple` is native checkboxes in the same fieldset, so it renders with no JS: a click or Space toggles a card, each card is a Tab stop, and the form submits `name=value` for each checked card.

`ChoiceCards` takes, for each option, a `description`, the sentence that says what choosing it means, and a `tone` (a `Tone`, `neutral` when absent), and adds `onCommit`. A card's radio is named by its `label` alone and described by its sentence. A card shows its tone as a bar, its label's ink and a wash, each read from that tone's `--mc-tone-*` roles; a chosen card adds its fill and an outline, which take no room, so no card changes width. Below 24rem of its own width the cards stack, one per row; the cards sit in an inline-size container, so the group has no width of its own and takes its slot's. Arrowing back to the value the group started with and leaving still commits that value. Pass `aria-describedby` the id of a `StatusLine` placed after the group, and a screen reader reads that line when the group is focused. With `multiple`, `defaultValue` and `value` are arrays (`[]` for none), `onChange` reports the checked values in the options' order, and `onCommit` is not taken, because each toggle is already settled.

An app commits on a settled choice, never per arrow movement. Native radios check on every arrow key, so `onChange` fires for each card an arrow passes; saving each would write a change for every option crossed. `onCommit` fires once with the chosen value when the choice is settled: a click, Space or Enter, or focus leaving the group after the choice changed, and never while arrow keys move it. The app saves in `onCommit`, says the save in the `StatusLine` after the group and supersedes a save in flight with the next one.

`ToggleGroup` is the exception: each option is a `button` with `aria-pressed`, so it is an app component that needs `client:load` or `client:visible`. It takes `defaultValue`, or `value` with `onChange`, as arrays of values; `onChange` reports the pressed values in the options' order. With `name`, a form submits one `name=value` for each pressed option and nothing for the rest. A pressed option shows `CheckIcon`, the tint fill and the accent border, in room every option reserves, so pressing moves nothing beside it.

### Tabs

`Tabs` names its views with `label` and takes one of two modes by what it is given, `links` or `panels`; both at once fail to type-check.

- With `links` (`NavLink`s, as `Nav` takes, each with `linkProps`), it goes to another address: a `nav` whose current link carries `aria-current="page"`, an unframed bar with the current link underlined, since the whole page below changes. It renders whole on the server and needs no `client:` directive. `SectionShell`'s links bar is this bar.
- With `panels`, each a `value`, a `label` string and its `panel`, it swaps a view in place: a `tablist` over a framed panel that the chosen tab joins, wrapping React Aria's Tabs, so arrows, Home and End move and choose and Tab moves into the panel. It takes `defaultValue`, or `value` with `onChange`, which fires once per change. Every panel stays mounted, so what is typed in one survives a switch. It needs `client:load` or `client:visible`. An island's props cross to the browser as data, so a `ReactNode` panel cannot be passed through `client:`: panels that hold markup are rendered from inside the consumer's own React island. Hidden panels stay mounted under `display: none`, so content that measures itself must handle a width of 0 until it shows (`PdfReader` does, with a `ResizeObserver`).

Panel mode never changes the address: a view worth linking to is a link-mode tab. A bar wider than its row scrolls itself, but bringing the current or chosen tab into view is done by script, so it happens only once the bar has hydrated. Link mode on a page with no `client:` directive, and `SectionShell`, show the bar scrolled to its start, and a current link past the row's edge is off-screen until the reader scrolls it.

### Icons

A picture that stands for a thing or an action is an icon, and an icon is an SVG, never a text character: an arrow, dingbat, geometric shape, check, multiplication sign, single angle quote or minus sign in source or a CSS `content` value fails `test/icons.test.mjs`, since a font draws it differently on each platform. The library's icons (named under Foundations) each take `label`, `className` and the rest of an `<svg>`'s props:

```tsx
<Button><CheckIcon /> Done</Button>
<button type="button" aria-label="Close"><CloseIcon /></button>
<CloseIcon label="Closed" />
```

Unlabelled, an icon is `aria-hidden`, so the control or the words beside it name it; with `label`, it is `role="img"` named by it. It draws in `currentColor`, so it follows the ink around it, forced colours included, and `--mc-icon-size` sizes it: 1.25em beside text, which is the default, and `1.5rem` in a control that holds nothing else.

An app's own icons follow the same convention, so they sit with the library's: a 24-unit `viewBox`, `fill="none"`, `stroke="currentColor"` at `strokeWidth` 2 with round caps and joins, class `mc-icon`, the `aria-hidden` and `label` rule above, and a credit for the drawing's source, as the library's icons carry in `source`: `Lucide <name>` for a [Lucide](https://lucide.dev) drawing, whose ISC licence `LICENSES/ISC.txt` carries, or `drawn here`. A glyph inside a control may stay a CSS drawing in `currentColor`, as the menu's check, the checklist's mark are, since those hold in forced colours; `AudienceIcon` is a filled brand pictogram, not an icon in this sense.

### Composite controls

A control is the native element wherever the platform does the job: `Dialog` is a `<dialog>`, `Nav`'s menu a checkbox, the form kit native inputs. `Checkbox` and `RadioGroup` draw their native inputs with the class `mc-choice-input`, alike in every browser; an input a consumer places itself takes the class, as a child of an `.mc-choice` row, and its spec calls `expectDrawnChoice` from `browser/rules/choice.ts`. A label in that row, `Checkbox`'s or a `RadioGroup` option's, shrinks to its container: it wraps, and takes an ellipsis where the app sets one. A composite control, whose parts share focus, selection or an overlay, wraps [React Aria Components](https://react-spectrum.adobe.com/react-aria/). React Aria carries its keyboard, screen-reader and internationalization behaviour. Import the control from library-ui, never from React Aria: its props are library-ui's own and its classes are `mc-` classes, so React Aria can change under it.

React Aria is ES modules free of side effects, so a bundler ships it only to a page that imports a composite control. A wrapped control renders on the server like the rest: `test/render.test.mjs` lets React Aria, and its strings package `@internationalized`, read a browser global while rendering only on a line that probes for it (`typeof window`), and throws on any other read, so each wrapped control must render under it.

`title=` is not used: its text shows only to a pointer that rests on the element and is out of reach of a keyboard, a touch screen and most screen readers. One of these does its job:

|                     | Use it for                                               | Holds                                    | Opens on                                           | Screen readers hear                                                            |
| ------------------- | -------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------ |
| `Tooltip`           | An icon-only link or trigger                             | Its name, a string                       | Hover after 500 ms; keyboard focus at once         | The name once, as the control's name; the tooltip is hidden                    |
| `EntityRef` preview | A thing a sentence names, when the app has a page for it | Its kind and name, a few facts, a status | Hover or keyboard focus after 600 ms; a long press | "Kind: name" as the link's name, and the preview as its description while open |
| `Popover`           | Anything longer than a name, or anything clickable       | Any content                              | A press on its trigger                             | A dialog named by its trigger, which takes focus                               |

Two checks fail one, both run by `make check`: the lint in `eslint.config.js`, and the sampler's page sweep in `browser/sampler.spec.ts`, which also catches an `.astro` file and what a library sets at runtime. A React Aria field takes `validationBehavior="aria"` where it validates nothing, because native validation sets `title=""` on its input.

A control whose panel renders only when open, `Menu` and `Popover`, renders its trigger alone on the server, and the trigger does nothing until it hydrates. Content a reader without JS must reach belongs in a collapsible `Card`, which opens with none. Their panel sits at `z-index: 50`, appended after a drawer opened before it, so it paints above one; a native `Dialog` holds its content in the browser's top layer, above any z-index, so a `Menu`, `Popover` or `Tooltip` inside a `Dialog` is not supported. An `IconButton` there, as `SearchInput`'s clear, keeps its name, and its tooltip shows behind the `Dialog`, unseen.

To add one, import React Aria by component (`react-aria-components/Menu`), so that the server loads only that control's part of React Aria. Style its states from the native element's pseudo-classes where it renders one, since those hold before hydration; otherwise style them from React Aria's `data-*` attributes (`[data-focus-visible]`, `[data-selected]`).

### Steady width

A label's weight changes only through `SteadyText`, an internal helper that renders the string once and reserves its bold width with a hidden copy, so choosing a segment or moving the current link moves nothing beside it. The weight is set on the helper's span, never on the element, so a label that is not a string stays regular. The selected `SegmentedControl` segment, `Tabs`' current link or chosen tab, `SectionShell`'s links among them, and `Nav`'s current link at 48rem and wider turn bold, each a label that sets its own element's width. A new element whose label turns bold does the same, and its spec calls `expectSteadyWidth` (`browser/rules/steady.ts`). A row or card, whose width is its container's, shows selection by colour, fill or a bar, never by weight: `Rail`'s current link and `Nav`'s rows under 48rem do.

### State in words

A state is said in words, never by colour alone. An element that shows done, loading, sorted, chosen, selected or current by a colour, a fill, a bar or a weight also says it to a person who cannot see that: in its text, in visually hidden text, in its accessible name or description, or in the state its role announces (`checked`, `selected`, `aria-current`, `aria-sort`). A new element that carries a state does the same, and its spec calls `expectSaidInWords` (`browser/rules/words.ts`), which fails on a state that is a colour alone.

## Layout

The shared layout is `SiteHeader` and `SiteFooter`: they read the site links (`@metacensus/library-ui/site-links`) and the [organization's facts](#organization-facts). An Astro site renders them through [`@metacensus/library-ui-astro`](../library-ui-astro). A React app renders the components: `currentPath` marks the link it falls under and drops Join us on `JOIN_PATH`; on another origin, `origin` makes every root-relative link absolute on it; `actions` replaces Join us, and `null` renders none.

```tsx
<SiteHeader origin={organization.url} actions={<Button>Log in</Button>} />
<SiteFooter origin={organization.url} />
```

An app renders `SiteHeader`, then `SectionShell` with its `Rail`, then `SiteFooter`. It passes `current` itself, on the section in the rail and the link in the section: neither component reads the route. Under 48rem the rail folds under a Sections toggle above the section, with no JS. `line` puts one line of the app's own, such as a licence or privacy line, across the foot of `SiteFooter`.

- `SiteHeader`'s links sit on the bar's centre line, the line a section bar under it centres on, and `FOOTER_COLUMNS` repeats no link of `HEADER_LINKS` or `SECTION_LINKS`.
- Site links: `HEADER_LINKS`, `SECTION_LINKS`, `FOOTER_COLUMNS`, `JOIN_PATH`, `LEGAL_PATH`, and `TEXT_LICENCE`, the licence line `SiteFooter` renders.
- The log-in route is reached by typing `/log-in`; no component links to it.

## Organization facts

`@metacensus/library-ui/organization` holds the organization's name, URL, logo, contact address and the people credited as plain `organization` data, with no Astro or React, and the stewards (`cofounders`, `contributors` and `advisoryBoard`: each person's name, role, portrait file, link and flavor) from which the people credited are built (cofounders as `founder`, contributors as `member`; the advisory board is not credited), and what every site derives from it: `organizationJsonLd()`, `organizationJsonLdScript()` and `humansTxt()`.

`OrganizationJsonLd` renders the JSON-LD as a script, for the page's `<head>`; an Astro site renders it through `@metacensus/library-ui-astro`.

```tsx
<head>
  <OrganizationJsonLd />
</head>
```

`humans.txt` is an Astro endpoint, built to `/humans.txt`:

```ts
// src/pages/humans.txt.ts
import { humansTxt } from '@metacensus/library-ui/organization'

export const GET = () =>
  new Response(humansTxt(), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
```

## PDF

`@metacensus/library-ui/pdf` is a separate entry point, so the main one never loads pdf.js.

- `<PdfPage source={…} page={12} crop={anchor} label="…" marks={[…]} />` draws one page, cropped to an anchor's quads plus 30 pt or whole, with marks that stay on their glyphs at every width and DPR. Import `@metacensus/library-ui/pdf.css` beside `tokens.css`.
- `<PdfReader source={…} marks={[…]} target={{ mark: id }} jump={n} className="h-full" />` scrolls the whole document inside its frame, which sets its height: a toolbar, zoom from 50% to 400% of fit width, and the reader's place kept through zoom and resize. `target` scrolls on load, when it changes, and when `jump` does.
- `<ReviewLayout evidence={…} label="The survey" storageKey="…" className="h-full">{the work}</ReviewLayout>` sets the work beside its paper in a `SplitView`. A `SourceRef` in the work with no `onOpen` opens its subject: the paper of its first place shows every place of that subject marked, the current one heavier, scrolled to; a strip above it says the subject and "Place 2 of 3" (`positionLabel`, `{n}` and `{count}`), with Previous and Next, which wrap and switch paper where a place is in another source, then the current place's `Excerpt` and a `Backlinks` "Also cited by". A place with only a page scrolls to it and draws no mark. Before a ref is opened, the paper shown is read once, so a place its reader reanchors or orphans already lowers its badge in the previews. `open` and `onOpenChange` control the subject; `open={undefined}` is given, and shows the hint; a subject that changes, whoever changes it, starts at its first place; its words are `paperLabel`, `hintLabel`, `previousLabel`, `nextLabel`, `alsoCitedLabel`, `noPaperLabel` and `closeLabel`, and `SourceRef`'s. `onLanded({ subject, place, resolution })` says where the reader found the place the pane shows, so a list beside it can show the same `MatchBadge`; its doc says when it is told. Under 40rem of its own width the work stands alone, and opening a ref in it opens the paper in a `Drawer` that returns focus to the ref; the work stays mounted across that width, so what was typed in it is kept. It needs `configurePdf` and a hydrated island; give it a height with `className`. Keep `evidence` stable (memoize it): the paper shown is read again when its identity changes.
- `<ReadingLayout evidence={…}>{the report}</ReadingLayout>` keeps a finished report clean: it renders its children and no element of its own, and no paper until asked. A `SourceRef` of the `note` look in the report with no `onOpen` opens a `Dialog` titled by its `label`, saying the subject, its summary and, per place, its `Excerpt` with a crop of the page (the passage for an exact or approximate place, the whole page for a page-only one, nothing for one not found) and "Open the paper here" (`openPaperLabel`), which closes the Dialog and opens the paper in a `Drawer` (`paperLabel`, `closeLabel`) at that place, marked; closing the Drawer returns focus to the note. Nothing fetches the paper before a note opens, so a ref's preview reads the app's word until then. Its words are `Excerpt`'s. It needs `configurePdf` and a hydrated island.
- `<AuditLayout evidence={…} label="The survey's facts" level={2} storageKey="…" className="h-full" />` checks a review against its paper, in a `SplitView`. The start side holds a `Card` per subject, at the heading `level`, its tags the `MatchBadge` of each place it cites; the end side holds the paper, every anchored place of it underlined (`source` names the paper shown first, else the first with a file). Hovering or focusing a card fills its places. "Show in the paper" (`showLabel`) opens the card's subject: the paper scrolls to its first located place, or a sentence above it says that only a page, or nothing, is known (`knownPageLabel` with `{page}` and `{subject}`, `knownNothingLabel` with `{subject}`). Activating a mark says what it is and how many subjects cite it above the paper (`markLabel` with `{place}` and `{count}`, `uncitedLabel` with `{place}`; a place is in words by its quote, what it describes, or `placeLabel` with `{page}`, and an uncited mark is named in the same words), shows its `Excerpt` and a `Backlinks` "Cited by" (`citedLabel`), outlines the cards that cite it, and a row opens that subject's card. A subject nothing locates leaves the paper shown. Its other words are `paperLabel`, `hintLabel`, `noPaperLabel` and `closeLabel`, and `SourceRef`'s. Under 40rem of its own width the cards stand alone, and "Show in the paper" opens the paper in a `Drawer` that returns focus to its button. It needs `configurePdf` and a hydrated island; give it a height with `className`. Keep `evidence` stable (memoize it).
- The reader's toolbar finds in its paper: Ctrl or Cmd+F, from anywhere in the reader, focuses "Find in this paper"; Enter and Shift+Enter step through the matches, wrapping; Escape clears them. Matches are drawn in `--mc-pdf-match`, apart from the marks, and are found across case, accents, whitespace, line breaks and a hyphen ending a line. A page with no text, such as an unread scan, matches nothing.
- `for await (const { page, matches } of findInPdf(source, query, { signal }))` runs the same find from code, each page that matches in turn, its matches as `PdfAnchor`s with no body. It reads the document a reader holds open for that `sha256` rather than opening it again; once `signal` aborts, it yields nothing more.
- Print shows only the pages drawn as it starts, those near the view; the rest print as empty frames.
- Outside a browser, pass `@metacensus/library-ui/pdf/text` a `Measure`.
- In Node, `locate(bytes, { exact } | { value: '−1,234.5' }, { producer, words })` from `@metacensus/library-ui/pdf/locate` finds a quote, or a number as printed, in a PDF's text, and returns a `PdfAnchor` whose body's method is `locate`. It never guesses: a miss returns `{ reason: 'missing' }`, or `{ reason: 'no-text', pages }` when those pages hold no text, of their own or read, as an unread scan does.
- In Node, `ocr(bytes, { pages })` from `@metacensus/library-ui/pdf/ocr` reads the words in the images of the pages named, by default each page with no text of its own, as `Words` JSON, a Zod schema the module exports, to store beside the PDF and pass back as `locate`'s `words`, or to `pageTexts`. A page with words reads as its own text, then its words, no match spanning the two, so a scan under a stray text stamp is found when its pages are named. A quote found in both a page's own text and its words counts as a tie, which splits `locate`'s confidence, so name only the pages that need reading. It needs `tesseract.js` ~7.0.0, `@tesseract.js-data/eng` ^1.0.0 and `zod` ^4.6.7, as `PdfAnchor` does, optional peers, and fetches nothing. It does not read ink drawn as paths, text sideways in an image's own pixels, or the image groups and repeats pdf.js's optimizer makes: `paintInlineImageXObjectGroup`, and the `Repeat` and `Group` variants.
- In Node, `textLayer(bytes, { pages })` from the same entry returns `{ bytes, pages, tool }`: a copy whose pages read, chosen as `ocr`'s are, carry the words it reads as invisible text, so any viewer, pdf.js and `locate` read them with no `words`. It appends an incremental update, so every original byte stays as given. The update stamps `tool`, this package and the engine, under `/MetaCensusTextLayer` in the Info dictionary, and the time under `/MetaCensusTextLayerDate` and `/ModDate`. A character Liberation Sans has no glyph for is left out of the layer. It writes nothing and says why when the PDF already carries a layer it wrote, `{ refused: 'marked', mark }`, when no page needs reading, `{ refused: 'text' }`, or when OCR reads no word, `{ refused: 'unread', pages }`. It throws a `RangeError` when `pages` is empty or names a page the PDF lacks, and an `Error` on an encrypted PDF or one whose last `startxref` points at no cross-reference section. It needs `ocr`'s peers and `pdf-lib` ^1.17.1, another optional peer.
- A stored mark is a `PdfAnchor`, a W3C Web Annotation: its `target` says where the mark lies, and its optional `body` who placed it and how. Its Zod schema is `PdfAnchor` from `@metacensus/library-ui/pdf/anchor`, and the JSON Schema generated from it is `@metacensus/library-ui/pdf/anchor.schema.json`. Importing the Zod schema, or type-checking against `./pdf`, needs `zod` ^4.6.7, an optional peer; `./pdf` loads none at run time. `quadFromRect` and `quadsFromFractions` convert user-space rects and fractions of the displayed page into its quads.
- Serve `dist/pdf-assets/` (the worker, wasm, cmaps, standard fonts and the ICC profiles for CMYK pages) from your own origin, copied again on each upgrade since pdf.js refuses a worker of another version, and name its URL once per page with `configurePdf({ assets: '/pdfjs/' })`. The page's CSP needs `script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'`, and no `unsafe-eval`.

## Brand tokens

```css
@import '@metacensus/library-ui/fonts.css';
@import '@metacensus/library-ui/tokens.css';
@import '@metacensus/library-ui/theme.css'; /* on Tailwind 4 */
```

- `tokens.css` holds every `--mc-*` property below.
- `fonts.css` loads Inter 400, 500, 700 and 800 from [`@fontsource/inter`](https://fontsource.org/fonts/inter), under its own licence (SIL OFL 1.1). No type scale ships: the guidelines state none. Medium over bold.
- `theme.css` maps the roles, the font and the shape into a Tailwind 4 `@theme` (`bg-mc-card`, `text-mc-ink`): on Tailwind 4, import it. With no Tailwind, nothing more is needed. Tailwind 3 is not supported.

Roles resolve light or dark by the OS setting. `.dark` or `.light` on any element makes a scope: its subtree gets that scheme's roles, which is also how a light panel stays light on a dark page. A scope holds after a build lowers `light-dark()`, as Vite does by default. A `color-scheme` set by a rule of your own re-schemes the roles only where `light-dark()` reaches the browser as written, so make a scope with the class. To override a role, font or radius for scopes too, or to alias a role in a custom property of your own (`--app-card: var(--mc-card)`), declare it on `:root, .dark, .light`: lowered, a property declared on `:root` stays fixed there. Components read roles, never the palette.

### Palette

Each family runs bold, mid, tint. Purple leads and grey follows; reds then blues accent. Gold carries the caution tint.

| Family   | Bold      | Mid       | Tint      |
| -------- | --------- | --------- | --------- |
| `purple` | `#3B0E75` | `#915EDA` | `#D0B5E6` |
| `grey`   | `#444A5A` | `#8A90A2` | `#E8E8EC` |
| `red`    | `#91042A` | `#FF6F5E` | `#FFE5E2` |
| `blue`   | `#0A4A78` | `#3D9BD1` | `#DCEDF7` |
| `gold`   | `#C28E2F` | `#E0D3A8` | `#F9F7EF` |

A step is `--mc-<family>-<step>`, as `--mc-purple-bold`. `--mc-white` and `--mc-night` (`#121318`, the dark ground) complete it.

### Roles

| Role                      | Light        | Dark                        |
| ------------------------- | ------------ | --------------------------- |
| `--mc-ground`             | white        | night                       |
| `--mc-card`               | white        | grey bold into the ground   |
| `--mc-surface`            | grey tint    | grey bold, deeper           |
| `--mc-hairline`           | grey tint    | grey bold, deepest          |
| `--mc-ink`                | grey bold    | grey tint                   |
| `--mc-ink-secondary`      | grey bold    | grey mid                    |
| `--mc-line-input`         | grey mid     | grey mid                    |
| `--mc-series`             | series 1     | series 1                    |
| `--mc-series-1`           | `#125685`    | blue mid                    |
| `--mc-series-2`           | purple mid   | purple mid                  |
| `--mc-series-3`           | `#A87C2C`    | `#A87C2C`                   |
| `--mc-ink-accent`         | purple bold  | purple tint                 |
| `--mc-line-accent`        | purple mid   | purple mid                  |
| `--mc-fill-solid`         | purple bold  | purple bold                 |
| `--mc-fill-emphasis`      | purple tint  | purple bold into the ground |
| `--mc-fill-check`         | purple bold  | purple mid                  |
| `--mc-action`             | purple bold  | purple bold                 |
| `--mc-action-risk`        | red bold     | red bold                    |
| `--mc-ink-on-fill`        | white        | white                       |
| `--mc-fill-inverse-hover` | purple tint  | purple tint                 |
| `--mc-alert-fill`         | red tint     | red bold into the ground    |
| `--mc-alert-ink`          | red bold     | red mid                     |
| `--mc-alert-border`       | red bold     | red bold                    |
| `--mc-signal`             | red mid      | red mid                     |
| `--mc-scrim`              | night at 60% | night at 60%                |
| `--mc-float-fill`         | white        | grey bold, above the card   |
| `--mc-float-line`         | grey mid     | grey mid                    |
| `--mc-mark-auto`          | purple bold  | purple tint                 |
| `--mc-mark-solid`         | purple bold  | purple bold                 |
| `--mc-mark-reversed`      | white        | white                       |
| `--mc-arrow-reversed`     | purple mid   | purple mid                  |
| `--mc-mark-halo`          | purple tint  | purple tint                 |

`--mc-ink-on-fill` is the ink for text and icons on `--mc-fill-solid`, `--mc-action` and `--mc-action-risk`. It is also the fill and ring of an `inverse` Button, whose ink is `--mc-action`. It is not for `--mc-signal`, which does not carry white text, or `--mc-fill-emphasis`, whose ink is `--mc-ink`. `--mc-signal` is Coral: one use per surface, never in the logo, headings, chrome or an action. On dark, `--mc-alert-ink` and `--mc-tint-red-ink` resolve to Coral too, but are not the signal.

`--mc-line-input` is the boundary a control must have: the border of a control, at least 3:1 against `--mc-card` in light and dark. `--mc-hairline` is a divider that need not be seen.

`--mc-series-1`, `--mc-series-2` and `--mc-series-3` are the stroke or fill of a chart's first, second and third series. Series 1 in light is blue bold 85% into blue mid; series 3 is gold bold 85% into night, in both modes. Each holds 3:1 against `--mc-ground`, `--mc-card` and `--mc-surface` in light and dark. Any two differ by at least 8 (OKLab ΔE ×100) under protan and deutan simulation (Machado 2009, severity 1) and 15 unsimulated, and each stays in the mode's OKLCH lightness band (0.43 to 0.77 light, 0.48 to 0.67 dark) at 0.10 chroma or more; `test/series.test.mjs` holds all of it. `--mc-series` is `--mc-series-1`, for a chart of one series. A series is the same slot for the same entity in every chart, whatever its rank.

- A series colour says identity only, never a state. A colour that means a state reads the `--mc-tone-*` roles and says the state in words. Series 3 and the caution tone are both gold, on different steps, and do not stand in for each other.
- At most three series take colour. A fourth folds into "Other", becomes small multiples, or is told by shape alone.
- Text in a chart, its ticks, labels, values and legend words, is never in a series colour: it is `--mc-ink` or `--mc-ink-secondary`.

Release note: `--mc-series` now resolves to `--mc-series-1`, which moves its light value from `#0A4A78` to `#125685`; its dark value is unchanged.

Release note: `auto` marks draw Soft Lavender on dark, flat, in place of the halo. On dark the morph, white before, and the arrow, purple mid before, are lavender too.

`--mc-fill-check` is the fill of a checked checkbox or a picked radio. It is Purple mid in dark, where `--mc-fill-solid` is 1.33:1 on the ground; `test/render.test.mjs` holds it at 3:1 on `--mc-ground` and `--mc-card`, and `--mc-ink-on-fill` at 3:1 on it.

`--mc-fill-inverse-hover` is the `inverse` Button's hover fill. `--mc-scrim` dims the page behind a `Dialog` or `Drawer`. The `--mc-mark-*` and `--mc-arrow-reversed` roles colour only the marks, as [TRADEMARKS.md](TRADEMARKS.md) fixes them. `--mc-mark-halo` is deprecated: no mark reads it.

`--mc-float-fill`, `--mc-float-line` and `--mc-float-shadow` are the one fill, edge and shadow every overlay floats on. Only a float casts a shadow; a resting surface, a card among them, draws its edge with a border. In Tailwind they are `bg-mc-float-fill`, `border-mc-float-line` and `shadow-mc-float`. A new overlay's spec calls `expectFloats` from `browser/rules/floats.ts`.

### Tint fills

The default for a chip, pill, badge or callout: the family's tint as the fill, its bold step as ink and border. On dark each family inverts: bold at 18% over the ground is the fill, mid is the ink and border. Purple's ink is its tint instead, since its mid falls under 4.5:1 on that fill.

`--mc-tint-<family>-fill` and `--mc-tint-<family>-ink` for `purple`, `grey`, `red`, `blue` and `gold`. The border takes the ink. Gold's light fill is its mid, since its tint is 1.07:1 on white, and its light ink is bold 45% into night.

### Tone roles

`--mc-tone-<tone>-fill` and `--mc-tone-<tone>-ink` say what a toned element means, each a tint pair, 4.5:1 in light and dark. An element that takes a tone reads these, not a tint pair.

| Tone       | Meaning                            | Pair   |
| ---------- | ---------------------------------- | ------ |
| `positive` | done as expected                   | purple |
| `progress` | under way                          | blue   |
| `caution`  | usable, but look again             | gold   |
| `problem`  | blocked or wrong; someone must act | red    |
| `neutral`  | no judgement yet                   | grey   |

### Slate Mist

`--mc-grey-mid` is for text demoted in place: copy that stops being the subject and becomes context for what replaced it. Copy that is merely secondary starts in Charcoal, which is `--mc-ink`. `--mc-ink-secondary` is Charcoal in light, where Slate Mist is about 3.2:1 on white, and Slate Mist in dark, where it clears 4.5:1 on the night ground, so it holds small text in both. For an outline, use `--mc-line-input`.

### Shape (provisional)

- `--mc-radius: 6px`
- `--mc-shadow`: a hard `5px 5px 0` offset in `--mc-ink` at 90%
- `--mc-float-shadow`: a tight layer for the edge and a wide one for the lift, deeper in dark

`--mc-radius` and `--mc-shadow` are the public site's values. The guidelines state no shape yet; the pending shape decision settles them. No element reads `--mc-shadow`: it stays for consumers, and every overlay casts `--mc-float-shadow`.

## Upgrading

### 0.28.0

A minor bump under 0.x. The eight families become the eleven [families](#families) above, in a new import order. No import name or path changes; only a reader of `@metacensus/library-ui/families` changes anything, since `FAMILIES` and `FAMILY_OF` now carry the new ids. Each old id became:

- `foundations`: `ground` (`cn`, `Reveal`, the CSS), `glyphs` (the icons), `site` (the citation formatters).
- `brand`: `glyphs` (the marks, `AudienceIcon`, `ContributorFlavorKey`), `site` (`OrganizationJsonLd`, `./organization`, `./site-links`).
- `navigation`: `ground` (`useTheme`, `useStill`, `displayScript`), `layout` (the app chrome, `DisplayChoices`, `DisplayControls`, `SplitView`, `Tabs`), `site` (`SiteHeader`, `SiteFooter`, `CiteThisPage`).
- `records`: `records` (`DescriptionList`, `Checklist`, `DataTable`, `EntityRef`, `ContributorCard`), `review` (`Attribution`, `Timeline`, `TextDiff`, `ListDiff`, `Compare`, `differingFields`, `CommentThread`), `charts` (the scales and chart parts).
- `controls`, `surfaces`, `feedback` and `evidence`: `input`, `containers`, `status` and `evidence`, one to one.

### 0.25.0

A minor bump under 0.x. It adds `Card`, one card that is plain, a link or collapsible.

`DisclosureCard` is gone; a collapsible `Card` replaces it. `<DisclosureCard summary={s} open={o} onToggle={f} name={n}>` becomes `<Card collapsible title={s} level={N} open={o} onOpenChange={g} name={n}>`: `level` is the heading level the page's outline needs, and `g` receives as a boolean what `f` read from `event.currentTarget.open`. A style on `.mc-disclosure*` moves to the Card's structure: `className` goes on the outer article, the `<details>` is `.mc-card-fold`, its summary `.mc-card-head` and its body `.mc-card-content`, and Card does not forward other `<details>` attributes (`id`, `aria-*`, `data-*`). Like `DisclosureCard`, a collapsible `Card` is a native `<details>`, so it opens with no JS and print shows every body.

No consumer in the organization imports `DisclosureCard`.

It adds `Tabs`, `ConfirmDialog` and `ChoiceCards`.

- `Tabs` names its views under a `label`. With `links` it is a bar of links to other addresses, which renders on the server with no `client:` directive; `SectionShell`'s links bar is this bar. With `panels` it swaps a view in place and never changes the address; it needs `client:load` or `client:visible`.
- `ConfirmDialog` asks before a step that cannot be taken back here: an `alertdialog` with `title`, its body as `children`, `confirmLabel`, `onConfirm` and `onCancel`, and `danger` for a step that destroys or discards.
- `ChoiceCards` picks one of a few options that each need a sentence. Each option takes a `description` and a `tone`, and the group takes `onCommit`. `description` is required and `tone` is optional, `neutral` when absent. It takes the Choice family's shared props, and like `SegmentedControl` it renders native radios, so it renders with no `client:` directive; hydrate it (`client:visible`) where the page reacts to `onChange` or `onCommit`.

`Dialog` gains `closeControl`, which is `true` by default. A `Dialog` that does not pass it renders the same header and close button as before; `closeControl={false}` removes the close button and leaves Escape and the backdrop as the ways out.

### 0.24.0

- `StatusChip`, one state said in words with a drawn glyph for its tone.
- `Tone`, the type of the five tones: `positive`, `progress`, `caution`, `problem` and `neutral`.
- The `--mc-tone-*` roles, a `-fill` and an `-ink` for each tone, so every toned element reads one map.
- The gold tint pair, `--mc-tint-gold-fill` and `--mc-tint-gold-ink`, which the caution tone uses.
- `Stepper`, one bar cut into chevrons that shows where a record is in an ordered process. It is never clicked.
- `ToggleGroup`, any number of options switched on or off, each its own pill. It is an app component and needs `client:load` or `client:visible`.
- The Choice family's shared props. `SegmentedControl`, `RadioGroup` and `ToggleGroup` each take `label`, `options`, `name`, `disabled`, `aria-describedby` and `className`, and a value typed by the options' values.
- `SegmentedControl` works with no `client:` directive: it renders native radios on the server, and a click or an arrow key checks an option with no JS.

`SegmentedControl` and `RadioGroup` change in ways that can break a consumer.

- `RadioGroup`'s `legend={x}` becomes `label={x}`. Its `name` is now optional: one is generated when it is absent.
- An option's `label` must be a string, in both. It is the option's accessible name, so its width and its words hold. An option whose `label` was a node moves that node out of the label, or into `description` on `RadioGroup`.
- `SegmentedControl` renders a `fieldset` of native radios under a `legend`, where it rendered React Aria's radio group. The native radio is a hidden `.mc-segment-input` inside the `.mc-segment` label, so a style on React Aria's `data-*` attributes moves to the native states on that label: `.mc-segment[data-selected]` becomes `.mc-segment:has(:checked)`, `[data-disabled]` becomes `:has(:disabled)` and `[data-focus-visible]` becomes `:has(:focus-visible)`. The library itself rings the segment on `:has(:focus)`, because WebKit does not give a radio `:focus-visible` after a click or an arrow key. The classes `mc-segmented`, `mc-segments` and `mc-segment` remain.

No consumer in the organization imported `SegmentedControl` or `RadioGroup` when they shipped.

## License

The code is [`AGPL-3.0-only`](LICENSE). The marks in [`marks/`](marks) are not: all rights reserved, with their permitted use in [TRADEMARKS.md](TRADEMARKS.md).
