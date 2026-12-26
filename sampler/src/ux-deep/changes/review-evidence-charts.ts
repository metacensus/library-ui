import type { Task } from '../changes'

export const task: Task = {
  issue: 785,
  name: 'Review, evidence and charts',
  changes: [
    {
      id: 'history-list',
      title:
        'Timeline and CommentThread share one history list: every mark on one rail, the rows under a pill per day, one actor’s run under one mark.',
      rules: [
        {
          chapter: 'region',
          anchor: 'uniform-connectedness',
          says: 'Connect the steps of a sequence.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'A day’s rows sit together under their label.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'A day is one region under its pill.',
        },
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'The system works out the day and the run.',
        },
        {
          chapter: 'screen',
          anchor: 'cognitive-load',
          says: 'Say the date once per day, not on every row.',
        },
      ],
      where: [
        '/timeline/#people-and-tools',
        '/timeline/#relative',
        '/timeline/#runs',
        '/comment-thread/#open',
      ],
      before:
        'Each Timeline row read “A. Example answered the task, 2 Dec 2026, 14:05 UTC”, a 1.25rem person mark or a 1rem tool mark with its own margin, and a `::before` rule per item; CommentThread drew its comments in a list of its own with no rule.',
      after:
        'A new internal `review/history.tsx`, `HistoryList`, draws both. Every mark is a 1.5rem box, a person’s round and a tool’s square, centred on one 1.5px rail that runs the list. Each day is an `<li>` holding a pill label on the rail (“Today”, “Yesterday”, the weekday within 7 days, else “12 Dec 2026”, in `timeZone` without `now`) and an `<ol aria-labelledby>`. A row shows only its time, “14:05 UTC”, or today’s in words. One actor’s rows within 10 minutes share one mark and name, the later ones a 0.375rem dot on the rail, the name still said. Nothing reads the clock.',
      breaks: [
        'Timeline gains `group?: ‘day’ | ‘none’`, `day` by default, and its rows’ time text is the time alone',
        'Timeline’s root is a `div.mc-timeline` holding the `ol.mc-history`; its HTML attributes are a `div`’s',
        'The rows are `.mc-history-row`; `.mc-timeline > li`, `.mc-timeline-detail`, `.mc-comment-thread-comments > li` and `.mc-comment-thread-body`’s list markup are gone',
      ],
      keep: 'Keep: one way to draw a history, read by day. A revert restores Timeline’s own list and its per-item rule, and CommentThread’s.',
      reach: 3,
    },
    {
      id: 'timeline-collapse',
      title:
        'A long Timeline shows its most recent events and folds the rest behind a disclosure at its old end; an event added later rises in.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'progressive-disclosure',
          says: 'The rest one labelled step away.',
        },
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Ease out for enter.',
        },
      ],
      where: ['/timeline/#collapsed', '/comment-thread/#open'],
      before: 'Every event showed; nothing moved.',
      after:
        'New props `collapseAfter` and `showEarlierLabel(count)`, “Show 3 earlier events” by default. The disclosure is a `<details>` styled as a text button, so it opens with no JS; the folded rows sit in the list in place, shown by CSS once it opens, and focus moves to the first shown. An event added after mount takes `.mc-rise`; the first render is still.',
      breaks: [],
      keep: 'Keep: a long history leads with what is recent. A revert drops the two props and the rise.',
      reach: 2,
    },
    {
      id: 'comment-thread-recomposed',
      title:
        'CommentThread is one collapsible Card: a head that counts, the history, a growing reply box and Card’s one action row; resolving swaps the chip and folds it.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'Reply, Resolve and the status share one row.',
        },
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Swap elements in place.',
        },
        {
          chapter: 'flow',
          anchor: 'peak-end-rule',
          says: 'Make success unmistakable.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'The folded thread shows its last word.',
        },
      ],
      where: [
        '/comment-thread/#open',
        '/comment-thread/#resolved',
        '/comment-thread/#failed',
      ],
      before:
        'Open, a plain Card with Resolve in its action row and, under the comments, a form holding Reply and the StatusLine; resolved, a second, collapsible Card, so the two states shared no element. The head’s meta said who resolved it only.',
      after:
        'One collapsible Card in both states. Its head: `about`, the Open or Resolved chip through `Swap effect="blur"`, and “2 comments · last by B. Sample, 2 Dec 2026, 09:05 UTC”. Its body: the `HistoryList`, then a Field “Your reply” over a Textarea from 2 rows to 10. One action row: Resolve, its label becoming “Reply and resolve” through `Swap effect="fade" reserve`; the StatusLine; Reply, `type="submit" form={formId}`. While a reply sends, it waits at the list’s end at 60% opacity, “Sending”. Resolving folds the card to its last comment’s first line. New props `countLabel`, `lastByLabel`, `resolvedByLabel` and `sendingRowLabel`.',
      breaks: [
        'Reply moves out of the form into the Card’s action row, after Resolve and the StatusLine, so Tab reaches the box, Resolve, then Reply',
        'An open thread is a collapsible Card too: its head is a `<summary>`, a Tab stop',
        'The head’s meta always counts the comments; the resolved one reads “… · resolved by …”',
        '`.mc-comment-thread-send` is gone',
      ],
      keep: 'Keep: one card that changes state in place. A revert restores the two Cards and the send row in the form.',
      reach: 3,
    },
    {
      id: 'compare-by-choosing',
      title:
        'Compare is resolved by pressing the version to keep: each differing field a native radio group, one caution bar per open field, and a sticky progress row.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'Each version is a box, and pressing it keeps it.',
        },
        {
          chapter: 'screen',
          anchor: 'occams-razor',
          says: 'One control per field, the thing itself.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'One state signal, not a chip per field.',
        },
        {
          chapter: 'flow',
          anchor: 'goal-gradient-effect',
          says: 'Show progress, counting what is done.',
        },
        {
          chapter: 'journey',
          anchor: 'zeigarnik-effect',
          says: 'Show what remains, and go to it.',
        },
        {
          chapter: 'flow',
          anchor: 'peak-end-rule',
          says: 'Make success unmistakable.',
        },
      ],
      where: ['/compare/#reviewers', '/compare/#stacked', '/compare/#resolved'],
      before:
        'Each differing field carried a “Differs” or “Resolved” StatusChip and, under both versions, a SegmentedControl-style Choice “Keep for {label}”; keepAll sat above the fields, and the count only in the closing StatusLine.',
      after:
        'Each differing field is a `radiogroup` labelled by its heading. Each version is a `<label class="mc-compare-version">` box round a hidden native radio named for the field, its accessible name the version’s `pick`; the kept box carries `data-compare-kept`, a 2px accent edge and a CheckIcon through `Swap effect="blur"`, and the other drops to secondary ink. A little-changed text keeps its inline line, with two radio pills in the Choice pills’ look under it. An open field draws a 3px caution bar at its start (“Differs”, heard), a resolved one a positive check by its label. A row sticks at `--mc-sticky-bar-top`: a Meter, “1 of 4 differences resolved” through `Odometer`, Next unresolved, which scrolls to and focuses the next open field’s first radio, and keepAll. All resolved, the Meter turns positive and the closing StatusLine’s check blurs in. The matching fields fold into a DescriptionList `layout="rows"`.',
      breaks: [
        'The per-field Choice segments (“Keep for {label}”) and `.mc-compare-status` are gone',
        'A field is `role="radiogroup"`, not `role="group"`',
        '`.mc-compare-all` moves into `.mc-compare-progress`',
      ],
      keep: 'Keep: the choice is the thing chosen, and the page counts down to done. A revert restores the chips and segments.',
      reach: 2,
    },
    {
      id: 'attribution-flags-inline',
      title:
        'Attribution sets each flag on the step it concerns, and the current value apart from the earlier ones.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'A flag sits beside what it concerns.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'The value that holds now is the one that differs.',
        },
      ],
      where: ['/attribution/'],
      before:
        'Every flag sat in a list of StatusChips under the steps, apart from the step it was about; every value was medium weight.',
      after:
        '`toolReplaced` follows the tool’s step, `personChanged` the person’s change after a tool, and `staleCheck` the last check, each an inline StatusChip after the step’s words. The last set step’s value is ink at 600; earlier values are secondary ink.',
      breaks: ['`.mc-attribution-flags` is gone'],
      keep: 'Keep: a flag read where it applies. A revert restores the list under the steps.',
      reach: 2,
    },
    {
      id: 'excerpt-rule',
      title:
        'An Excerpt carries its resolution as a rule at its start, the quote on the tint PdfReader marks a place in, at the regular weight.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'One place looks alike in the excerpt, the reference and the reader.',
        },
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'Bold one or two things per view.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-prägnanz',
          says: 'The simplest shape that carries it.',
        },
      ],
      where: ['/excerpt/', '/source-ref/'],
      before:
        'The quote was 600 weight in ink, framed by its context in secondary ink; nothing but the badge said how it landed.',
      after:
        'A 3px rule at the inline start: solid accent when exact, solid caution when approximate, dashed caution for a page, dotted problem when missing, the styles SourceRef’s underline uses; `data-resolution` on the figure. The quote is regular weight in the purple tint pair; the prefix and suffix trail off in “…” through CSS `content`.',
      breaks: ['The quote is no longer bold'],
      keep: 'Keep: excerpts stack in previews and lists, and a bold quote in each spends the view’s emphasis. A revert takes the rule and tint out.',
      reach: 2,
    },
    {
      id: 'backlinks-rows',
      title:
        'Backlinks counts its rows in its label, each an unbulleted row with its relations as grey Chips.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'A relation looks like every other tag.',
        },
      ],
      where: ['/backlinks/#cited', '/backlinks/#relation'],
      before:
        'A bulleted list, each relation’s words joined by “, ” in small secondary text after its SourceRef.',
      after:
        'The label reads “Also cited by (3)”; the rows are an unbulleted `ul.mc-backlinks-list`, each SourceRef followed by a grey Chip per relation.',
      breaks: ['`.mc-backlinks-relation` is gone; the label carries its count'],
      keep: 'Keep: a relation reads as a tag. A revert restores the bullets and the joined words.',
      reach: 1,
    },
    {
      id: 'chart-callout',
      title:
        'A chart speaks at the mark: a callout over the active mark glides between marks, and the others dim to 0.4.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'The words sit at the mark they describe.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Let a keyboard action land at once.',
        },
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Start a scale-in from 0.95.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Focus plus context: the active mark stands apart.',
        },
      ],
      where: ['/chart-frame/#forest-plot', '/chart-frame/#event-chart'],
      before:
        'A readout line under the chart, `.mc-chart-readout`, showed the hint until a mark was active, then that mark’s words; every mark stayed at full strength.',
      after:
        'An `aria-hidden` `.mc-chart-callout` on the float surface sits at the top centre of the active mark’s hit rect, measured through the SVG’s scale. It glides on `translate` over `--mc-duration-move` on `--mc-ease-in-out` times `--mc-pace` and `--mc-move`, so it lands at once on an arrow key and under reduced motion; it first appears through `mc-grow-in` from its bottom centre. It goes when the pointer leaves and focus is elsewhere. While a mark is active the others drop to 0.4 opacity over `--mc-duration-move` times `--mc-pace`. The hint shows as a caption only while a mark has keyboard focus, and stays in `<desc>`.',
      breaks: ['`.mc-chart-readout` is gone'],
      keep: 'Keep: the eye stays on the mark. A revert restores the readout line.',
      reach: 2,
    },
    {
      id: 'chart-entrance',
      title:
        'A chart’s marks come in one after another the first time it scrolls into view, and its table’s summary is a text button with a turning chevron.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Stagger a group’s entrance, inside the budget.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'A disclosure looks like the library’s others.',
        },
      ],
      where: ['/chart-frame/#event-chart'],
      before:
        'The marks drew at once; the table’s summary was plain text with the browser’s marker.',
      after:
        'ChartFrame arms on the motion kit’s arrival, as `Stagger on="view"` does: below the fold its marks wait, and once scrolled to each fades and scales from 0.95 about its own centre, `min(--mc-stagger-step, 300ms / count)` after the one before, then the frame settles and a redraw shows them at once. The summary is `mc-button mc-button-text` with a ChevronRightIcon turning 90°; the `table` is documented to take `mc-table`, as the sampler’s do.',
      breaks: [
        'The marks sit in `.mc-chart-plot`, the SVG no longer the figure’s direct child',
      ],
      keep: 'Keep: the data arrives in reading order. A revert drops the arrival and the summary’s look.',
      reach: 1,
    },
  ],
}
