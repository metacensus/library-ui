import type { RunWordFamily } from './terms.js'

/** The engine's fixed words in a member's, keyed by the contract's words.
 *  `writtenFor` is the date of the engine source a family was read from. */
export const RUN_WORDS: {
  readonly [F in RunWordFamily]: {
    readonly writtenFor: string
    readonly words: Readonly<Record<string, string>>
  }
} = {
  mode: {
    writtenFor: '2026-12-16',
    words: {
      free: 'Reported, not yet checked by a rule',
      stated: 'Printed in the paper, checked by a rule',
      read: "Read from the paper's words",
      computed: 'Derived by a rule',
    },
  },
  reviewKind: {
    writtenFor: '2026-12-16',
    words: {
      atom: 'Evidence',
      reading: 'Reading of the evidence',
      rule: 'Rule',
      value: 'Value',
      vocabEntry: 'List entry',
      conflict: 'Conflict',
      low_confidence: 'Low-confidence reading',
    },
  },
  retiredReason: {
    writtenFor: '2026-12-16',
    words: {
      duplicate: 'Duplicate of another entry',
      split: 'Split into narrower entries',
      moved_to_field: 'Moved to another field',
      erroneous: 'Entered in error',
    },
  },
  certainty: {
    writtenFor: '2026-12-26',
    words: {
      Missing: 'Abstained',
      '': 'Not recorded',
    },
  },
}
