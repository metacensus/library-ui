import type { Task } from '../changes'

export const task: Task = {
  issue: 793,
  name: 'Review desk: shell, states, Your work, Topics and Settings',
  changes: [
    {
      id: 'desk-your-work',
      title:
        'The desk opens on Your work: every step waiting on the person signed in, those that hold others first, each a card with one button named by its verb.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'The system works out what needs the person, not the person.',
        },
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'What holds others most comes first.',
        },
        {
          chapter: 'persuasion',
          anchor: 'the-levers',
          says: 'No streak, nothing that decays: a step is there while it is true.',
        },
      ],
      where: ['/app/#/work'],
      before:
        '`/app/` opened on Topics, a list of every topic; what waited on the person was found by opening each one.',
      after:
        '`#/` sends to `#/work`. `nextSteps(db, me)` in `server/rules.ts` lists, in order, the disagreements to settle on topics they lead, the open threads they lead or wrote in, the votes they have not cast, the papers missing a read of theirs where they extract, and the go-aheads they owe as lead. Each is a level-2 Card: the topic, its stage chip, "Held by…", and one Button, the first primary and the rest secondary. A line counts the steps, and a strip counts the topics at each stage, linking to them. With none: "Nothing needs you right now", and Browse topics.',
      breaks: [],
      keep: 'Keep: a returning reviewer lands on what waits for them. A revert points `#/` back at `#/topics` and removes `features/work/`.',
      reach: 1,
    },
    {
      id: 'desk-shell-header',
      title:
        'The header names who the desk acts as and links back to the sampler; the rail counts the next steps, Settings at its end.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'Show who signs each action, not leave it to memory.',
        },
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'The most used first, Settings last.',
        },
        {
          chapter: 'journey',
          anchor: 'zeigarnik-effect',
          says: 'Show what remains where the person lands.',
        },
        {
          chapter: 'persuasion',
          anchor: 'the-test',
          says: 'A count shown is real and current.',
        },
      ],
      where: ['/app/#/work', '/app/#/topics'],
      before:
        'The header held "Review desk" alone, with no way back to the sampler; the rail ran Topics, People, Settings, with no count.',
      after:
        'The header’s actions hold a PersonMark and "You are Ada Example" (the words visually hidden under 48rem) and a text Button, "Back to the Sampler". The rail runs Your work, Topics, People, with Settings in `footerSections`; Your work carries `count`, the steps, and `countLabel` "17 next steps", neutral and refreshed by every write. No section has an icon: the library has none for these.',
      breaks: [],
      keep: 'Keep: the desk says whose hand each action is, and what waits. A revert removes the header actions and the count.',
      reach: 1,
    },
    {
      id: 'desk-skeletons',
      title:
        'Your work and Settings load into a skeleton of their own screen, its title bar on the heading’s line, and the page loads into a skeleton of the shell.',
      rules: [
        {
          chapter: 'region',
          anchor: 'states',
          says: 'A region holds its size while it loads.',
        },
      ],
      where: ['/app/#/settings', '/app/#/work'],
      before:
        'A slow route showed `LoadingState`’s three lines under the shell, and the page before the app ran showed one LoadingState on a bare page.',
      after:
        '`skeletons/` holds `HeaderSkeleton`, the PageHeader’s title on the display line and its description’s line; with LoadingState’s `rows` and `cards` shapes it builds `WorkPending` and `SettingsPending`, each its route’s `pendingComponent`. The title bar sits within 4px of the loaded `h1`. `pages/app/index.astro`’s fallback is the Header, a 15rem rail column from 48rem, and the screen’s first bars.',
      breaks: [],
      keep: 'Keep: nothing jumps as a screen lands. A revert drops the pending components and the fallback’s markup.',
      reach: 1,
    },
    {
      id: 'desk-failed',
      title:
        'A screen that fails keeps the shell and says why, its retry pending while it runs, and Go to your work as the way on; a missing screen leads there too.',
      rules: [
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'Every request has an error state with a retry.',
        },
        {
          chapter: 'flow',
          anchor: 'peak-end-rule',
          says: 'Give failures the most care.',
        },
      ],
      where: ['/app/#/settings', '/app/#/nowhere'],
      before:
        '`ErrorState` "This screen did not load." with a retry whose press showed nothing; NotFound linked "Go to Topics".',
      after:
        '`ErrorState title="This screen did not load"`, its body the server’s message, `onRetry` returning `router.invalidate()` so the button shows pending, and `secondaryAction` "Go to your work". NotFound links "Go to your work".',
      breaks: [],
      keep: 'Keep: a failure says what happened and where to go. A revert restores the one-line ErrorState.',
      reach: 1,
    },
    {
      id: 'desk-focus',
      title:
        'A screen reached inside the app takes focus to its heading; the first screen and a topic’s tabs move none.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'cognitive-load',
          says: 'Follow the conventions people already know: a new page starts at its top.',
        },
      ],
      where: ['/app/#/topics'],
      before:
        'Focus stayed on the rail link pressed, so a screen reader stayed in the rail after the screen changed.',
      after:
        '`Screen` focuses its own `h1`, at `tabIndex={-1}`, once the router has navigated from the address the app opened on. A screen nested in another holds no `h1` of its own, so a tab change moves nothing.',
      breaks: [],
      keep: 'Keep: a screen reader starts on the new screen. A revert removes the effect in `Screen`.',
      reach: 1,
    },
    {
      id: 'desk-topics-table',
      title:
        'Topics filters by stage in the table’s toolbar, counts each stage, and shows each topic’s next step and the values read; a row opens its topic.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Work out the next step and the progress for the reader.',
        },
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'A failed refresh keeps the rows.',
        },
        {
          chapter: 'journey',
          anchor: 'pareto-principle',
          says: 'A filter on the common path sits with the search.',
        },
      ],
      where: ['/app/#/topics'],
      before:
        'A six-option radio list, All then each stage, sat above the table; columns Topic, Stage, Lead, Papers, Updated; only the title opened a topic; a failure was an ErrorState outside the table.',
      after:
        'DataTable’s `filters` holds `Choice look="pills"` "Stage", any number on and none meaning every stage, each with its count ("Voting 4"); `countLabel` says "4 of 14 topics". Columns: Topic, Stage, Next step (`nextStep`), Progress (a Meter, "19 of 20 values read"), Lead, Papers, Updated, the later ones folding away on a narrow table. `onOpen` opens the topic from the row. DataTable’s own `error`, `onRetry` and `empty` hold the states.',
      breaks: [],
      keep: 'Keep: the list answers what each topic waits on. A revert restores the radio list and the five columns.',
      reach: 1,
    },
    {
      id: 'desk-settings',
      title:
        'Notifications save as they are chosen, and a Pretend server card sets how the fake server answers.',
      rules: [
        {
          chapter: 'flow',
          anchor: 'teslers-law',
          says: 'Save the choice; do not ask for a second press.',
        },
        {
          chapter: 'region',
          anchor: 'waiting-and-failing',
          says: 'An error that needs action stays in place with a retry.',
        },
      ],
      where: ['/app/#/settings'],
      before:
        'Notifications held their choice until "Save notifications" was pressed; the server’s latency and failures were set only through sessionStorage.',
      after:
        'The pills save on each change, the status beside them reading Saving then Saved through StatusLine’s Swap; a failure puts the choice back and shows a problem Notice with Try again. "Pretend server", labelled as demo controls, sets "Answer after" (0, 300ms, 2s, 10s) as segments and "Fail the next request", whose count follows the server as it counts down. The cards sit in a grid.',
      breaks: [],
      keep: 'Keep: a choice is saved once made, and a reviewer can show every state on purpose. A revert restores the Save button and drops the card.',
      reach: 1,
    },
    {
      id: 'desk-motion',
      title:
        'Your work’s cards arrive in turn on first load and stage counts roll; nothing moves on a route, rail, tab or filter change.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'What is used many times a day shows instantly.',
        },
        {
          chapter: 'motion',
          anchor: 'timing-and-easing',
          says: 'Stagger a group’s entrance.',
        },
      ],
      where: ['/app/#/work'],
      before: 'The desk’s screens arrived whole, with no motion of their own.',
      after:
        '`Stagger on="mount"` brings the step cards in once, refetches landing in place; `Odometer` rolls the stage counts; Topics keeps DataTable’s own first-load stagger. Under reduced motion each is a fade, from the kit’s `--mc-move` and `--mc-pace`.',
      breaks: [],
      keep: 'Keep: the first arrival reads as one group. A revert drops the Stagger and Odometer.',
      reach: 1,
    },
  ],
}
