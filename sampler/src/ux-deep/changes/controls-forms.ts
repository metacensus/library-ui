import type { Task } from '../changes'

export const task: Task = {
  issue: 786,
  name: 'Controls and forms',
  changes: [
    {
      id: 'button-danger-intent',
      title:
        'Button’s emphasis and intent are two props: `variant` says how loud, `danger` what kind.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look, and things that behave differently another.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Make the one action that matters most the one that differs.',
        },
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'Place a destructive action away from the safe one.',
        },
      ],
      where: [
        '/button/#danger',
        '/confirm-dialog/#danger',
        '/form-actions/#row',
      ],
      before:
        '`variant="danger"` was a fifth variant, always a solid Garnet fill, so a bar with Save and Delete held two solids.',
      after:
        '`danger` on `primary` is solid Garnet, for a destructive step’s confirm; on `secondary` a Garnet outline and ink, for a bar; on `text` Garnet ink. ConfirmDialog’s confirm is `<Button danger>`.',
      breaks: ['`variant="danger"` is `danger` (with the default `primary`)'],
      keep: 'Keep: a bar holds one solid, and a destructive action reads as one at any emphasis. A revert puts the `danger` variant and `.mc-button-danger`’s fill back, and ConfirmDialog’s one line.',
      reach: 4,
    },
    {
      id: 'button-icon-slots',
      title:
        'Button draws an `icon` before its words or an `iconEnd` after them, the padding on that side 0.25rem less.',
      rules: [
        {
          chapter: 'element',
          anchor: 'space-and-depth',
          says: 'Pad a control about twice as much on the sides as on the top and bottom.',
        },
      ],
      where: ['/button/#icons'],
      before:
        'An icon was a child beside the words, with no gap of its own and the full 1rem padding on its side.',
      after:
        '`icon` and `iconEnd` draw at 1.25em, `--mc-gap-within` from the words, and drop the padding on their side to 0.75rem.',
      breaks: [],
      keep: 'Keep: an icon sits optically centred, set the same everywhere. A revert removes the two props and their classes.',
      reach: 3,
    },
    {
      id: 'button-state',
      title:
        'Button answers its own press: `state` swaps it to a spinner and `pendingLabel`, then a check and `doneLabel`, at one width.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Swap elements in place; blur through an icon change.',
        },
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'A form submits once.',
        },
        {
          chapter: 'flow',
          anchor: 'peak-end-rule',
          says: 'Make success unmistakable.',
        },
      ],
      where: ['/button/#state', '/submit-button/#submit'],
      before:
        'A caller swapped the words itself and set `disabled` while pending, which dropped focus to the page, as the Review desk’s Summary works around.',
      after:
        'The words cross-fade and the icon blurs through `Swap`, over a hidden copy of each state so the width holds. Pending sets `aria-busy` and `aria-disabled`, keeps focus and ignores presses; the types ask for both labels once `state` is given.',
      breaks: [],
      keep: 'Keep: every async action reads alike and cannot send twice. A revert removes `state` and its labels; callers go back to their own words.',
      reach: 4,
    },
    {
      id: 'button-soft-disabled',
      title:
        '`softDisabled` looks and acts disabled but stays focusable, so its `aria-describedby` reason can be reached.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show options and current values instead of asking for them from memory.',
        },
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'Fields sit inside a form with a submit button.',
        },
      ],
      where: ['/button/#soft-disabled'],
      before:
        '`disabled` was the only way to hold a button, and a disabled button is skipped by Tab, its reason never heard.',
      after:
        '`aria-disabled="true"` at half opacity; a click, Enter or Space does nothing, and a submit button sends no submit.',
      breaks: [],
      keep: 'Keep: the reason a button waits is reachable. A revert removes the prop.',
      reach: 2,
    },
    {
      id: 'icon-button-pressed-icon',
      title:
        'IconButton is Button’s `icon` slot, and a toggle’s `pressedIcon` blurs in over the rest icon.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Blur through an icon change.',
        },
      ],
      where: ['/icon-button/#pressed-icon'],
      before:
        'A pressed IconButton showed only a fill change; its icon was its children.',
      after:
        'The icon is Button’s `icon`; with `pressedIcon`, pressing swaps it by `Swap effect="blur"`.',
      breaks: [],
      keep: 'Keep: a toggle’s state shows in its shape. A revert removes `pressedIcon`.',
      reach: 2,
    },
    {
      id: 'create-button-in-header',
      title:
        'CreateButton is the PageHeader’s primary Button from 48rem, and docks to the corner as a round button below.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'cognitive-load',
          says: 'Follow the conventions people already know.',
        },
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'Put the most important items at the start and end.',
        },
        {
          chapter: 'element',
          anchor: 'controls',
          says: 'Every target is 44×44 by default.',
        },
      ],
      where: ['/create-button/#corner', '/app/#/people'],
      before:
        'A rounded square fixed at the bottom-end corner at every width, rendered last in `main`, with 5.5rem of foot room on every page.',
      after:
        'Rendered in PageHeader’s `actions`: a primary `Button` with the plus `icon` from 48rem; below, the same element fixed at the corner, 3.5rem round, the plus alone, its words a `Tooltip` on keyboard focus and hover, `--mc-shadow-raised`, growing in from the corner by the grow keyframes. The foot room, the toast lift and the KeyControl lift apply only below 48rem.',
      breaks: [
        'CreateButton renders in PageHeader’s `actions`, not last in `main`',
        '`.mc-create-button`’s foot room and the corner apply only below 48rem; its corner radius is round',
        '`.mc-create-button-icon` is gone: the button is `.mc-create-button-action`, its words `.mc-create-button-label`',
      ],
      keep: 'Keep: on a desktop the action sits where actions are looked for and the corner is free for toasts and KeyControl. A revert restores the fixed square and moves the desk’s People and the sampler’s button back to the end of `main`.',
      reach: 3,
    },
    {
      id: 'form',
      title:
        '`Form` times its Fields’ checks, sends once, and answers the submit in place.',
      rules: [
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'A field validates when it loses focus, and again on submit; a form submits once.',
        },
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Move complexity into the system.',
        },
      ],
      where: ['/form/#invite', '/form/#held'],
      before:
        '`.mc-form` was a class on a caller’s `<form>`; checking, the submit guard and the answer were each caller’s.',
      after:
        '`<Form onSubmit>` renders `form.mc-form`, `noValidate` once hydrated, the browser’s own checks standing in until then. A submit checks every Field and, if one fails, shows each error, opens its folds and focuses the first; a promise holds it pending, then done for `doneFor` (1500ms) or failed with its message; a submit while pending is dropped; `status` and `error` hand it to a form library.',
      breaks: [],
      keep: 'Keep: a form behaves one way everywhere with no code per form. A revert removes Form; callers keep `.mc-form` on their own element.',
      reach: 4,
    },
    {
      id: 'field-validation',
      title:
        'Field checks its control’s native constraints as focus leaves, then on each keystroke while invalid, never while first typing.',
      rules: [
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'A field already marked invalid re-checks as it is edited, so the error clears the moment it is fixed.',
        },
      ],
      where: ['/field/#checked', '/form/#invite'],
      before: 'A Field showed only the `error` a caller passed it.',
      after:
        '`required`, `type`, `pattern` and the limits are read from the control’s `ValidityState`; `messages` words each, else the browser’s `validationMessage`. A given `error` always wins.',
      breaks: [],
      keep: 'Keep: native constraints are enough for most forms. A revert removes the check and `messages`.',
      reach: 4,
    },
    {
      id: 'field-regions',
      title:
        'A Field reads label, hint, control, error; its error carries AlertIcon and a bar outside its start.',
      rules: [
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'Put a field’s label above it.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Carry the difference in shape as well as colour.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'Set the space within a group smaller than the space between groups.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Labels that stay visible once a field is filled.',
        },
      ],
      where: [
        '/field/#invalid',
        '/field/#optional',
        '/field/#described-invalid',
      ],
      before:
        'Label, hint and control 0.375rem apart, Fields 1rem apart; an error was alert-ink words alone.',
      after:
        'Label in `.mc-type-label`, hint in `.mc-type-caption`, `--mc-gap-within` apart and Fields `--mc-gap-between`. `optional` draws "(optional)" after the label in the secondary ink. The error rises in with `AlertIcon`; an invalid Field draws a 3px alert bar 0.75rem outside its start, absolutely placed.',
      breaks: [
        '`.mc-field-description` sits in a `.mc-field-hint` row',
        '`FieldError` renders `AlertIcon` before its words',
        'Fields in `.mc-form` are 1.5rem apart, and a label 0.5rem from its control',
      ],
      keep: 'Keep: an error is found by shape and its hint stays. A revert takes the regions, the bar and the icon back out of form.tsx and the Form kit section.',
      reach: 4,
    },
    {
      id: 'textarea-grows',
      title:
        'Textarea grows with its content from `rows` to 20 lines, and counts against `maxLength`.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Move complexity into the system.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show current values instead of asking for them from memory.',
        },
      ],
      where: ['/textarea/#field', '/textarea/#counted'],
      before:
        'A fixed box of `rows`, dragged by hand; nothing said how close a limit was.',
      after:
        '`field-sizing: content` with a minimum of `rows` lines and a scroll past 20; with `maxLength`, "n of max" in `.mc-numeric` at the end of the hint row, said politely from 90%.',
      breaks: [],
      keep: 'Keep: the box fits what is written. A revert drops `.mc-textarea` and the count.',
      reach: 3,
    },
    {
      id: 'fieldset',
      title:
        '`Fieldset` draws a group of Fields as one region under a legend; a nested one draws only its legend.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'Draw a background around a group where spacing alone cannot separate it, and nest regions sparingly.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'Set the space within a group smaller than the space between groups.',
        },
      ],
      where: ['/fieldset/#regions'],
      before: 'No grouping element; a form was one run of Fields.',
      after:
        '`--mc-surface` fill, `--mc-radius-lg`, padding twice as wide on the sides; a legend in `.mc-type-subheading` and an optional hint; Fields `--mc-gap-between` apart inside, Fieldsets `--mc-gap-section` apart.',
      breaks: [],
      keep: 'Keep: a long form reads in parts. A revert removes Fieldset.',
      reach: 2,
    },
    {
      id: 'form-actions',
      title:
        '`FormActions` lays out a form’s last row: the primary first, the secondary next, the destructive one at the far end.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'Put the most important items at the start and end.',
        },
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'Place a destructive action away from the safe one.',
        },
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'An error that needs action stays in place, beside what it concerns, in a role="alert" notice.',
        },
      ],
      where: ['/form-actions/#row', '/form-actions/#narrow', '/app/#/people'],
      before:
        '`.mc-form-actions`, a wrapping flex row, held whatever a caller put in it, in any order.',
      after:
        '`action`, `secondaryActions`, `actionStatus` and `destructiveAction` (pushed to the far end) in DOM, visual and Tab order; the Form’s failure in a `role="alert"` line with AlertIcon above; under 24rem of its own width, full-width stacked buttons, the destructive one set a gap between apart. A dev warning names an `action` that is not a primary, or a second solid.',
      breaks: [
        '`.mc-form-actions` as a bare class on a caller’s row is `<FormActions>`',
      ],
      keep: 'Keep: every form ends alike, and a delete cannot sit under the thumb meant for Save. A revert removes FormActions and sends the desk’s extract and invite forms back to the bare class.',
      reach: 3,
    },
    {
      id: 'submit-button',
      title: '`SubmitButton` is a Form’s primary submit, its state the Form’s.',
      rules: [
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'A form submits once.',
        },
        {
          chapter: 'flow',
          anchor: 'peak-end-rule',
          says: 'Make success unmistakable.',
        },
      ],
      where: ['/submit-button/#submit', '/form/#invite'],
      before:
        'A caller wrote its own pending words and `disabled` on a plain submit Button.',
      after:
        '`<Button type="submit">` with `state` read from the Form: pending, done, and idle again on failure, so its own words read as the retry; `pendingLabel` and `doneLabel` are required.',
      breaks: [],
      keep: 'Keep: the submit says what happened without a line of state. A revert removes SubmitButton.',
      reach: 3,
    },
    {
      id: 'disclosure',
      title:
        '`Disclosure` folds a form’s rarer options behind a row that counts what inside is set.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'progressive-disclosure',
          says: 'Put advanced options one labelled step behind the common path.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show current values instead of asking for them from memory.',
        },
      ],
      where: [
        '/disclosure/#counted',
        '/disclosure/#invalid',
        '/disclosure/#open',
      ],
      before: 'No fold for a form’s options.',
      after:
        'A native `<details>`; its chevron turns 90° over `--mc-duration-enter`, the label is followed by "2 set", counted from the controls inside or given as `set`, and the content rises in. A Form opens it when a Field inside fails on submit, before focus moves there.',
      breaks: [],
      keep: 'Keep: a closed fold never hides a value or an error. A revert removes Disclosure and its section.',
      reach: 2,
    },
    {
      id: 'choice',
      title:
        '`Choice` is the one control for picking among options shown at once, with a `look` for a list, segments, cards or pills.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look.',
        },
        {
          chapter: 'screen',
          anchor: 'occams-razor',
          says: 'Remove parts until removing another would lose something the person needs.',
        },
      ],
      where: [
        '/choice/#list',
        '/choice/#segments',
        '/choice/#cards',
        '/choice/#pills',
        '/choice/#form',
      ],
      before:
        'Five components, RadioGroup, CheckboxGroup, SegmentedControl, ChoiceCards and ToggleGroup, with five shapes of props; ToggleGroup’s pills were `aria-pressed` buttons that needed JS to submit.',
      after:
        'One `Choice`: `label`, `options` (`value`, `label`, `disabled`, `description`, `count`, `tone` on cards), `name`, `disabled`, `hint`, `error`, `required`; `look` `list` (default), `segments`, `cards` or `pills`; `multiple` on list and cards, implied by pills, refused on segments by the types. Every look is native inputs: each submits `name=value` with no JS, one-of moves by arrows, many-of by Tab and Space. It is its own field, with Field’s hint and error regions.',
      breaks: [
        '`RadioGroup` is `Choice`',
        '`CheckboxGroup` is `Choice multiple`',
        '`SegmentedControl` is `Choice look="segments"`',
        '`ChoiceCards` is `Choice look="cards"`',
        '`ToggleGroup` is `Choice look="pills"`; its pills are checkboxes, not `aria-pressed` buttons',
        '`.mc-radio-group`, `.mc-checkbox-group`, `.mc-segmented`, `.mc-toggles` and `.mc-toggle` are `.mc-choice-group`, `.mc-choice-{look}` and `.mc-pill`',
        'the internal `input/choice` module is `input/ChoiceGroup`',
        '`.mc-choice-cards-body`, `.mc-toggle-row` and `.mc-toggle-check` are gone: a card holds `.mc-choice-card-label` and `.mc-choice-card-description`, a pill `.mc-pill-check`',
      ],
      keep: 'Keep: a builder learns one control and its props, and every pick works without JS. A revert restores the five files, their exports and pages, and the call sites in Compare, DisplayControls, DataTable and the desk.',
      reach: 4,
    },
    {
      id: 'choice-selection',
      title:
        'One selection language: a dot or the thumb for one of, a check for many of, blurring in.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Let a keyboard action land at once.',
        },
      ],
      where: ['/choice/#list-multiple', '/choice/#pills', '/checkbox/'],
      before:
        'A checkbox tick scaled from 0; a pressed pill swapped its check by `visibility`; each carried its own reduced-motion block.',
      after:
        'The check fades in from Swap’s blur and 0.9 scale, a transition on being checked, by `--mc-move` and `--mc-pace`, drawn in CSS so it needs no JS and a box first drawn checked shows plainly. A pressed pill is the purple tint fill with the accent border and the check; a chosen card keeps its full fill and 3px outline.',
      breaks: [],
      keep: 'Keep: chosen reads alike in every look, and a key lands it at once. A revert restores the scale tick and the pill’s visibility check.',
      reach: 4,
    },
    {
      id: 'choice-segments-thumb',
      title:
        'Segments are equal columns under one thumb that slides to the checked one.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-prägnanz',
          says: 'Build each element from the simplest shapes that carry it.',
        },
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Ease in and out for something moving on screen.',
        },
        {
          chapter: 'motion',
          anchor: 'finishing-touches',
          says: 'Animate transform and opacity only.',
        },
      ],
      where: ['/choice/#segments'],
      before:
        'Each segment filled itself when checked, at its own width, and wrapped past five options.',
      after:
        '`grid-auto-columns: 1fr`; one `.mc-segments-thumb`, `calc(100% / n)` wide, moves by `translate` over `--mc-duration-move` on `--mc-ease-in-out`, at once after a key and with no slide under reduced motion; the label over it is in the on-fill ink. For 2 to 4 short options.',
      breaks: [
        'the checked `.mc-segment` draws no fill or border of its own; the thumb does',
      ],
      keep: 'Keep: the choice reads as one bar with one marker. A revert removes the thumb and puts the fill back on `.mc-segment:has(:checked)`.',
      reach: 3,
    },
    {
      id: 'choice-commit',
      title:
        'Every one-of look takes `onCommit`, which fires once a choice settles, never per arrow key.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Move complexity into the system.',
        },
      ],
      where: ['/choice/#committing'],
      before:
        'Only ChoiceCards settled a choice; the others saved on each arrow.',
      after:
        'A click, Space, Enter or focus leaving commits; arrow keys move without committing. `onChange` still reports each move.',
      breaks: [],
      keep: 'Keep: an app saves once per choice in every look. A revert takes `onCommit` back to cards.',
      reach: 2,
    },
    {
      id: 'choice-long-list',
      title:
        'A list past `visible` options shows its first seven and the checked, the rest behind "Show N more".',
      rules: [
        {
          chapter: 'flow',
          anchor: 'progressive-disclosure',
          says: 'Show what is needed now, and the rest on request.',
        },
        {
          chapter: 'screen',
          anchor: 'cognitive-load',
          says: 'Keep only the choices the task needs.',
        },
      ],
      where: ['/choice/#long'],
      before: 'Every option of a long group showed at once.',
      after:
        'Once hydrated, `visible` (7) options, the value and each one checked; the server renders them all. A text Button "Show N more" reveals the rest in place, moves focus to the first revealed and swaps to "Show fewer" by `Swap`.',
      breaks: [
        'a `Choice` list of 8 or more options folds past its first 7 once hydrated',
      ],
      keep: 'Keep: a long list scans. A revert drops `visible` and the button.',
      reach: 2,
    },
    {
      id: 'combobox-multiple',
      title:
        'Combobox `multiple` picks many, as chips in the field, doing what the desk’s invite form did by hand.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Move complexity into the system.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show current values instead of asking for them from memory.',
        },
      ],
      where: ['/combobox/#multiple'],
      before:
        'Many picks were a single Combobox the caller remounted on each pick, with Chips beside it.',
      after:
        '`value` is an array; picks are `.mc-chip` chips before the input that grow in and fade out. A pick clears the text, keeps the list closed and focus in the input; picked items leave the list; Backspace in an empty input removes the last and says "Removed X"; a chip’s remove returns focus to the input.',
      breaks: [],
      keep: 'Keep: a multi-pick needs no code per caller. A revert removes `multiple`.',
      reach: 2,
    },
    {
      id: 'combobox-waiting',
      title:
        'Combobox says "Searching" by a spinner while `loading`, and the failure with a retry on `error`.',
      rules: [
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'Every request has an error state with a retry.',
        },
      ],
      where: ['/combobox/#searching', '/combobox/#failed'],
      before: 'A fetch under way or failed showed "No matches".',
      after:
        '`loading` and `loadingLabel`, by a spinner in place of the empty label; `loadError`, said under the input where the Field’s error goes, with `onRetry` and `retryLabel` beside it, where Tab reaches it.',
      breaks: [],
      keep: 'Keep: a fetched list tells waiting and failure from empty. A revert removes the props.',
      reach: 2,
    },
    {
      id: 'combobox-match',
      title:
        'Each Combobox option sets the run matching the typed text at 600, ignoring case and accents.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show search suggestions instead of asking from memory.',
        },
      ],
      where: ['/combobox/#field'],
      before: 'Options showed their labels plainly.',
      after:
        'The default `renderItem` wraps the first match in `.mc-combobox-match`, weight 600, the same ink.',
      breaks: [],
      keep: 'Keep: the eye finds why an option matched. A revert drops the match span.',
      reach: 2,
    },
    {
      id: 'search-input-glyph',
      title:
        'SearchInput leads with a search glyph that turns to a spinner while `pending`, and its clear button grows in.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'cognitive-load',
          says: 'Follow the conventions people already know.',
        },
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Blur through an icon change.',
        },
      ],
      where: ['/search-input/#labelled', '/search-input/#pending'],
      before: 'A bare input with a clear button that appeared in one frame.',
      after:
        'A private Lucide search glyph at the inline start swaps to `ProgressIcon` by `Swap effect="blur"`; the clear button grows in.',
      breaks: [],
      keep: 'Keep: a search reads as one before it is typed into. A revert removes the glyph, `pending` and the clear button’s entrance.',
      reach: 3,
    },
    {
      id: 'press-kit',
      title:
        'The press scale and every input animation read the motion kit, with no reduced-motion block of their own.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Under reduced motion keep opacity fades and drop movement.',
        },
      ],
      where: ['/button/#variants', '/choice/#pills'],
      before:
        'The press block and the checkbox tick each carried a `:root.still` and a reduced-motion block.',
      after:
        'The press gives to `calc(1 - 0.03 * var(--mc-move))` over `calc(var(--mc-duration-press) * var(--mc-pace))`; the blocks are gone.',
      breaks: [
        'under reduced motion a pressed control’s `scale` computes to `1`, not `none`',
      ],
      keep: 'Keep: motion stops in one place. A revert puts the two blocks back.',
      reach: 4,
    },
  ],
}
