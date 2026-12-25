import type { Task } from '../changes'

export const task: Task = {
  issue: 794,
  name: 'Review desk: a topic’s tabs and the paper screen',
  changes: [
    {
      id: 'desk-topic-tabs',
      title:
        'A topic’s tabs run in the order its work does, Overview to Discussion, each counting what waits behind it.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'serial-position-effect',
          says: 'The order of the tabs is the order of the work.',
        },
        {
          chapter: 'laws',
          anchor: 'goal-gradient-effect',
          says: 'A count shows what is left behind each tab.',
        },
        {
          chapter: 'laws',
          anchor: 'occams-razor',
          says: 'One secondary action in the header.',
        },
      ],
      where: ['/app/#/topics/t-1', '/app/#/topics/t-1/papers'],
      before:
        'Tabs ran Summary, Evidence, Votes, Protocol, History, with no counts; the header held "Read the report" and "Audit the claims".',
      after:
        'Tabs run Overview, Protocol, Papers, Evidence, Votes, Discussion. Papers counts the open disagreements, Votes 1 while the person has a vote to cast, Discussion the open threads, each with a `countLabel` ("1 open thread") and none at 0; every write refreshes them. `/discussion` replaces `/history`, which sends there with its `?thread=`. The header’s one secondary action is "Read the report"; "Audit the claims" is the report’s.',
      breaks: [],
      keep: 'Keep: the tabs say where the work stands before one is opened. A revert restores the old order and labels, drops the counts and Papers, and puts Audit back in the header.',
      reach: 2,
    },
    {
      id: 'desk-topic-overview',
      title:
        'Overview leads with the one next step: what it waits on, each linked to its fix, and the one button that takes it.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'law-of-common-region',
          says: 'The step, what holds it and its button share one box.',
        },
        {
          chapter: 'laws',
          anchor: 'goal-gradient-effect',
          says: 'The Stepper counts the steps done, nothing pre-filled.',
        },
        {
          chapter: 'persuasion',
          anchor: 'the-levers',
          says: 'Progress shown is only progress made.',
        },
        {
          chapter: 'laws',
          anchor: 'law-of-similarity',
          says: 'Values read alike sit in one table, a column a field.',
        },
      ],
      where: [
        '/app/#/topics/t-1',
        '/app/#/topics/t-2',
        '/app/#/topics/t-6',
        '/app/#/topics/t-3',
      ],
      before:
        'Summary stacked a Stepper, a caution Notice of holds, a "Next step" heading over a full-width button, a State list whose values nested lists per field, and a "To sign off" Checklist with a box always unchecked.',
      after:
        'A Stepper captioned "Step 3 of 5 · Voting". Then `section.overview-next`: "Next step", a sentence, and a Checklist of what the move waits on, each undone item linking to its thread or paper with a detail line. The lead’s button is the move ("Sign off"), `softDisabled` and described by the checklist while anything holds it, a press then focusing the first hold; otherwise a ConfirmDialog whose async `onConfirm` is the write, after which the label swaps, the Stepper’s mark swaps, a positive toast says so and focus goes to the heading. A Held refusal shows in place with links. Signed off, the step is "Review and publish the report", a link. Someone else with a step of their own on the topic gets it as the button ("Vote on the motion"); with none, the region says who acts: "Farid Example signs off once the thread is resolved." Then "Where it stands": the DescriptionList and a compact DataTable, papers by the current protocol’s fields, each cell a SourceRef, an "In dispute" Chip or "—", numeric columns end-aligned. Then "Recent activity", a Timeline of the last 5 and "See the whole discussion".',
      breaks: [],
      keep: 'Keep: the topic opens on what to do and what stops it. A revert restores Summary.',
      reach: 2,
    },
    {
      id: 'desk-topic-papers',
      title:
        'A Papers tab lists each paper with how far it is read, by anyone and by the person, and its open disagreements.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'recognition-over-recall',
          says: 'What is left on each paper is shown, not remembered.',
        },
        {
          chapter: 'laws',
          anchor: 'occams-razor',
          says: 'One table replaces a tree three levels deep.',
        },
      ],
      where: ['/app/#/topics/t-1/papers', '/app/#/topics/t-2/papers'],
      before:
        'Evidence ended in a Tree, "What each paper has read", paper by field by reader, the unread fields said in words.',
      after:
        '`papersQuery` lists each paper: Paper (a link, its title on hover), Year, Read (a Meter, "4 of 5 fields"), Yours ("0 of 5 fields"), Disagreements (end-aligned, a caution StatusChip "1 open" above 0) and a secondary Button, "Extract" while extracting, else "Open", or "No PDF". A row opens its paper. Tree joins `catalog-only.json`.',
      breaks: [],
      keep: 'Keep: a reviewer picks the next paper from one table. A revert removes the tab and puts the Tree back on Evidence.',
      reach: 2,
    },
    {
      id: 'desk-topic-evidence',
      title:
        'Evidence leads with the forest plot; each paper left off it links to the step that puts it on.',
      rules: [
        {
          chapter: 'visual',
          anchor: 'controls-and-copy',
          says: 'A link says what it does.',
        },
      ],
      where: ['/app/#/topics/t-1/evidence', '/app/#/topics/t-2/evidence'],
      before: '"Not plotted" listed "2026 Example: in dispute", unlinked.',
      after:
        '"Not plotted" lists each paper with a link to its screen named by its step: "Settle the odds ratio", "Extract the interval", "Check the odds ratio and interval". The empty state keeps "Open {cite}".',
      breaks: [],
      keep: 'Keep: the reason is the way to fix it. A revert restores the plain reasons.',
      reach: 2,
    },
    {
      id: 'desk-topic-votes',
      title:
        'Votes heads with the motion, swaps its status in place, and says how many of those who may vote have.',
      rules: [
        {
          chapter: 'persuasion',
          anchor: 'the-levers',
          says: 'A goal shown is a true count of a true set.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'A keyboard choice lands at once.',
        },
        {
          chapter: 'motion',
          anchor: 'finishing-touches',
          says: 'A changing number rolls.',
        },
      ],
      where: ['/app/#/topics/t-1/votes', '/app/#/topics/t-4/votes'],
      before:
        'A "Your vote" heading, the motion as the Choice’s label, a vote list ordered by when each was cast, and a closed Notice naming only the stage.',
      after:
        'The motion is the `h2`; the Choice is "Your vote", committing at once. The StatusLine swaps "Recording your vote…" to "You voted for." A goal line, "5 of 5 on this topic have voted", rolls both numbers. `eligibleVoters(db, topic)` is the lead, the papers’ extractors, anyone whose `topics` names it, and anyone who has voted on it. Voters keep the people’s order, so a changed vote crossfades its chip in place. Closed, the Notice says voting opens once the papers are read, or how the vote ended.',
      breaks: [],
      keep: 'Keep: the person sees how close the vote is to whole. A revert restores the old headings, order and Notice.',
      reach: 2,
    },
    {
      id: 'desk-topic-discussion',
      title:
        'History is Discussion: open a thread at its head, the open threads first, the resolved folded, then what happened.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'progressive-disclosure',
          says: 'The composer and the resolved threads open on request.',
        },
        {
          chapter: 'visual',
          anchor: 'controls-and-copy',
          says: 'An empty view names the step that fills it.',
        },
      ],
      where: ['/app/#/topics/t-1/discussion', '/app/#/topics/t-6/discussion'],
      before:
        'History opened on the Timeline, then every thread oldest first, then an always-open form to open a thread at the foot.',
      after:
        'A Disclosure, "Open a thread", heads the tab, holding a `Form`: About, On (optional: a paper or the current protocol version, the thread’s `subject`) and First comment, its SubmitButton "Open the thread". A thread opened grows in at the top through `.mc-grow` and takes focus. The open threads come newest first, the resolved fold under "1 resolved thread", then "What happened". With no thread, an EmptyState, "No one has opened a thread", whose action opens the composer.',
      breaks: [],
      keep: 'Keep: what needs an answer comes first. A revert renames the tab back and restores the order.',
      reach: 2,
    },
    {
      id: 'desk-topic-protocol',
      title:
        'Protocol shows the current version first; revising swaps it in place for the form beside a live preview of the change.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'recognition-over-recall',
          says: 'The change is seen against the current version while it is made.',
        },
        {
          chapter: 'laws',
          anchor: 'teslers-law',
          says: 'The desk works out what changed, not the reviewer.',
        },
      ],
      where: ['/app/#/topics/t-1/protocol', '/app/#/topics/t-4/protocol'],
      before:
        'Versions and Compare came first and an always-open form last; an unchanged revision was refused only on submit.',
      after:
        'The current version’s methods, criteria and fields, with "Revise the protocol". Revising swaps that view for a `Form` beside "What version 4 changes", a TextDiff and two ListDiffs of the draft, or "Nothing has changed yet." `FormActions`: SubmitButton "Publish version 4", signing, and Cancel, which returns to the read view. Signed off, a Notice and no Revise.',
      breaks: [],
      keep: 'Keep: a panel edits what it shows. A revert restores the form below the versions.',
      reach: 2,
    },
    {
      id: 'desk-paper-work',
      title:
        'The paper’s work pane is ordered by what blocks: progress, disagreements, the form, then the values.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'goal-gradient-effect',
          says: 'What is left on the paper is counted where the work is.',
        },
        {
          chapter: 'laws',
          anchor: 'serial-position-effect',
          says: 'What holds others comes first.',
        },
      ],
      where: ['/app/#/topics/t-2/papers/pa-5', '/app/#/topics/t-1/papers/pa-1'],
      before: 'Values read, then Disagreements (always), then Extract a value.',
      after:
        'A strip, "You’ve read 0 of 4 fields · 1 disagreement on this paper", each number an Odometer; Disagreements while any is open, and after, to say how it was settled; Extract while extracting; Values read, the current protocol’s fields only, "Extract the first value" when none is read.',
      breaks: [],
      keep: 'Keep: the pane opens on what to do next. A revert restores the old order.',
      reach: 2,
    },
    {
      id: 'desk-paper-extract',
      title:
        'Extracting walks the protocol’s fields: the next unread one chosen, each said read or not, and an end once all are read.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'default-effect',
          says: 'The default is the next field to read.',
        },
        {
          chapter: 'laws',
          anchor: 'teslers-law',
          says: 'Citing a passage fills its words in.',
        },
        {
          chapter: 'laws',
          anchor: 'peak-end-rule',
          says: 'The sub-task ends on what comes next.',
        },
      ],
      where: ['/app/#/topics/t-2/papers/pa-5'],
      before:
        'A Select of every field, defaulting to Participants; after a record the form stayed on that field.',
      after:
        'A `Choice` list of the current protocol’s fields, each described "read by you", "read by Bram Sample, not you" or "not read yet", the first the person has not read chosen. "Cite the selection" fills page and anchor, and Value with the passage’s words when it is empty. A SubmitButton, "Record value", signing, says "Recording" then "Recorded"; the form moves to the next unread field with the caret in Value. After the last, the region swaps to "You’ve read every field on this paper" and "Next paper: {cite}", or "Back to the papers".',
      breaks: [],
      keep: 'Keep: a reviewer reads a paper end to end without choosing a field. A revert restores the Select.',
      reach: 2,
    },
    {
      id: 'desk-paper-settle',
      title:
        'Keeping a read settles it in place: the kept value flies to the line that says so.',
      rules: [
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'Something travelling moves along an arc, lifted.',
        },
        {
          chapter: 'laws',
          anchor: 'peak-end-rule',
          says: 'The last settle says nothing holds the topic now.',
        },
      ],
      where: ['/app/#/topics/t-2/papers/pa-5'],
      before:
        'A settled pair left the Compare and the section said "Every disagreement on this paper is settled."',
      after:
        'The settled field’s line, "Participants: settled on 2,329, by you", takes its place, and the kept box (`[data-compare-kept]`) flies to its value through `fly(el, rect, { lift: true })`, a fade under reduced motion. Where it was the topic’s last, a positive Notice: "Nothing holds this topic’s publishing now", linking to the Overview.',
      breaks: [],
      keep: 'Keep: the reviewer sees which read won. A revert drops the line and the flight.',
      reach: 2,
    },
    {
      id: 'desk-topic-skeletons',
      title:
        'A topic, its tabs and the paper load into skeletons of their own screens.',
      rules: [
        {
          chapter: 'behaviour',
          anchor: 'loading',
          says: 'A region holds its size while it loads.',
        },
      ],
      where: ['/app/#/topics/t-1', '/app/#/topics/t-1/papers/pa-1'],
      before: 'The router’s LoadingState, three lines.',
      after:
        'The skeleton kit gains `TabsSkeleton` and `SplitSkeleton`. A topic loads into its header, six tab placeholders and lines; Papers into table rows; Discussion into its composer line and two cards; the paper into its header and two panes.',
      breaks: [],
      keep: 'Keep: nothing moves as the screen lands. A revert removes the pending components.',
      reach: 1,
    },
  ],
}
