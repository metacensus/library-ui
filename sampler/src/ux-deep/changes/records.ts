import type { Task } from '../changes'

export const task: Task = {
  issue: 782,
  name: 'Records, Card, Chip and Prose',
  changes: [
    {
      id: 'data-table-toolbar',
      title:
        'DataTable’s toolbar is one region in serial order: the search, a common-path filter, Filters, the count, Columns, ending in a hairline.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'Put what is used most first and what is used least last.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'Controls sharing a bounded region read as one group.',
        },
      ],
      where: ['/data-table/#tracked', '/data-table/#faceted'],
      before:
        'The search at the start and Columns at the end, `space-between`, 0.75rem apart; a common-path filter such as the Review desk’s Stage sat outside the table.',
      after:
        '`[search] [filters] [Filters (n)] … [count] [Columns]`, `--mc-space-md` apart, closed by a 1px `--mc-hairline` with `--mc-space-md` under the controls. New prop `filters` sets a common-path filter after the search. The code splits into `data-table/state.ts`, `toolbar.tsx`, `filters.tsx` and `pager.tsx`, with no API change.',
      breaks: [],
      keep: 'Keep: one place holds every control that changes which rows show. A revert takes the `filters` prop out and the toolbar’s order and hairline back.',
      reach: 4,
      shots: {
        before: 'data-table-toolbar-before.webp',
        after: 'data-table-toolbar-after.webp',
      },
    },
    {
      id: 'data-table-filters-panel',
      title:
        'One Filters panel, grown from its button, replaces the per-column header popovers; a header press only sorts, and the filters on show as chips.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'progressive-disclosure',
          says: 'Show what most people need; put the rest one labelled step away.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Keep what is in effect visible rather than remembered.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-prägnanz',
          says: 'A header does one thing.',
        },
      ],
      where: [
        '/data-table/#faceted',
        '/data-table/#sorted-and-filtered',
        '/data-table/#no-match',
      ],
      before:
        'A column with `facet`, `textFilter` or `description` turned its header into a button opening a popover that held the description, a Sort SegmentedControl, the values and Clear filter; the header showed a funnel and a count, and read “Country, filtered”.',
      after:
        'A `Filters` button, badged with the number of columns filtering (heard “Filters (2 on)”), opens one Popover (`.mc-grow`) holding a `<fieldset>` per filtering column, its header the legend: a facet lists 8 values with their counts, then “Show all N”; a text column has Contains. It ends in Clear all. A header press sorts. A description shows in a tooltip under its header after a rest of the pointer and at once on keyboard focus, heard through `aria-describedby`. While anything narrows the rows a row of grey Chips names each (“Contains “warf””, “Country: 2 values”, “Name contains “1””), each removing its filter, then Clear all. DataTable no longer imports SegmentedControl.',
      breaks: [
        'Removed classes `.mc-data-table-head`, `.mc-data-table-panel`, `.mc-data-table-chosen`, `.mc-data-table-said` and `.mc-data-table-description`',
        'Added classes `.mc-data-table-filters` and `.mc-data-table-active`',
        'A column’s filters are no longer reached from its header: a header with `facet`, `textFilter` or `description` sorts on press',
      ],
      keep: 'Keep: a header does one thing, and every filter on is in view. A revert restores the header popovers in `DataTable.tsx` and drops `filters.tsx`’s panel and chip row.',
      reach: 4,
    },
    {
      id: 'data-table-count',
      title:
        'The count lives in the toolbar, rolls as it changes and is announced; the pager shows only the range.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'finishing-touches',
          says: 'Roll a changing number like an odometer.',
        },
        {
          chapter: 'screen',
          anchor: 'cognitive-load',
          says: 'Say one thing in one place.',
        },
      ],
      where: ['/data-table/#tracked', '/data-table/#sorted-and-filtered'],
      before:
        'The pager’s status read “Rows 1–10 of 30, 2 selected”, and “No rows” when empty.',
      after:
        'The toolbar’s `role="status"` count reads “30 rows”, or “11 of 30 rows” while narrowed, each number an `Odometer`. New prop `countLabel(shown, total)`. The pager reads “1–10”.',
      breaks: [
        'The pager’s status text is the range alone; the count moves to `.mc-data-table-total`',
        'The selection count leaves the pager’s status',
      ],
      keep: 'Keep: one count, where the filters that change it are. A revert puts the count back into the pager’s status and drops `countLabel`.',
      reach: 4,
    },
    {
      id: 'data-table-selection-bar',
      title:
        'While rows are selected a selection bar swaps into the toolbar’s box, with one primary bulk action and Select all.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Swap elements in place, within the same box.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'One primary stands apart.',
        },
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'The system takes the complexity of selecting every match.',
        },
      ],
      where: ['/data-table/#selected', '/data-table/#faceted'],
      before:
        'Selection showed only as “, 2 selected” in the pager’s status; there was no bulk action and no way past the page.',
      after:
        '`[n selected] [Select all 60 rows] [selectionActions] … [Clear selection]` swaps in through `Swap effect="fade"` in the toolbar’s box (its height held by the toolbar’s `min-block-size`), so it lands at once after a Space. New props `selectionActions(keys)` and, in server mode, `onSelectAll`. A hidden status announces “n selected”.',
      breaks: [],
      keep: 'Keep: a selection has somewhere to go. A revert drops the Swap and both props.',
      reach: 3,
    },
    {
      id: 'data-table-density-sticky',
      title:
        'DataTable rows are 44px, or 2rem compact; the header sticks, and a table that overflows holds its first columns.',
      rules: [
        {
          chapter: 'element',
          anchor: 'controls',
          says: 'Every target is at least 24px, and 44px by default.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Keep the row’s name and the column names in view.',
        },
        {
          chapter: 'element',
          anchor: 'space-and-depth',
          says: 'Pad about twice as much on the sides as on the top and bottom.',
        },
      ],
      where: ['/data-table/#compact', '/data-table/#overflowing'],
      before:
        'Cells padded `0.5rem 0.75rem`; the header scrolled away; the box scrolled sideways only.',
      after:
        'Cells pad `0.625rem 1.25rem` (a 44px row) or, with `density="compact"`, `0.25rem 0.5rem` (2rem) with the checkbox’s 24px target. A ResizeObserver sets `data-fits`: a fitting table lets the page scroll it, its header stuck at `--mc-sticky-bar-top`; one that overflows scrolls in a box capped at `--mc-data-table-max-block-size` (70dvh), its header, selection column and row header held, the row header casting `--mc-shadow-raised` once scrolled (a scroll timeline; a hairline without one).',
      breaks: [
        'Cells pad more by default',
        'The table uses `border-collapse: separate`, so a row’s hairline belongs to its cells',
      ],
      keep: 'Keep: rows a finger can hit, and context that never scrolls away. A revert takes the density prop, the observer and the sticky rules out.',
      reach: 4,
    },
    {
      id: 'data-table-states',
      title:
        'DataTable has a row for every state, each with its next step: loading, refreshing, failed, failed with rows, empty and matching nothing.',
      rules: [
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'Every request has an error state with a retry.',
        },
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'Give every empty state a call to action.',
        },
        {
          chapter: 'flow',
          anchor: 'peak-end-rule',
          says: 'Failure is what the visit is remembered by.',
        },
      ],
      where: [
        '/data-table/#loading',
        '/data-table/#refreshing',
        '/data-table/#error',
        '/data-table/#error-with-rows',
        '/data-table/#empty',
        '/data-table/#no-match',
      ],
      before:
        '`loading` emptied the table into a LoadingState even when rows were held; there was no error state; nothing matching read “No rows match the filters.”',
      after:
        'A first load shows a LoadingState of `min(pageSize, 8)` bars. With rows held, `loading` keeps them, dims them to 0.6 after 300ms and runs a 2px bar under the header, still without movement. New props `error` and `onRetry`: with no rows the body holds an ErrorState with Try again; with rows an ErrorState over them reads “These rows are as they last loaded.” Nothing matching names the filters (“No rows match “Water” and Country: Japan.”) with Clear filters.',
      breaks: [
        '`loading` with rows keeps the rows',
        'The no-match message names the filters',
      ],
      keep: 'Keep: no state leaves the reader without a step. A revert drops `error`, `onRetry` and the refresh rules.',
      reach: 4,
    },
    {
      id: 'data-table-arrival-numbers',
      title:
        'Rows that arrive after a load stagger in once; numbers format in the locale, and the row header lights only where a row opens.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Stagger a group’s entrance.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Show what is used many times a day instantly.',
        },
        {
          chapter: 'region',
          anchor: 'text-and-tables',
          says: 'Set numbers in tables in tabular numerals, end-aligned.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Only what acts alike looks alike.',
        },
      ],
      where: ['/data-table/#served', '/data-table/#static'],
      before:
        'Rows popped in; a number showed as given (“12345”); every row took the pointer cursor on hover.',
      after:
        'The first rows to arrive after a loading or empty state rise in (the kit’s `mc-rise-in`), `--mc-stagger-step` apart, the eighth onward with the eighth; a table rendered with rows, and any sort, filter, page or density change, land at once. A `numeric` number with no `render` formats with `Intl.NumberFormat` (“12,345”); `numeric` takes its options. The pointer cursor and the accent on the row header apply only with `onOpen`.',
      breaks: [
        'A `numeric` column’s numbers read formatted by default: give `numeric: { useGrouping: false }` for a year',
      ],
      keep: 'Keep: arrival reads as one group, and a column of numbers compares at a glance. A revert drops the arrival state and the formatter.',
      reach: 3,
    },
    {
      id: 'card-action-row',
      title:
        'Card has one action row with one primary: the destructive action alone at the start, the secondary ones, the status, the primary at the end.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'One primary stands apart.',
        },
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'Place a destructive action away from the safe one.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'Nest regions sparingly.',
        },
      ],
      where: ['/card/#action-row', '/card/#plain', '/app/#/settings'],
      before:
        '`actions` set any buttons in a row under a hairline at the start.',
      after:
        '`action`, `secondaryActions`, `actionStatus` and `destructiveAction` lay out `[destructive] … [secondary] [status] [primary]`, with no rule above, `--mc-gap-section` after the body.',
      breaks: [
        '`actions` is removed: use `action`, `secondaryActions`, `actionStatus` or `destructiveAction`',
      ],
      keep: 'Keep: the same names as the form and page actions, and the primary always where the eye ends. A revert brings `actions` back and the call sites with it.',
      reach: 4,
    },
    {
      id: 'card-head',
      title:
        'A Card’s title takes the subheading role; the status sits at the head’s end on its baseline, and the meta and tags follow a meta line apart.',
      rules: [
        {
          chapter: 'region',
          anchor: 'text-and-tables',
          says: 'Space stacked text by the line height of the smaller text; align mixed sizes on a shared baseline.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'What belongs together sits together.',
        },
      ],
      where: ['/card/#plain', '/card/#narrow'],
      before:
        'A 1rem title at 600; the status under it under 24rem of card, else beside it; meta and tags 0.25rem apart.',
      after:
        'The title is `.mc-type-subheading` (1.25rem, 600, 1.2): the Design’s title role, 2rem bold, over-weighted every card on pages that stack them, such as a CommentThread’s, a Compare’s and the PDF audit’s, so the subheading was chosen instead. The status sits at the head’s inline end on the title’s baseline, under it below 24rem of card; meta and tags each follow a meta line (`0.875rem × 1.5`) apart. The box pads `--mc-space-lg --mc-space-2xl` at `--mc-radius-lg`.',
      breaks: ['A Card’s title is larger'],
      keep: 'Keep: the card reads title first. A revert takes `.mc-type-subheading` off and the head’s gaps back.',
      reach: 4,
    },
    {
      id: 'card-link-lift',
      title:
        'A linked Card lifts under the pointer on its still root, its title trailing an arrow that leans on; pressed, it gives.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'touch-and-hover',
          says: 'Put the hover on a parent that does not move; scope hover to fine pointers.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'A link should not look like a plain card.',
        },
      ],
      where: ['/card/#link', '/card/#current'],
      before:
        'A linked card looked like a plain one until its title was hovered, when its border took the accent.',
      after:
        'The title trails an arrow in the accent. `.mc-card:hover` lifts the box `2px × --mc-move` with `--mc-shadow-lift` and leans the arrow 2px on, under `(hover: hover) and (pointer: fine)`; a press scales it to 0.99. Card is static, so the lift is CSS on hover rather than the kit’s `data-lifted`, which drag code sets.',
      breaks: [],
      keep: 'Keep: a card that goes somewhere says so before it is pressed. A revert takes the arrow and the hover rules out.',
      reach: 4,
    },
    {
      id: 'card-fold-rise',
      title:
        'A collapsible Card’s content rises in as it opens, and no block size animates.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'finishing-touches',
          says: 'Animate transform and opacity only.',
        },
      ],
      where: ['/card/#collapsible'],
      before:
        'The content appeared in one frame; the marker turned on its own reduced-motion blocks.',
      after:
        '`.mc-card-fold[open] > .mc-card-content` runs the kit’s `mc-rise-in`; the marker turns by `rotate` over `--mc-duration-move × --mc-pace × --mc-move`, with no reduced-motion block of its own.',
      breaks: [],
      keep: 'Keep: an open answers the press. A revert drops one animation rule.',
      reach: 3,
    },
    {
      id: 'chip-pill',
      title:
        'A Chip is a borderless pill, so a tag never reads as a StatusChip’s state.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Things that look alike are read as alike.',
        },
      ],
      where: ['/chip/#beside-a-state', '/chip/#removable'],
      before:
        'A 1px border in its ink, `--mc-radius`, padding `0.125rem 0.5rem`: the same box as a StatusChip.',
      after:
        'Fill and ink only, `--mc-radius-full`, padding `0.125rem 0.625rem`; the remove control keeps its 24px target. StatusChip keeps its bordered square.',
      breaks: ['A Chip draws no border and is round'],
      keep: 'Keep: an attribute and a state no longer share a shape. A revert puts the border and radius back.',
      reach: 4,
    },
    {
      id: 'prose-tables-media',
      title:
        'Prose tables read as DataTable’s; its images reserve their box, and its spacing reads the space scale.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'A table reads one way everywhere.',
        },
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'Every image reserves its box before it loads.',
        },
      ],
      where: ['/prose/#body'],
      before:
        'A table ruled on every side, its header on `--mc-surface`; an image at its own size; spacing in `em`.',
      after:
        'Row hairlines, no vertical rules, the header in secondary ink at 600, `td` in tabular numerals. `img`, `video` and `iframe` take `max-inline-size: 100%`, and `img` and `video` `block-size: auto`, so their attributes keep the ratio; an iframe, which maps no ratio from them, keeps its height. Margins read `--mc-space-*` and the heading tokens.',
      breaks: [
        'Prose tables lose their vertical rules and header fill',
        'Prose spacing is in rem, the same at every `size`',
      ],
      keep: 'Keep: one table look, and no jump as images land. A revert restores the Prose block’s table and margin rules.',
      reach: 3,
    },
    {
      id: 'tree-rows',
      title:
        'Tree rows are 44px, or 2rem compact, each chevron’s toggle area the row’s height; the current node and the selected one look unlike.',
      rules: [
        {
          chapter: 'element',
          anchor: 'controls',
          says: 'A small icon keeps its drawn size and grows its hit area.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'The node that differs looks different.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Show what is used many times a day instantly.',
        },
      ],
      where: ['/tree/#files', '/tree/#compact', '/tree/#studies'],
      before:
        '2rem rows; a 1.5rem chevron target; the current node a bar and 600, the selected one a fill; the chevron turned at once.',
      after:
        'Rows are 2.75rem, or 2rem with `density="compact"`; the chevron’s `::after` grows its toggle area to the row’s height and 2.75rem wide. Current is a bar, accent ink and 600; selected the purple fill. The chevron turns over `--mc-duration-move` on `--mc-ease-in-out`; a group shows at once.',
      breaks: ['Tree rows are taller by default'],
      keep: 'Keep: a thumb hits a row and its chevron. A revert takes the density prop and the row sizes out.',
      reach: 3,
    },
    {
      id: 'description-list-rows',
      title:
        'DescriptionList sets a label a line above its value, nearer than the next pair, and gains a rows layout for inspectors.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'A label binds to its own value.',
        },
        {
          chapter: 'region',
          anchor: 'text-and-tables',
          says: 'Space stacked text by the line height of the smaller text.',
        },
      ],
      where: ['/description-list/#record', '/description-list/#rows'],
      before:
        'Label and value 0.125rem apart; pairs 1rem; an empty value read “—”.',
      after:
        'Label and value a label line (`0.875rem × 1.5`) apart, pairs `--mc-space-2xl`. `layout="rows"` sets each pair in `minmax(8rem, 12rem) 1fr` with a hairline between, stacked under 24rem of its own width. An empty value shows “—” hidden from assistive tech and is heard as `emptyLabel`, “Not given”.',
      breaks: ['An empty value is heard as “Not given”, not “—”'],
      keep: 'Keep: the pairs bind, and an empty value says so. A revert takes `layout` and `emptyLabel` out.',
      reach: 3,
    },
    {
      id: 'checklist-progress',
      title:
        'Checklist shows what remains under its progress, and each step not done links to where it is done.',
      rules: [
        {
          chapter: 'journey',
          anchor: 'zeigarnik-effect',
          says: 'Open tasks pull attention; show what remains.',
        },
        {
          chapter: 'flow',
          anchor: 'goal-gradient-effect',
          says: 'Progress shown speeds completion.',
        },
        {
          chapter: 'persuasion',
          anchor: 'the-test',
          says: 'Progress shown is real and current.',
        },
        {
          chapter: 'journey',
          anchor: 'paradox-of-the-active-user',
          says: 'Help where the question arises.',
        },
      ],
      where: ['/checklist/#read-only', '/checklist/#toggle'],
      before: 'A list of marks; done and not done in one ink.',
      after:
        'Over the list, an optional `label` and the progress, “2 of 5 done” (`progressLabel`), its numbers rolling, over a Meter. A done step turns secondary, unstruck, in its place. An item takes `href` with `linkProps`, a link while not done, and `detail`, a line under it. A toggled check blurs in through the kit’s `mc-swap-blur-in`.',
      breaks: [
        'Checklist renders a wrapper `.mc-checklist-box` with its progress over the `<ul>`; `className` goes on the wrapper, the other props on the list',
      ],
      keep: 'Keep: the list says what is left and where to do it. A revert takes the head and the item links out.',
      reach: 3,
    },
    {
      id: 'contributor-card-grow',
      title:
        'ContributorCard’s floating copy grows down from its resting card, lifted, and closes back into it as it leaves.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Lift what is in the air.',
        },
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'An exit a little faster than its enter.',
        },
      ],
      where: ['/contributor-card/#image', '/contributor-card/#plain'],
      before: 'The floating copy appeared and vanished in one frame.',
      after:
        'It opens from `clip-path: inset(0 0 calc(100% - 12rem) 0)` over `--mc-duration-enter`, takes `.mc-lift[data-lifted]` at 1.02 from its top centre with `--mc-shadow-lift`, and leaves through `data-exiting` over `--mc-duration-exit` before it unmounts.',
      breaks: [
        'The floating copy casts `--mc-shadow-lift`',
        '`.mc-contributor-floating` is gone: the floating copy is `.mc-contributor-panel`',
      ],
      keep: 'Keep: the card visibly comes from where it rests. A revert drops the copy’s state and its two keyframes.',
      reach: 2,
    },
  ],
}
