import type { Task } from '../changes'

export const task: Task = {
  issue: 781,
  name: 'Review sheet, completed and verified',
  changes: [
    {
      id: 'sheet-verified',
      title:
        'The sheet runs in the Epic’s order, shows its widest changes before and after, and ends on what a reviewer should know',
      rules: [
        {
          chapter: 'screen',
          anchor: 'serial-position-effect',
          says: 'put what matters most first',
        },
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'Every image and embed reserves its box before it loads.',
        },
      ],
      where: ['/ux-deep/'],
      before:
        'Changes of one reach ran by issue number, the Review desk’s topic and report at reach 2; no entry had a screenshot; a rule linked a chapter the skill no longer holds.',
      after:
        'Changes of one reach run in the Epic’s order, the tokens and motion first, then the components, then the screens; the Review desk, which no consuming app sees, sits at reach 1. The ten widest changes show before and after, cropped WebP with `width` and `height`. Every rule links its tier of the skill, and the sheet ends on Known issues.',
      breaks: [],
      keep: 'Keep: it is the sheet’s own data and the sampler alone serves it. A revert takes this file, `sampler/src/ux-deep/shots/` and `sampler/src/ux-deep/epic.ts`.',
      reach: 1,
    },
  ],
}
