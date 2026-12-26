import type { Task } from '../changes'

export const task: Task = {
  issue: 784,
  name: 'The motion kit',
  changes: [
    {
      id: 'motion-switches',
      title:
        'Two switches stop every kit animation: reduced motion leaves only fades, and a key press lands everything at once.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Under reduced motion keep opacity fades and drop movement; let a keyboard action land at once.',
        },
      ],
      where: [
        '/tokens-css/#motion',
        '/swap/#keyboard',
        '/stagger/#reduced-motion',
      ],
      before:
        'Each animated element carried its own pair of blocks, one under `:root.still` and one under `@media (prefers-reduced-motion: reduce)`, choosing per element what to drop; a keyboard user waited through every animation. `displayScript` set `.mc-pointer` on a press.',
      after:
        "`--mc-move: 1` multiplies every kit distance, scale offset and blur, and `--mc-pace: 1` every kit duration, both set on `:root` alone. `:root.still` and the OS’s reduced motion (`:root:not(.full)`) set move to 0; `:root[data-mc-input='key']` sets pace to 0, so the next animation runs in 0ms and still fires `animationend`. `displayScript` sets `data-mc-input` to `pointer` on a press and `key` on any key but a modifier alone.",
      breaks: ["`.mc-pointer` on `<html>` is `[data-mc-input='pointer']`"],
      keep: 'Keep: one place stops motion for every element that reads the kit, and keyboard use stops paying for animation. A revert takes the switches out of tokens.css, the `data-mc-input` listeners out of `displayScript`, and the per-element still blocks back.',
      reach: 5,
      shots: {
        before: 'motion-switches-before.webp',
        after: 'motion-switches-after.webp',
      },
    },
    {
      id: 'grow-from-trigger',
      title:
        'Popover, Menu, Combobox, the previews and Tooltip grow from the point on their trigger they are anchored to.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Grow a popover from the button that opened it, starting from 0.9–0.95 with opacity from 0.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Swap tooltips instantly while one is open.',
        },
      ],
      where: [
        '/popover/#about',
        '/menu/',
        '/combobox/',
        '/tooltip/',
        '/styles-css/#motion',
      ],
      before: 'Every floating panel appeared and vanished in one frame.',
      after:
        '`.mc-grow`, which `panel()` and Tooltip add, grows a panel from `--trigger-anchor-point` (React Aria’s) at scale 0.95 and opacity 0 over `--mc-duration-enter`, 200ms, on `--mc-ease-out`, and shrinks it out over `--mc-duration-exit`, 150ms. A tooltip shown while another is open swaps in with no animation. Opened by a key, a Menu lands at once.',
      breaks: [],
      keep: 'Keep: each panel now visibly comes from what opened it. A revert takes `mc-grow` out of `panel.ts` and `Tooltip.tsx`.',
      reach: 4,
      shots: {
        before: 'grow-from-trigger-before.webp',
        after: 'grow-from-trigger-after.webp',
      },
    },
    {
      id: 'motion-tokens',
      title:
        'The Motion tokens name a duration for each kind of change, and the distances, scales and blur the kit moves by.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Keep a transition short, an exit a little faster than its enter; tune custom curves and keep them as tokens.',
        },
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Start a scale-in from 0.9–0.95; lift what is in the air by about 1.02–1.05.',
        },
      ],
      where: ['/tokens-css/#motion'],
      before:
        'Two curves and three durations: `--mc-duration-press` 120ms, `--mc-duration` 200ms, `--mc-duration-exit` 150ms.',
      after:
        '`--mc-duration` is `--mc-duration-enter` (200ms), beside `--mc-duration-move` 250ms for something already on screen moving, `--mc-stagger-step` 30ms, `--mc-grow-from` 0.95, `--mc-rise` 0.5rem, `--mc-lift-scale` 1.03 and `--mc-swap-blur` 3px.',
      breaks: ['`--mc-duration` is renamed `--mc-duration-enter`'],
      keep: 'Keep: every kit value is a token. A revert renames `--mc-duration-enter` back across styles.css, the README and the sampler, and drops the six new tokens with the kit.',
      reach: 3,
    },
    {
      id: 'float-fade-only',
      title:
        'The corner floats grow from `--mc-origin`, and under reduced motion their clip is already open, so only the fade plays.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Under reduced motion keep opacity fades and drop movement.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look.',
        },
      ],
      where: ['/display-controls/', '/cite-this-page/'],
      before:
        'The panel’s clip grew from `var(--mc-float-x) calc(100% + 1.375rem)`, and four blocks under `.still` and the media query switched the clip’s transition to 0s.',
      after:
        '`.mc-float-panel` sets `--mc-origin` to that point and its clip grows `at var(--mc-origin)`. The closed radius is `1.375rem + (1 − move) × (141.5% + 1.625rem)`, the open one at move 0, so stopped motion leaves the fade alone; the four blocks are gone, and the durations read pace.',
      breaks: [
        '`.mc-float-panel` and its `--mc-float-x` are gone: a Float’s panel grows from `--mc-origin`',
      ],
      keep: 'Keep: the floats stop by the same switch as every other element. A revert takes the clip radius and the four still blocks back.',
      reach: 3,
    },
    {
      id: 'motion-family',
      title:
        'Motion is a family of its own, second after Ground, holding Reveal and the new primitives.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look.',
        },
      ],
      where: ['/', '/reveal/'],
      before:
        'Reveal sat in Ground, at `ground/Reveal.tsx`, the only element that moved on its own.',
      after:
        'The `motion` family, second in `FAMILIES`, holds Reveal, Stagger, Swap, Odometer and `fly`, in `src/motion/`, every module static.',
      breaks: [
        'A deep import of `ground/Reveal` is `motion/Reveal`',
        '`FAMILY_OF.Reveal` is `motion`, not `ground`',
      ],
      keep: 'Keep: the motion primitives are filed together. A revert moves `motion/Reveal.tsx` back to `ground/` with its family line.',
      reach: 2,
    },
    {
      id: 'reveal-on-the-kit',
      title: 'Reveal reads the switches, and a staggered row is Stagger’s.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'occams-razor',
          says: 'Remove what does not earn its place.',
        },
      ],
      where: ['/reveal/#scrolled', '/reveal/#staggered'],
      before:
        'Reveal took `delay` in ms, written to `--mc-reveal-delay`, so a row was staggered by hand, 0, 40 and 80ms; it lifted by `transform: translateY(1rem)` and kept four still blocks of its own.',
      after:
        'Armed, it sits at `opacity: 0; translate: 0 calc(1rem × move)`, and arrives over enter × pace. Its arming is `useArrival`, which Stagger shares; its still blocks are gone, and print and focus still show it at once.',
      breaks: [
        'Reveal’s `delay` prop and `--mc-reveal-delay` are removed: use Stagger',
      ],
      keep: 'Keep: one way to stagger. A revert takes `delay` back into Reveal and its transition delay into styles.css.',
      reach: 2,
    },
    {
      id: 'stagger',
      title:
        'Stagger brings a list’s items in one after another, the first time it mounts or scrolls into view.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Stagger a group’s entrance by about 30–50 ms per item, the whole group inside the duration budget.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Show what is used many times a day instantly.',
        },
      ],
      where: ['/stagger/'],
      before:
        'No element staggered a group; a page did it with Reveal’s `delay`.',
      after:
        'Each child rises in `--mc-stagger-step` (30ms) × its place after the first, the fourth onward with the fourth, so a group lands within 290ms; once every child has landed it sets `data-settled`, and an item added after lands at once. `on="view"` arms as Reveal does.',
      breaks: [],
      keep: 'Keep: a list that arrives reads as one group. A revert deletes `motion/Stagger.tsx`, its CSS and its page.',
      reach: 1,
    },
    {
      id: 'swap',
      title:
        'Swap changes a label, an icon or a value in place: the old copy leaves as the new one enters, in one box.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Swap elements in place; blur through an icon change.',
        },
        {
          chapter: 'element',
          anchor: 'law-of-prägnanz',
          says: 'Show the simplest form that carries the meaning.',
        },
      ],
      where: ['/swap/'],
      before:
        'A label or icon that changed replaced itself in one frame, and its box could jump in width.',
      after:
        '`effect` is `fade`, `blur` (3px and 0.9 through the change), `up` or `down` (rolling by its own height in a clipped box). The leaving copy is `aria-hidden` and `inert`, and goes on `animationend`; `reserve` holds the widest state’s width.',
      breaks: [],
      keep: 'Keep: a change reads as one thing becoming another. A revert deletes `motion/Swap.tsx`, its CSS and its page, and Odometer with it.',
      reach: 1,
    },
    {
      id: 'odometer',
      title:
        'Odometer rolls each changed digit of a number: up as it rises, down as it falls.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'finishing-touches',
          says: 'Roll a changing number like an odometer, set in tabular figures so the width holds.',
        },
      ],
      where: ['/odometer/'],
      before: 'No element rolled a number.',
      after:
        'Each place is a Swap keyed from the right, so it keeps its cell; a separator and a new leading place fade. A visually hidden copy reads the formatted number once, in `.mc-numeric`’s tabular figures.',
      breaks: [],
      keep: 'Keep: a changing count says which way it moved. A revert deletes `motion/Odometer.tsx` and its page.',
      reach: 1,
    },
    {
      id: 'fly-and-lift',
      title:
        'fly carries a moved element to its new place on an arc, lifted; `.mc-lift` and `.mc-rise` mark what is in the air and what comes up into place.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Move along an arc; lift what is in the air, settling back on landing.',
        },
        {
          chapter: 'motion',
          anchor: 'finishing-touches',
          says: 'Animate transform and opacity only, on whole pixels.',
        },
      ],
      where: ['/fly/', '/styles-css/#motion'],
      before: 'Nothing moved an element across the page, and nothing lifted.',
      after:
        '`fly(element, from, { lift })` runs x on `translate` with `--mc-ease-in-out` and y on `transform` with `--mc-ease-out`, composited, over `--mc-duration-move`, in whole pixels; under reduced motion it fades in where it lands, and after a key it resolves at once. `.mc-lift[data-lifted]` scales by `--mc-lift-scale` and casts `--mc-shadow-lift`.',
      breaks: [],
      keep: 'Keep: a moved thing is seen travelling. A revert deletes `motion/fly.ts`, the lift and rise classes and the page.',
      reach: 1,
    },
    {
      id: 'motion-contract',
      title:
        'An element that animates reads the kit, and its spec checks both stops and key input.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Under reduced motion keep fades; let a keyboard action land at once; show what is used many times a day instantly.',
        },
      ],
      where: ['/stagger/', '/swap/', '/odometer/', '/fly/'],
      before:
        'CONTRIBUTING said nothing of motion, and each spec checked its own reduced-motion block.',
      after:
        'CONTRIBUTING § Motion holds the contract, and `browser/rules/motion.ts` its checks: `stops`, `expectFadeOnly`, `expectInstant`, `expectWithin` and `expectOrigin`. A test holds the Motion and Float sections of styles.css free of reduced-motion blocks.',
      breaks: [],
      keep: 'Keep: the next element to animate starts from the kit. A revert deletes the section and the rules file.',
      reach: 1,
    },
  ],
}
