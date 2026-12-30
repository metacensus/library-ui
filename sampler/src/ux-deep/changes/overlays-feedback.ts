import type { Task } from '../changes'

export const task: Task = {
  issue: 787,
  name: 'Overlays and feedback',
  changes: [
    {
      id: 'dialog-regions',
      title:
        'Dialog is a header, a body that scrolls alone, and a footer, closed by an X icon button at the header’s end.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'Controls sharing a bounded region read as one group.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Keep the way out in view.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Make the one action that matters most the one that differs.',
        },
      ],
      where: ['/dialog/#cases', '/dialog/#long'],
      before:
        'One padded box, 960 by 640 at most: the title and a worded `Close` button in a row, the children under them scrolling, on the float shadow.',
      after:
        '`.mc-dialog-header` holds the title, an optional `description` and an IconButton X named `closeLabel` with its tooltip; `.mc-dialog-body` scrolls alone; `footer` sits in `.mc-dialog-footer`, its hairline drawn only while more of the body is below. The panel lifts on `--mc-shadow-modal`. Opening it focuses its heading, else the body’s first control, never the X, whose tooltip would take the first Escape.',
      breaks: [
        '`closeLabel` is a `string` (it names the icon button), no longer a node',
        'the close control is an icon button at the header’s end, no longer a worded Button',
        '`.mc-dialog` carries no padding: its regions do',
        'focus opens on the heading, not the close control',
      ],
      keep: 'Keep: the title and the way out stay put however long the body, and the action row reads as the dialog’s. A revert restores the one box and the text-button close.',
      reach: 4,
    },
    {
      id: 'dialog-size-sheet',
      title:
        'Dialog takes `size` small, medium or large, and below 36rem becomes a sheet at the bottom.',
      rules: [
        {
          chapter: 'element',
          anchor: 'controls',
          says: 'Put a control within a thumb’s reach on a phone.',
        },
        {
          chapter: 'screen',
          anchor: 'cognitive-load',
          says: 'Follow the conventions people already know.',
        },
      ],
      where: ['/dialog/#sizes'],
      before: 'One width, `min(32rem, 100vw - 2rem)`, centred at every size.',
      after:
        '`size` sets 24, 32 (the default) or 48rem. Below 36rem every centred dialog is a full-width sheet resting on the bottom edge, its top corners rounded.',
      breaks: [],
      keep: 'Keep: a phone’s dialog sits under the thumb. A revert removes the prop and the media rule.',
      reach: 3,
    },
    {
      id: 'dialog-motion',
      title:
        'A dialog and its backdrop fade in and out through `@starting-style`, the exit included; a sheet rises.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'About 150–250 ms is a sound default for UI, under about 300 ms for nearly all of it.',
        },
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Enter from where the thing comes from.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Let a keyboard action land at once.',
        },
      ],
      where: ['/dialog/#cases', '/dialog/#sides'],
      before:
        'Focus mode faded in on `mc-focus-in` and left at once; the drawer slid in on `mc-drawer-in`, and faded on `mc-drawer-fade` under a stop.',
      after:
        'Opening and closing transition `opacity`, and below 36rem the sheet’s `translate`, from `@starting-style`, with `overlay` and `display` allow-discrete so the exit plays in the top layer; an edge dialog slides in from its side as it fades, by the kit’s move. Reduced motion leaves the fades; a key lands it at once. Focus mode fades rather than grows, as main settled.',
      breaks: ['the keyframes `mc-focus-in` and `mc-drawer-fade` are gone'],
      keep: 'Keep: the panel arrives from where it rests, on the kit’s tokens. A revert puts the keyframes back.',
      reach: 3,
    },
    {
      id: 'dialog-form',
      title:
        'With `onSubmit`, a dialog is a Form: busy while the submit is pending, done held briefly, then closed.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Move complexity into the system.',
        },
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'Enter in a field submits its form.',
        },
        {
          chapter: 'flow',
          anchor: 'peak-end-rule',
          says: 'End a task on its confirmation.',
        },
      ],
      where: ['/dialog/#form', '/dialog/#side-form'],
      before:
        'A dialog that saved wired its own form, its own `busy`, and its own close once the save resolved.',
      after:
        '`onSubmit` wraps the panel in `Form`: Enter in a field submits, the dialog is busy (Escape, the backdrop and the X held) while it is pending, the SubmitButton shows done for 600ms, then `onClose` runs. A rejection keeps it open, its message above the actions.',
      breaks: [],
      keep: 'Keep: every form dialog submits, waits and ends the same way. A revert removes the prop; a caller wires its own form again.',
      reach: 3,
    },
    {
      id: 'drawer-in-dialog',
      title:
        'Drawer is Dialog with `side="start"` or `side="end"`, still non-modal, keeping the `mc-drawer` class.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look, and things that behave differently another.',
        },
        {
          chapter: 'screen',
          anchor: 'occams-razor',
          says: 'Remove parts until removing another would lose something the person needs.',
        },
      ],
      where: ['/dialog/#sides', '/dialog/#side-form', '/pdf-reader/'],
      before:
        'Drawer was its own non-modal component, rendered into the body, with a worded Close button and its own padding and keyframes.',
      after:
        '`<Dialog side="end">` is a non-modal panel flush to the inline end (start in RTL), full height, rendered into the body and hiding the corner controls it covers, with the header and X, body, footer, `busy` and `onSubmit` every dialog has; it slides in as it fades, and only fades under a stop. Its class list still holds `mc-drawer`. It stays non-modal, as the page beside the paper stays live: the Design’s modal edge would have undone that, so `side` is the nearest fit to folding Drawer in.',
      breaks: [
        '`Drawer` and `DrawerProps` are removed: use `Dialog` with `side`',
        'its close is the header’s X, not a worded Button',
        'the sampler’s `/drawer/` page is `/dialog/#sides`',
        '`.mc-drawer-dialog` and `.mc-drawer-overlay` are gone: the side is `.mc-drawer-start` or `.mc-drawer-end`',
      ],
      keep: 'Keep: one overlay to learn and one to maintain. A revert restores Drawer.tsx and its rules.',
      reach: 3,
    },
    {
      id: 'confirm-dialog-async',
      title:
        'ConfirmDialog is a small Dialog whose confirm may return a promise: pending, done, then closed, or failed with a retry.',
      rules: [
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'Place a destructive action away from the safe one.',
        },
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'Say what failed and offer the way on.',
        },
        {
          chapter: 'flow',
          anchor: 'peak-end-rule',
          says: 'Failure is what the visit is remembered by.',
        },
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Move complexity into the system.',
        },
      ],
      where: ['/confirm-dialog/#async', '/confirm-dialog/#danger'],
      before:
        'Its own modal: Cancel then confirm, `onCancel` for every way out, and a parent closing it as soon as `onConfirm` returned.',
      after:
        'Built on Dialog with `size="small"`, `role="alertdialog"` and `onSubmit`: the confirm (a SubmitButton, `danger` where set) comes first in FormActions, Cancel beside it holds focus on open. A promise from `onConfirm` shows `pendingLabel`, then `doneLabel`, then closes through `onClose`; a rejection says why and reads `retryLabel`.',
      breaks: [
        '`onCancel` is `onClose`',
        'the confirm comes first in the action row, Cancel after it',
        '`.mc-confirm-actions` is gone: the action row is the Dialog’s footer',
      ],
      keep: 'Keep: a step that cannot be undone waits, confirms and fails like every other form. A revert restores the standalone modal.',
      reach: 3,
    },
    {
      id: 'panels-from-trigger',
      title:
        'Menus, popovers, tooltips and the key control grow from their trigger, 6px from it.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Enter from where the thing comes from.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Let a keyboard action land at once.',
        },
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'About 150–250 ms is a sound default for UI, under about 300 ms for nearly all of it.',
        },
      ],
      where: ['/menu/', '/popover/', '/tooltip/', '/key-control/'],
      before:
        'Panels sat React Aria’s default 8px off, and only some carried `.mc-grow`.',
      after:
        '`panel()` sets `offset: 6` and every panel carries `.mc-grow`, its origin at the trigger; a warm tooltip swaps without entering again.',
      breaks: [],
      keep: 'Keep: a panel reads as coming from what opened it. A revert sets the offset back.',
      reach: 4,
    },
    {
      id: 'menu-items',
      title:
        'Menu items are 44px, with an icon, a description and a shortcut; danger items gather last; the trigger draws a chevron.',
      rules: [
        {
          chapter: 'element',
          anchor: 'controls',
          says: 'Make every target at least 44px.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show the shortcut beside the action it runs.',
        },
        {
          chapter: 'region',
          anchor: 'forms',
          says: 'Place a destructive action away from the safe one.',
        },
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Move complexity into the system.',
        },
      ],
      where: ['/menu/'],
      before: 'A label per item, 36px tall; a trigger with no sign it opens.',
      after:
        'An item takes `icon`, `description` (its accessible description), `shortcut` (a `kbd`) and `danger` (Garnet ink). Danger items move to one last section under a hairline, wherever they were listed. A text trigger ends in a chevron that turns while open.',
      breaks: [],
      keep: 'Keep: items are thumb-sized, and a destructive one is never between two safe ones. A revert drops the props and the section.',
      reach: 3,
    },
    {
      id: 'use-panel',
      title:
        'Every panel opened inside a modal Dialog paints above it, a link’s preview among them.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Move complexity into the system.',
        },
      ],
      where: ['/dialog/#cases'],
      before:
        'Only Combobox placed its list in a layer of its own; a menu or tooltip inside a modal dialog rendered under it.',
      after:
        'Menu, Popover, Tooltip, Combobox and ContributorCard portal into a `.mc-layer` popover inside the dialog that holds them, through `useLayer()`; Dialog wraps its panel in React Aria’s portal provider over a layer of its own, so a SourceRef or EntityRef preview, which names no layer, paints there too.',
      breaks: ['`.mc-combobox-layer` is `.mc-layer`'],
      keep: 'Keep: every panel works inside every dialog. A revert puts Combobox’s own layer back and breaks the others inside a dialog.',
      reach: 2,
    },
    {
      id: 'tooltip-shortcut',
      title: 'Tooltip and IconButton take a `shortcut`, shown after the name.',
      rules: [
        {
          chapter: 'journey',
          anchor: 'paradox-of-the-active-user',
          says: 'Help where the question arises.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show the shortcut beside the action it runs.',
        },
      ],
      where: ['/tooltip/#toolbar'],
      before: 'A tooltip said the name alone.',
      after:
        '`shortcut` draws a `kbd` after the name and sets `aria-keyshortcuts` on the trigger.',
      breaks: [],
      keep: 'Keep: the faster way is taught where the slow one is used. A revert removes the prop.',
      reach: 2,
    },
    {
      id: 'float-close-swap',
      title: 'An open Float’s icon swaps to a close mark.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Blur through an icon change.',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Keep the way out in view.',
        },
      ],
      where: ['/key-control/'],
      before: 'The button kept its icon while its panel was open.',
      after: 'Open, the icon blurs through to CloseIcon; closed, back.',
      breaks: [],
      keep: 'Keep: the button says what it does now. A revert keeps the icon.',
      reach: 2,
    },
    {
      id: 'toast-stack',
      title:
        'Toasts stack: older ones just behind the newest, smaller, spread out while the pointer or focus is in the region.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'touch-and-hover',
          says: 'Put the hover on a parent that does not move; scope hover to fine pointers.',
        },
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Stagger what arrives together, and exit faster than you enter.',
        },
        {
          chapter: 'motion',
          anchor: 'finishing-touches',
          says: 'Animate transform and opacity only, on whole pixels.',
        },
      ],
      where: ['/toast-provider/'],
      before:
        'A column of up to three toasts, each its full height, appearing and vanishing at once.',
      after:
        'On a fine pointer each older toast sits 0.5rem behind the one before, 5% smaller, at the newest’s height; hover or focus in the region spreads them. A toast rises in, those shown together a stagger step apart, and fades out before it is removed.',
      breaks: [],
      keep: 'Keep: three toasts take the room of one until asked for. A revert drops the depth rules.',
      reach: 3,
    },
    {
      id: 'toast-tones-promise',
      title:
        'Toast tones are info, busy, positive and problem; an update keeps its toast; `toast.promise` runs busy to its outcome.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Change in place what changes in place.',
        },
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'Say what failed and offer the way on.',
        },
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Move complexity into the system.',
        },
      ],
      where: ['/toast-provider/'],
      before:
        'Tones `info`, `done` and `failed`; a second `show` with an id replaced the toast whole.',
      after:
        'Tones `info`, `busy` (a spinner, no timer), `positive` and `problem`, each with the tone glyph. A show with a live id swaps its glyph and words in place. `toast.promise(p, { busy, done, failed })` shows busy, then positive or problem.',
      breaks: [
        'Toast tone `done` is `positive`',
        'Toast tone `failed` is `problem`',
        '`.mc-toast-done` and `.mc-toast-failed` are `.mc-toast-positive` and `.mc-toast-problem`, and `.mc-toasts-said` is gone',
      ],
      keep: 'Keep: one toast follows one job from start to end, in the tones the rest of the kit uses. A revert renames the tones back and drops `promise`.',
      reach: 4,
    },
    {
      id: 'tone-glyphs',
      title:
        'One tone-glyph map draws every tone’s mark: StatusChip, Notice, Toast and StatusLine.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look, and things that behave differently another.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Carry the difference in shape as well as colour.',
        },
      ],
      where: ['/status-chip/', '/notice/', '/toast-provider/'],
      before:
        'Each component chose its own glyphs; a problem drew a triangle like a caution.',
      after:
        '`status/toneGlyph.tsx` maps positive to a check, progress to a clock, caution to a triangle, problem to an octagon, neutral to a dash and info to an i.',
      breaks: ['StatusChip’s `problem` draws an octagon, not a triangle'],
      keep: 'Keep: a tone reads the same everywhere, by shape as well as hue. A revert restores each component’s own map.',
      reach: 3,
    },
    {
      id: 'notice-recomposed',
      title:
        'Notice is a glyph, a title, a body and actions, in tones info, positive, caution and problem, dismissible.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'Controls sharing a bounded region read as one group.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Carry the difference in shape as well as colour.',
        },
        {
          chapter: 'element',
          anchor: 'color',
          says: 'Keep one hue across every shade of a color.',
        },
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'Name the way on in the message that needs it.',
        },
      ],
      where: ['/notice/'],
      before:
        'Tones `neutral`, `success`, `alert`; words alone, any action placed by the caller.',
      after:
        'Tones `info` (the default), `positive`, `caution` and `problem`, each on its tint with its glyph. `title`, `action` and `secondaryActions` take their slots; `onDismiss` adds a close button and fades the notice out before calling it.',
      breaks: [
        'Notice tone `alert` is `problem`, `success` is `positive`',
        'Notice’s default tone is `info`',
        '`.mc-notice-success` is `.mc-notice-positive`',
      ],
      keep: 'Keep: a notice says how serious, what, and what to do, the same way every time. A revert restores the old tones.',
      reach: 4,
    },
    {
      id: 'status-line-swap',
      title:
        'StatusLine swaps its glyph and words in place as its state moves.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Blur through an icon change.',
        },
      ],
      where: ['/status-line/#changing'],
      before: 'Its words and glyph changed at once.',
      after:
        'The glyph (a spinner, a check, an octagon) and the words each blur through a Swap; the live regions are spans inside the line.',
      breaks: ['its `role="status"` and `role="alert"` regions are spans'],
      keep: 'Keep: the change is seen where it happens. A revert drops the Swaps.',
      reach: 2,
    },
    {
      id: 'view-states-one-box',
      title:
        'Loading, empty, error and not-found are one box, each able to `reserve` the height of what it stands in for.',
      rules: [
        {
          chapter: 'region',
          anchor: 'states',
          says: 'Hold the space of what is coming.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look, and things that behave differently another.',
        },
      ],
      where: ['/loading-state/#reserved', '/empty-state/', '/error-state/'],
      before:
        'Each state had its own spacing and alignment, and the page jumped as one replaced another.',
      after:
        '`.mc-view-state` sets one grid, gap and start alignment; `reserve` holds a block size across the swap.',
      breaks: [
        '`.mc-empty-title` and `.mc-not-found-title` are `.mc-view-state-title`; `.mc-empty-action` and `.mc-not-found-actions` are `.mc-view-state-actions`',
        '`.mc-loading-label`, `.mc-loading-status` and `.mc-error-retry` are gone',
      ],
      keep: 'Keep: the page keeps its shape while it loads, empties or fails. A revert restores the separate rules.',
      reach: 4,
    },
    {
      id: 'skeleton',
      title:
        '`Skeleton` draws a line, block or circle placeholder, pulsing until reduced motion stills it.',
      rules: [
        {
          chapter: 'region',
          anchor: 'states',
          says: 'Show the shape of what is coming.',
        },
      ],
      where: ['/skeleton/'],
      before: 'No placeholder primitive; LoadingState drew bars of its own.',
      after:
        '`<Skeleton shape="line" | "block" | "circle" width height />`, aria-hidden.',
      breaks: [],
      keep: 'Keep: a page builds a placeholder in the shape of its own content. A revert removes the export.',
      reach: 3,
    },
    {
      id: 'loading-state-shapes',
      title:
        'LoadingState draws Skeleton lines, rows or cards after 200ms, and says when the wait is long.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'doherty-threshold',
          says: 'Show nothing for a wait under about 200ms.',
        },
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'Say when a wait runs long, and offer the way on.',
        },
        {
          chapter: 'journey',
          anchor: 'zeigarnik-effect',
          says: 'Open tasks pull attention; show what remains.',
        },
      ],
      where: ['/loading-state/', '/data-table/'],
      before: '`lines` bars, shown at once, saying the label forever.',
      after:
        '`shape` (`lines`, `rows`, `cards`) and `count` choose the Skeletons, shown after 200ms, their pulse a wave of `--mc-stagger-step` delays rather than `Stagger`, a one-shot rise capped at the fourth item, which fits no looping pulse. Past `slowAfter` (8s) the label reads `slowLabel`, with a retry where `onRetry` is given.',
      breaks: [
        'LoadingState `lines` is `shape="lines"` with `count`',
        '`.mc-loading-bar` is `.mc-skeleton`',
      ],
      keep: 'Keep: a fast load flashes nothing, and a slow one is said. A revert restores the bars.',
      reach: 4,
    },
    {
      id: 'empty-state',
      title:
        'EmptyState requires a title, and takes a glyph, an action and a secondary action.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'Give every empty state a call to action.',
        },
        {
          chapter: 'journey',
          anchor: 'paradox-of-the-active-user',
          says: 'Help where the question arises.',
        },
      ],
      where: ['/empty-state/'],
      before: 'An optional title over the words and one action.',
      after:
        '`title` is required; `glyph`, `action` and `secondaryAction` take their slots.',
      breaks: ['EmptyState `title` is required'],
      keep: 'Keep: every empty view says what is missing and how to fill it. A revert makes the title optional again.',
      reach: 3,
    },
    {
      id: 'error-state',
      title:
        'ErrorState is a problem Notice with an alert role, a retry that may wait, and details behind a disclosure.',
      rules: [
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'Say what failed and offer the way on.',
        },
        {
          chapter: 'flow',
          anchor: 'progressive-disclosure',
          says: 'Put advanced options one labelled step behind the common path.',
        },
        {
          chapter: 'flow',
          anchor: 'peak-end-rule',
          says: 'Failure is what the visit is remembered by.',
        },
      ],
      where: ['/error-state/'],
      before: 'Words and a retry button, its pending state the caller’s.',
      after:
        'A Notice `problem` titled “This didn’t load” by default; `onRetry` may return a promise, the button pending until it settles; `details` sit in a Disclosure; a `secondaryAction` beside the retry.',
      breaks: [],
      keep: 'Keep: a failure reads the same everywhere, with its cause one step away. A revert restores the plain box.',
      reach: 3,
    },
    {
      id: 'not-found',
      title: 'NotFound is the same view-state box, with a glyph slot.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look, and things that behave differently another.',
        },
      ],
      where: ['/not-found/'],
      before: 'Its own heading, words and link layout.',
      after:
        '`.mc-view-state.mc-not-found`: a `glyph`, a display title, the body and actions.',
      breaks: [],
      keep: 'Keep: a missing page reads like an empty one. A revert restores its own rules.',
      reach: 2,
    },
    {
      id: 'stepper',
      title:
        'Stepper says “step n of count” under the bar, ticks each step done, and ends on “All steps done”.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'goal-gradient-effect',
          says: 'Progress shown speeds completion.',
        },
        {
          chapter: 'flow',
          anchor: 'peak-end-rule',
          says: 'End a task on its confirmation.',
        },
        {
          chapter: 'persuasion',
          anchor: 'the-test',
          says: 'No lever moves a person against their interest or past what is true.',
        },
        {
          chapter: 'motion',
          anchor: 'finishing-touches',
          says: 'Animate transform and opacity only, on whole pixels.',
        },
      ],
      where: ['/stepper/#advancing'],
      before: 'An `ol` of numbered steps; the done marks changed at once.',
      after:
        'A `div.mc-stepper` holds the bar and a caption whose numbers roll on an Odometer; a done step’s number blurs to a check, and once every step is done the fills turn positive `--mc-stagger-step` apart, by transition delays rather than `Stagger`, a one-shot rise capped at the fourth item, which fits no colour change.',
      breaks: [
        'Stepper’s root is a `div` holding the `ol`; `className` lands on the div',
      ],
      keep: 'Keep: the person sees how far and how much is left, and the end is marked. A revert drops the caption and the Swap.',
      reach: 2,
    },
    {
      id: 'meter-goal',
      title: 'Meter rolls its value, and takes a `goal` marked on the track.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'goal-gradient-effect',
          says: 'Progress shown speeds completion.',
        },
        {
          chapter: 'persuasion',
          anchor: 'the-test',
          says: 'No lever moves a person against their interest or past what is true.',
        },
        {
          chapter: 'motion',
          anchor: 'finishing-touches',
          says: 'Animate transform and opacity only, on whole pixels.',
        },
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'About 150–250 ms is a sound default for UI, under about 300 ms for nearly all of it.',
        },
      ],
      where: ['/meter/#goal', '/meter/#moving'],
      before: 'A fill set by width, its value text changing at once.',
      after:
        'The value rolls on an Odometer; `goal` draws a tick on the track, a second `<progress>` whose clear bar ends in it, and a check follows the value once reached, which reads “n of goal needed”. The fill stays a `<progress>`, which a strict CSP lets draw its width; a scaled fill would need the inline style it refuses, so the fill lands at once.',
      breaks: [],
      keep: 'Keep: a quorum shows how far off it is. A revert drops `goal` and the Odometer.',
      reach: 2,
    },
  ],
}
