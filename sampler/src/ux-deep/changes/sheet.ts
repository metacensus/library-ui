import type { Task } from '../changes'

export const task: Task = {
  issue: 780,
  name: 'Review sheet',
  changes: [
    {
      id: 'review-sheet',
      title:
        'The deep pass is reviewed on one sheet, which each Task feeds through its own change file',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'give things that behave alike one look',
        },
        {
          chapter: 'screen',
          anchor: 'recognition-over-recall',
          says: 'show options and current values instead of asking for them from memory',
        },
        {
          chapter: 'motion',
          anchor: 'touch-and-hover',
          says: 'scope hover styles to fine pointers that hover',
        },
      ],
      where: ['/ux-deep/'],
      before:
        'The first pass’s sheet at `/ux-overhaul/` holds its findings in one file, written once the work had landed; nothing lists the deep pass’s changes or the API they break.',
      after:
        'This sheet reads one file per Task from `sampler/src/ux-deep/changes/`, so an entry appears as its Task merges. Each entry shows its rules, where to see it, before against after, the first-pass findings it goes past, its breaks and its keep line, in the first sheet’s cards and styles. A Task filter and a **breaks only** toggle sit at the top, and the API breaks are gathered by Task at the end.',
      breaks: [],
      keep: 'Keep: it is the pass’s review surface, and only the sampler serves it. A revert takes `sampler/src/ux-deep/`, `sampler/src/pages/ux-deep/` and `test/ux-deep.test.mjs`, and leaves the first sheet’s styles in `sampler/src/ux-overhaul/sheet.css`.',
      reach: 1,
    },
  ],
}
