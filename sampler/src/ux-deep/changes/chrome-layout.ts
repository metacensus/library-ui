import type { Task } from '../changes'

export const task: Task = {
  issue: 788,
  name: 'Chrome and layout',
  changes: [
    {
      id: 'nav-one-current-signal',
      title:
        'Every tier of navigation marks its current item one way: accent ink, bold through SteadyText, and a bar on its own axis.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Make the one that matters differ, in shape and not by colour alone.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look.',
        },
      ],
      where: [
        '/nav/#current',
        '/rail/#footer',
        '/tabs/#tiers',
        '/page-header/#with-breadcrumb',
        '/section-bar/#spy',
      ],
      before:
        'Nav marked its current link by colour and, from 48rem, weight; Rail by a bar, tint and colour at 500; the crumbs were accent links split by "/"; no section bar marked anything.',
      after:
        'Nav’s current link takes a 2px bar under it in the row and a 3px bar at its start in the fold; Rail’s current section is bold over its tint and bar; Tabs and SectionBar draw one bar under it; crumbs are `.mc-type-caption` in the secondary ink, split by ChevronRightIcon. The rail’s labels are the label role at base, primary tabs base, secondary tabs sm.',
      breaks: [
        'Nav and Rail current items turn bold; crumbs are secondary ink, not accent',
      ],
      keep: 'Keep: one way of saying “you are here” at every tier. A revert restores each tier’s own marker in its CSS section.',
      reach: 5,
      shots: {
        before: 'nav-one-current-signal-before.webp',
        after: 'nav-one-current-signal-after.webp',
      },
    },
    {
      id: 'tabs-sliding-indicator',
      title:
        'One marker slides between tabs once measured; before hydration each tab draws its own bar.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Ease in and out for something moving on screen.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Let a keyboard action land at once; show what is used many times a day instantly.',
        },
        {
          chapter: 'motion',
          anchor: 'finishing-touches',
          says: 'Animate transform only, on whole pixels.',
        },
      ],
      where: ['/tabs/#links', '/tabs/#panels', '/section-shell/#frames'],
      before: 'Each tab drew its own 3px (2px secondary) bottom border.',
      after:
        '`useTabIndicator` writes `--mc-tab-indicator-x` and `-w`, rounded, on the bar; one `.mc-tab-indicator`, 1px wide and 3px (2px) tall, moves by `translateX(x) scaleX(w)` over `--mc-duration-move × pace × move` on `--mc-ease-in-out`. The first placement has no transition; the panel swaps at once.',
      breaks: [],
      keep: 'Keep: the marker’s travel says where the view went, delaying nothing. A revert deletes `indicator.ts`’s first hook and the marker’s rules.',
      reach: 4,
    },
    {
      id: 'tabs-panel-look',
      title:
        'Panel-mode Tabs look like link-mode Tabs, in one framed region: the tablist over a hairline, the panel beneath.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Tabs that switch views look alike, whether or not the address changes.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'What shares a boundary reads as one group.',
        },
      ],
      where: ['/tabs/#panels', '/tabs/#chosen'],
      before:
        'Folder tabs: the chosen tab had a 3px top border and joined a separately bordered panel.',
      after:
        '`.mc-tabs` is one card-fill frame with a hairline and `--mc-radius-lg`; the tabs sit in its first row as link mode’s do, under the sliding marker.',
      breaks: ['Panel-mode Tabs’ look'],
      keep: 'Keep: one tab language. A revert restores the folder-tab rules in the Tabs section.',
      reach: 3,
    },
    {
      id: 'tabs-more-overflow',
      title:
        'Tabs that do not fit go behind a labelled More menu, the current tab always shown; unhydrated bars scroll with fading edges.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'progressive-disclosure',
          says: 'Show what most need, and the rest one labelled step away.',
        },
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'Keep the item that matters where it is seen.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show the options rather than make the reader remember them.',
        },
      ],
      where: ['/tabs/#narrow', '/tabs/#no-js'],
      before:
        'A bar wider than its row scrolled sideways, and script scrolled the current tab into view.',
      after:
        'A ResizeObserver hides the tabs past the row and lists them in a trailing `Menu` (`trigger="More"`, `variant="text"`); the current tab takes the last slot. A More item for a link follows the hidden link itself, so a router’s handler runs. With no JS the bar scrolls, `mask-image` fading an edge with more beyond, driven by `animation-timeline: scroll(self inline)`.',
      breaks: [],
      keep: 'Keep: nothing hides off the edge unlabelled. A revert drops `useOverflow`, `TabMore` and the fade.',
      reach: 3,
    },
    {
      id: 'nav-counts',
      title:
        'Tabs and rail items carry an optional count of what waits, heard as its `countLabel`.',
      rules: [
        {
          chapter: 'journey',
          anchor: 'zeigarnik-effect',
          says: 'Unfinished tasks stay in mind; show what is left.',
        },
        {
          chapter: 'persuasion',
          anchor: 'the-test',
          says: 'A lever stays only if it serves the reader’s own goal, truthfully.',
        },
      ],
      where: ['/tabs/#counts', '/rail/#counts', '/section-shell/#frames'],
      before: 'No count could be shown on a tab or a section.',
      after:
        '`NavLink` and a panel take `count` and `countLabel`; Tabs and Rail draw a pill in tabular numerals and the secondary ink, `aria-hidden`, with “, {countLabel}” in visually hidden text. Nav ignores it. Documented as a real, current count only.',
      breaks: [],
      keep: 'Keep: a section with work waiting says so where the reader chooses. A revert removes `NavCount` and the two props.',
      reach: 3,
    },
    {
      id: 'nav-fold',
      title:
        'Nav’s fold grows from its Menu button and leaves over the exit, in 44px rows; the button blurs to a close and reads Close; Escape closes it.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Grow a popover from the button that opened it; blur through an icon change.',
        },
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'An exit a little faster than its enter.',
        },
        {
          chapter: 'element',
          anchor: 'controls',
          says: 'Every target 44×44 by default.',
        },
      ],
      where: ['/nav/#current', '/site-header/#current'],
      before:
        'The fold appeared at once, 2.25rem rows, the button a bordered “Menu” word, and Escape did nothing.',
      after:
        'The panel scales from `--mc-grow-from` at its button’s corner through `@starting-style`, and fades out over `--mc-duration-exit` with `display` `allow-discrete`; rows are 2.75rem. The toggle is 2.75rem tall, a hamburger that `Swap effect="blur"` turns into a close, its words Menu and Close. Once hydrated Escape closes the fold and returns focus to the toggle.',
      breaks: [],
      keep: 'Keep: the panel belongs to its button. A revert drops the fold transition rules and `FoldToggle`’s icon.',
      reach: 4,
    },
    {
      id: 'rail-current-and-footer',
      title:
        'Rail pins `footerSections` to its end, and its narrow toggle names the current section.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'Put what is used least at the end, where it is still found.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show where the reader is rather than make them recall it.',
        },
      ],
      where: ['/rail/#counts', '/section-shell/#frames'],
      before:
        'Every section sat in one list; the narrow toggle read “Sections” whatever was current.',
      after:
        '`footerSections` follow a hairline at the panel’s end, the sections’ list filling the room above; under 48rem the toggle reads the current section with a chevron (“Sections: Topics” to a reader), its panel growing in as Nav’s does.',
      breaks: [],
      keep: 'Keep: a narrow page says where it is before it is opened. A revert drops the prop and restores `label` in the toggle.',
      reach: 3,
    },
    {
      id: 'rail-collapsible',
      title:
        'A collapsible Rail narrows to its icons, each label a Tooltip, the choice kept and applied before first paint.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'progressive-disclosure',
          says: 'Let the reader set the secondary aside.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Swap tooltips instantly while one is open.',
        },
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'State that changes the layout is set before first paint.',
        },
      ],
      where: ['/rail/#collapsible'],
      before: 'The rail was always 15rem.',
      after:
        '`collapsible`, honoured when every section has an `icon`, adds a Collapse sidebar / Expand sidebar IconButton at the rail’s foot, which toggles `.mc-rail-collapsed` on `<html>` and stores `mc-rail`; `displayScript` applies it before paint. A SectionShell’s column narrows to 3.5rem at once and the labels fade over `--mc-duration-exit`.',
      breaks: [],
      keep: 'Keep: room for wide work on demand. A revert drops the prop, the CSS and the one key in `displayScript`.',
      reach: 2,
    },
    {
      id: 'section-shell-sticky-links',
      title:
        'SectionShell’s links are a secondary-tier bar that sticks to the section’s top, with the marker and More.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Keep the views in sight as the reader scrolls.',
        },
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'Every anchor target clears the sticky header.',
        },
      ],
      where: ['/section-shell/#frames'],
      before: 'A primary-size bar that scrolled away with the content.',
      after:
        'The links take `mc-tab-links-secondary`, `position: sticky; top: 0` on the ground, and the page’s scroll padding clears their one line; the tiers run Rail, the section’s links, the page’s PageHeader.',
      breaks: ['SectionShell’s links are the secondary size'],
      keep: 'Keep: the section’s views stay a click away. A revert removes the sticky rules and the secondary class.',
      reach: 3,
    },
    {
      id: 'section-bar',
      title:
        'SectionBar, React and Astro, marks the section in view and slides its marker to it; with no script, nothing is marked.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Mark the one that matters.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show where on the page the reader is.',
        },
      ],
      where: ['/section-bar/#spy', '/site-header/#astro'],
      before: 'A raw `<nav class="mc-section-bar">` of links, none marked.',
      after:
        '`SectionBar` (`links`, `label`) renders the bar; an IntersectionObserver line at the bar’s foot marks the section reached `aria-current="location"`, accent and bold, and the 2px marker slides there. `SectionBar.astro` renders it statically and runs the same spy in a module script. A click jumps, with no smooth scroll.',
      breaks: [],
      keep: 'Keep: a long page says which part is being read. A revert deletes the component, the adapter and their call sites.',
      reach: 3,
    },
    {
      id: 'page-header-action-row',
      title:
        'PageHeader has one action row, the primary at its end on the title’s baseline, and a display-role title over a 60ch description.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Make the one action that matters most the one that differs.',
        },
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'Put the primary where the eye ends.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'The action belongs to the title it sits beside.',
        },
        {
          chapter: 'region',
          anchor: 'text-and-tables',
          says: 'Space stacked text by the line height of the smaller text.',
        },
      ],
      where: [
        '/page-header/#actions',
        '/page-header/#destructive',
        '/page-header/#wide-actions',
      ],
      before:
        '`actions` was one slot, aligned to the bottom of the description; the title was `--mc-text-xl`; the description was capped at 42rem, 0.5rem under the title.',
      after:
        '`action`, `secondaryActions`, `actionStatus` and `destructiveAction` lay out as Card’s and FormActions’ row: destructive apart at the start, then secondaries, status and the primary. The row shares the title’s row on its baseline and wraps under it, intrinsically, so it holds on a page whose CreateButton docks. The title is `.mc-type-display`; the description is capped at 60ch, 1lh below.',
      breaks: [
        '`PageHeader`’s `actions` is removed: use `action`, `secondaryActions`, `actionStatus` and `destructiveAction`',
        'PageHeader is no longer a size container',
        '`.mc-page-header-titles` is gone: the title and the action share `.mc-page-header-row`',
      ],
      keep: 'Keep: a page has one primary in a fixed place. A revert restores `actions` and the container query, and its call sites.',
      reach: 5,
      shots: {
        before: 'page-header-action-row-before.webp',
        after: 'page-header-action-row-after.webp',
      },
    },
    {
      id: 'page-header-crumbs-fold',
      title:
        'Under 36rem of its own width, more than two ancestors fold to the first, a “…” button and the last.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'The first and last of a series are remembered best.',
        },
        {
          chapter: 'flow',
          anchor: 'progressive-disclosure',
          says: 'Show the rest one step away.',
        },
      ],
      where: ['/page-header/#narrow'],
      before: 'Every crumb wrapped onto as many lines as it took.',
      after:
        'Once hydrated, a ResizeObserver folds the middle crumbs behind a button named “Show {n} more”, which reveals them in place and focuses the first; with no JS every crumb shows.',
      breaks: [],
      keep: 'Keep: a deep page’s way back fits a phone. A revert drops `useNarrow` and the button.',
      reach: 2,
    },
    {
      id: 'page-header-sticky',
      title:
        'A `sticky` PageHeader shows a compact copy of its title, status and action at the top once the heading scrolls away.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Keep what the page is, and its action, in view.',
        },
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Ease out for enter and exit; an exit a little faster.',
        },
      ],
      where: ['/page-header/#sticky'],
      before: 'The header scrolled away with its action.',
      after:
        'An IntersectionObserver on the heading mounts a fixed `StickyBar` across the header’s `main` column: the title in `.mc-type-heading`, the status and `action`. It rises down with `.mc-rise` and leaves over `--mc-duration-exit`; it is `aria-hidden` and its controls `tabIndex=-1`, so one header is heard.',
      breaks: [],
      keep: 'Keep: opt-in, for long task pages. A revert drops the prop and `Condensed`.',
      reach: 2,
    },
    {
      id: 'sticky-bar-action-row',
      title:
        'StickyBar holds a form’s action row, and casts a shadow toward the content only while it is stuck.',
      rules: [
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'Place a destructive action away from the safe one.',
        },
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'Say what happened beside what it concerns.',
        },
        {
          chapter: 'element',
          anchor: 'space-and-depth',
          says: 'Depth says what is above the page.',
        },
      ],
      where: ['/sticky-bar/#long-form'],
      before: 'Children only, in source order, always flat on its hairline.',
      after:
        '`action`, `secondaryActions`, `actionStatus` and `destructiveAction` lay out as PageHeader’s row after any `children`. A sentinel’s IntersectionObserver sets `data-stuck`, which fades in a `--mc-shadow-raised` pseudo-element over `--mc-duration-enter`, opacity only; a bottom bar’s is mirrored upward. Documented for forms taller than the viewport.',
      breaks: [
        'StickyBar renders a hidden `.mc-sticky-bar-sentinel` before itself, which takes a gap of its own in a flex or grid parent',
      ],
      keep: 'Keep: a long form’s actions are always one reach away, and the shadow says the bar floats. A revert drops the props, the sentinel and `::after`.',
      reach: 2,
    },
    {
      id: 'split-view-divider',
      title:
        'SplitView’s divider is a 2.75rem target round a line and a grip, lifted while dragged and reset by a double-click.',
      rules: [
        {
          chapter: 'element',
          anchor: 'controls',
          says: 'Every target is 44×44 by default; grow the hit area, not the drawing.',
        },
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Lift what is in the air.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-prägnanz',
          says: 'A grip reads as something to hold.',
        },
      ],
      where: ['/split-view/#side-by-side'],
      before: 'A 3px line in a 0.75rem track, the track the whole target.',
      after:
        'The track stays 0.75rem; an `::after` at `inset-inline: -1rem` makes the target 2.75rem. A 1px line and a 4×24px grip in `--mc-line-input` turn accent on fine hover and focus. Dragging lifts the grip with `.mc-lift[data-lifted]` at 1.05 × move, settling over `--mc-duration-enter`, and `:root.mc-split-dragging` holds the cursor and selection. A double-click returns to `defaultShare`.',
      breaks: [],
      keep: 'Keep: a thumb can find the divider. A revert restores the old divider rules and drops the grip.',
      reach: 3,
    },
    {
      id: 'split-view-narrow-tabs',
      title:
        'Under 40rem of its own width, SplitView shows one pane at a time under Tabs; `narrow="stack"` keeps the stack.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'cognitive-load',
          says: 'One scroller at a time.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-prägnanz',
          says: 'The simplest form wins.',
        },
      ],
      where: ['/split-view/#tabbed', '/split-view/#stacked'],
      before: 'Two half-height scrollers stacked.',
      after:
        'Once hydrated and under 40rem, with `endLabel` given and `end` not null, the panes become panel-mode Tabs named `startLabel` and `endLabel`, the choice kept under `${storageKey}-narrow`. With `end` null the start pane fills alone. Before hydration, and with `stack`, they stack as before.',
      breaks: [
        'SplitView’s default under 40rem is Tabs: pass `narrow="stack"` for the stack',
      ],
      keep: 'Keep: a phone reads one pane whole. A revert drops the prop and the tabbed branch.',
      reach: 3,
    },
    {
      id: 'display-choices-segments',
      title:
        'DisplayChoices are two segmented choices, Theme and Motion, and a theme a pointer picks crossfades.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Two mode switches look alike.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'System says what it resolves to now.',
        },
        {
          chapter: 'screen',
          anchor: 'cognitive-load',
          says: 'Use the names people already know.',
        },
        {
          chapter: 'screen',
          anchor: 'aesthetic-usability-effect',
          says: 'A smooth change reads as care.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Let a keyboard action land at once.',
        },
      ],
      where: ['/display-choices/', '/display-controls/'],
      before:
        'Theme was a radio list (System, Light, Dark); motion a “Stop animations” checkbox; a theme changed at once.',
      after:
        'Theme is `Choice look="segments"`: System (light|dark), Light, Dark. Motion is `Choice look="segments"`: Full, Reduced, the same `useStill` state. A pointer’s theme change runs `document.startViewTransition` with a root crossfade over `--mc-duration-enter`; after a key it is instant. The panel is 19rem wide.',
      breaks: [
        'DisplayChoices’ controls and labels: the Stop animations checkbox is the Motion choice',
        'DisplayChoices wants about 18rem: in a narrower rail its equal segments clip “System (light)”',
      ],
      keep: 'Keep: the two display modes read as one kind of control. A revert restores the list and the checkbox.',
      reach: 3,
    },
    {
      id: 'cite-copy-primary',
      title:
        'CiteThisPage’s one primary is Copy citation, which says it copied; RIS and BibTeX are links under Download as.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Take the work the system can do off the reader.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'One primary.',
        },
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'A copy icon becoming a check crossfades within its box.',
        },
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'Say what failed, and how to go on.',
        },
      ],
      where: ['/cite-this-page/'],
      before:
        'The citation as text and two secondary Buttons, Download RIS and Download BibTeX; copying was the reader’s.',
      after:
        'A full-width primary Copy citation writes `formatCitationText` to the clipboard; its icon blurs from copy to check through `Swap`, holds 2s and swaps back, and a polite status says “Citation copied”. A refused clipboard selects the citation and says “Press Ctrl+C (⌘C) to copy”. RIS and BibTeX are links after “Download as”.',
      breaks: ['The download Buttons are links named RIS and BibTeX'],
      keep: 'Keep: the common task is one press. A revert restores the two Buttons.',
      reach: 2,
    },
  ],
}
