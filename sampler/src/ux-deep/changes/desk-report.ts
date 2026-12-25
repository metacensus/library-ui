import type { Task } from '../changes'

export const task: Task = {
  issue: 795,
  name: 'Review desk: the report, audit, people and the end of the flow',
  changes: [
    {
      id: 'desk-report-publish',
      title:
        'The report is the one place a topic is published, from a bar at its foot, and the work ends on a completion panel that says what was published, by whom, and where to go next.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'peak-end-rule',
          says: 'The end of the work is a moment of its own.',
        },
        {
          chapter: 'persuasion',
          anchor: 'the-test',
          says: 'No confetti, no sound, no share prompt: the facts are the reward.',
        },
        {
          chapter: 'behaviour',
          anchor: 'waiting-and-failing',
          says: 'A failed write stays where it was made, with its retry; never a toast.',
        },
      ],
      where: [
        '/app/#/topics/t-1/report',
        '/app/#/topics/t-4/report',
        '/app/#/topics/t-5/report',
        '/app/#/topics/t-6/report',
      ],
      before:
        'A Notice at the top said the report’s state: caution "This report cannot be published" with the open disagreements; info "Not ready to publish"; info "Ready to publish" holding a primary "Publish the report" that wrote at once and said a failure in a `role="alert"` line; positive "Published" with "{name} published this report on {date}." Publishing ended on that Notice.',
      after:
        'A Stepper of the stages heads the report. Held, the caution Notice names each open disagreement linked to its paper; not signed off, one info line. Ready, a bottom StickyBar reads "Every value is settled and the topic is signed off." with the action "Publish the report", which opens a ConfirmDialog: "Publish “{title}”? It is published in your name and cannot be unpublished.", its `onConfirm` the write. A failure closes the dialog and stays in the bar as a failed StatusLine, "The report did not publish.", whose "Try again" publishes. Published, the dialog leaves and a completion panel arrives in its place at the top, `section[role=status][aria-labelledby]`, focused: a check growing in through `.mc-grow`, h2 "Published", "Published by you on {date} · {papers} papers · {values} values · vote {for}–{against}–{abstain}" from the records, and "Back to your work" and "Cite this report", which opens CiteThisPage. The Stepper’s last step fills. A later visit shows a positive Notice: "Published by {name} on {date}".',
      breaks: [],
      keep: 'Keep: publishing asks once, fails in place, and ends on what was done and what is next. A revert restores the `Publishing` Notice in `Report.tsx`, removes the Stepper, the bar, `Report.css` and the `values` count in `data/report.ts`.',
      reach: 2,
    },
    {
      id: 'desk-report-audit-header',
      title:
        'The report’s header holds "Audit the claims" as its one secondary action; the audit’s breadcrumb leads back to the report.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'jakobs-law',
          says: 'A breadcrumb names where a screen sits; the way back is a crumb.',
        },
      ],
      where: ['/app/#/topics/t-1/report', '/app/#/topics/t-1/audit'],
      before:
        'The audit’s breadcrumb ran Topics, then the topic; the report was reached only by its header action.',
      after:
        'The audit’s breadcrumb runs Topics, the topic, Report; its one action is still "Read the report". The report’s one secondary action is "Audit the claims". Each screen loads under a skeleton of its own: the header, then the stages and prose for the report, the split for the audit.',
      breaks: [],
      keep: 'Keep: the audit says it sits under the report. A revert drops the crumb in `Audit.tsx` and the two `pendingComponent`s.',
      reach: 1,
    },
    {
      id: 'desk-people',
      title:
        'People arrive in a stagger, a person’s other topics open in place, and an invited person’s card rises into its place with a ring that fades.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'progressive-disclosure',
          says: 'The rest of a list opens in place, on request.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'What arrives once, and what the person just made, moves; nothing else.',
        },
        {
          chapter: 'motion',
          anchor: 'origin-and-path',
          says: 'A new card rises into the place it holds.',
        },
      ],
      where: ['/app/#/people'],
      before:
        'The cards appeared at once. A person on more than three topics listed three and a line "and N more", which went nowhere. An invited person appeared in the list with no sign; the dialog closed with no word.',
      after:
        'The cards arrive through `Stagger on="mount"`. Past three topics, a Disclosure "Show N more topics" lists the rest in place. "Invite a person" is the header’s CreateButton. A sent invite closes the dialog; the new card rises through `.mc-rise`, its border ringed in the accent fading over 1.2s, and a positive toast says "Invite sent to {email}". A pending skeleton holds the header and a grid of cards.',
      breaks: [],
      keep: 'Keep: the list answers the invite where the person will look. A revert drops Stagger, the Disclosure, the `review-desk-invited` ring and the toast in `People.tsx` and `People.css`.',
      reach: 1,
    },
    {
      id: 'desk-invite-form',
      title:
        'The invite is the library’s Form inside its Dialog: grouped fields, each choice’s options shown with what they mean, the topics as removable chips, the bio folded.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'law-of-proximity',
          says: 'Who, their part and about them are three groups.',
        },
        {
          chapter: 'laws',
          anchor: 'recognition-over-recall',
          says: 'The roles and kinds of work are shown, each with a line, not hidden in a Select.',
        },
        {
          chapter: 'laws',
          anchor: 'progressive-disclosure',
          says: 'The optional bio waits behind "Add a bio".',
        },
        {
          chapter: 'visual',
          anchor: 'controls-and-copy',
          says: 'One primary, "Send invite", and its Cancel, in the footer.',
        },
      ],
      where: ['/app/#/people'],
      before:
        'A `<form>` inside the Dialog checked through react-hook-form and zod: Name, Email, Role and Work as Selects, a hand-built topic picker (a single Combobox remounted after each pick, Chips in a group under it) and Bio, then FormActions with "Send invite" alone; a failure showed as a FieldError.',
      after:
        'The Dialog is the Form (`onSubmit`); its `footer` is FormActions with a SubmitButton "Send invite" ("Sending invite", "Invite sent") and a text "Cancel". Fieldsets: "Who", Name and Email, checked by their native constraints with the desk’s words; "Their part", Role and Work as `Choice look="list"` with a description per option, and Topics as `Combobox multiple` with removable chips; "About them", Bio, optional, behind a Disclosure "Add a bio". A failed submit focuses the first invalid field, opening its Disclosure; a refused one says why above the buttons. While it sends, the dialog stays open against Escape.',
      breaks: [],
      keep: 'Keep: the form is the library’s pattern, so it checks, guards and answers as every other form does. A revert restores the react-hook-form version of `InviteDialog.tsx` and the `ROLES` export of `server/seed.ts`.',
      reach: 1,
    },
    {
      id: 'desk-flow-spec',
      title:
        'One spec walks a topic from scoping to published as the person signed in, and checks the end’s facts against the records.',
      rules: [
        {
          chapter: 'laws',
          anchor: 'peak-end-rule',
          says: 'The walk ends on the completion panel, focused, its facts the records’.',
        },
        {
          chapter: 'motion',
          anchor: 'when-to-animate',
          says: 'Under reduced motion the panel only fades.',
        },
      ],
      where: ['/app/#/topics/t-11'],
      before:
        'Each screen’s spec tested its own steps; nothing walked the whole of the work.',
      after:
        '`browser/review-desk-flow.spec.ts` starts extracting a scoping topic the person leads, extracts every field of one paper (the next-field default and "Next paper" asserted), settles the disagreement its first read makes with another extractor’s, opens voting, votes, opens and resolves a thread, signs off, and publishes from the report under reduced motion, asserting `expectFadeOnly` on the panel, its focus, and its facts against the stored records.',
      breaks: [],
      keep: 'Keep: the end-to-end path is held as a whole. A revert deletes the spec.',
      reach: 1,
    },
  ],
}
