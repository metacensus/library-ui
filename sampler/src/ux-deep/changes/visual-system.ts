import type { Task } from '../changes'

export const task: Task = {
  issue: 783,
  name: 'The visual system',
  changes: [
    {
      id: 'neutrals-light',
      title:
        'Light neutrals lean toward the brand hue, and the white card stands off a ground of its own.',
      rules: [
        {
          chapter: 'element',
          anchor: 'color',
          says: 'Tint grays slightly toward blue; a warm brand may tint toward its own hue.',
        },
        {
          chapter: 'region',
          anchor: 'law-of-common-region',
          says: 'Draw a border or background around a group where spacing alone cannot separate it.',
        },
      ],
      where: ['/tokens-css/#light', '/card/', '/data-table/', '/app/'],
      before:
        'The ground and the card were both white, and the surface and hairline Cloud Grey, a neutral at hue 286. Controls drew their edge in Slate Mist, 2.61:1 on the surface.',
      after:
        '`--mc-ground` is `oklch(0.99 0.004 300)`, `--mc-surface` `oklch(0.928 0.01 300)` and `--mc-hairline` `oklch(0.912 0.014 300)`; the card stays white. `--mc-line-input` is Charcoal 25% into Slate Mist, 3.9:1 on the ground and 3.25:1 on the surface.',
      breaks: [],
      keep: 'Keep: every light screen gains a ground the card sits on. A revert takes the four light values in tokens.css back.',
      reach: 5,
      shots: {
        before: 'neutrals-light-before.webp',
        after: 'neutrals-light-after.webp',
      },
    },
    {
      id: 'ink-hierarchy',
      title:
        'Secondary text in light is a step lighter than primary text, and primary text a step darker.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Make the one action or fact that matters most the one that differs.',
        },
      ],
      where: ['/tokens-css/#light', '/prose/', '/card/', '/data-table/'],
      before:
        '`--mc-ink` and `--mc-ink-secondary` were both Charcoal Slate in light, so a caption looked like the text it described.',
      after:
        '`--mc-ink` is Charcoal 65% into night, 11.9:1 on the card; `--mc-ink-secondary` is Charcoal 70% into Slate Mist, 6.4:1 on the card and 5.1:1 on the surface. Dark is unchanged.',
      breaks: [],
      keep: 'Keep: captions, descriptions and table meta read as secondary for the first time. A revert takes the two light values in tokens.css and README § Slate Mist back.',
      reach: 5,
      shots: {
        before: 'ink-hierarchy-before.webp',
        after: 'ink-hierarchy-after.webp',
      },
    },
    {
      id: 'dark-tones-by-hue',
      title:
        'In dark, each tint family takes the hue of the brand colour it is known by, every fill at one lightness and every ink at another.',
      rules: [
        {
          chapter: 'element',
          anchor: 'color',
          says: 'Keep one hue across every shade of a color.',
        },
        {
          chapter: 'element',
          anchor: 'color',
          says: 'Lower the saturation of brand colors in dark mode.',
        },
      ],
      where: [
        '/tokens-css/#tones',
        '/chip/',
        '/status-chip/',
        '/notice/',
        '/stepper/',
      ],
      before:
        'Dark fills were each bold at 18% over the night ground, 1.02 to 1.10:1 off it, so chips nearly vanished; the red fill drifted to hue 354, magenta; the red and blue inks ran at 0.124 and 0.103 chroma.',
      after:
        'Fills sit at OKLCH 0.31 on Lavender 309.6, Slate 269, Garnet 17, Azure 237.8 and Ochre 78.4, about 1.2:1 off the card; inks sit at 0.805, purple’s Soft Lavender at 0.812, at 0.09 chroma or less. `--mc-fill-emphasis` and `--mc-alert-fill` follow on their families’ hues, and the scrim leans purple. The dark Stepper draws done on the emphasis fill and to-do on the card, which keeps done 1.3:1 off to-do.',
      firstPass: ['T-01', 'T-06'],
      breaks: [],
      keep: 'Keep: tones read as one set in dark and stay visible. A revert takes the dark tint, emphasis, alert and scrim values in tokens.css, and the dark Stepper fills, back.',
      reach: 4,
      shots: {
        before: 'dark-tones-by-hue-before.webp',
        after: 'dark-tones-by-hue-after.webp',
      },
    },
    {
      id: 'elevation',
      title:
        'Four elevations, each three layers of purple-leaning shadow in light and black with a sheen in dark.',
      rules: [
        {
          chapter: 'element',
          anchor: 'space-and-depth',
          says: 'Build a shadow from two or three layers.',
        },
        {
          chapter: 'screen',
          anchor: 'aesthetic-usability-effect',
          says: 'Polish what people see first.',
        },
      ],
      where: [
        '/tokens-css/#elevation',
        '/popover/',
        '/menu/',
        '/dialog/',
        '/toast-provider/',
      ],
      before:
        'One float shadow, a 3px contact layer and a 28px lift layer in night, deeper in dark; the public site’s hard offset was `--mc-shadow`, which no element read.',
      after:
        '`--mc-shadow-raised`, `--mc-shadow-float`, `--mc-shadow-lift` and `--mc-shadow-modal`, from `--mc-shade-faint`, `-soft`, `-firm` and `--mc-sheen`. Every overlay, dialog and drawer included, casts `--mc-shadow-float`; lift and modal wait for the elements that adopt them.',
      breaks: [
        '`--mc-float-shadow` is `--mc-shadow-float` (Tailwind `shadow-mc-float` keeps its name)',
        '`--mc-shadow` is `--mc-shadow-block`, and Tailwind `shadow-mc` is `shadow-mc-block`',
      ],
      keep: 'Keep: floats read as lit objects. A revert takes the Elevation group and the renames at every call site back.',
      reach: 4,
      shots: { before: 'elevation-before.webp', after: 'elevation-after.webp' },
    },
    {
      id: 'weights',
      title:
        'The weights are tokens, and Inter’s 600 face loads, so semibold rules render as written.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'rules',
          says: 'Bold one or two things per view.',
        },
      ],
      where: ['/fonts-css/', '/menu/', '/data-table/', '/prose/', '/card/'],
      before:
        'fonts.css loaded 400, 500, 700 and 800; the 21 rules asking for 600, menu headers, table headers and card titles among them, drew the 700 face.',
      after:
        '`--mc-weight-regular` to `--mc-weight-heavy`, 400 to 800, and fonts.css loads 600.',
      breaks: [],
      keep: 'Keep: semibold reads lighter than bold, so bold keeps its signal. A revert drops the 600 import, which draws those rules at 700 again.',
      reach: 5,
      shots: { before: 'weights-before.webp', after: 'weights-after.webp' },
    },
    {
      id: 'series-dark',
      title:
        'In dark, chart series 1 and 2 part by lightness, series 1 on Azure’s hue and series 2 at lower chroma.',
      rules: [
        {
          chapter: 'element',
          anchor: 'color',
          says: 'Lower the saturation of brand colors in dark mode, and set lightness so contrast still passes.',
        },
      ],
      where: ['/tokens-css/#dark', '/chart-frame/', '/legend/'],
      before:
        'Series 1 in dark was Azure 80% into Slate Mist; series 2 was Amethyst Glow at full saturation in both modes.',
      after:
        'Series 1 in dark is `oklch(0.56 0.101 237.8)`, series 2 `oklch(0.665 0.135 299.8)`; every threshold in `test/series.test.mjs` holds.',
      breaks: [],
      keep: 'Keep: the two series stay 8 apart under deutan and protan. A revert takes the two dark values back.',
      reach: 3,
    },
    {
      id: 'type-scale',
      title:
        'A major-third type scale with 2xl and display sizes, and a leading and tracking per role.',
      rules: [
        {
          chapter: 'element',
          anchor: 'type',
          says: 'Set headlines tighter than body text.',
        },
        {
          chapter: 'screen',
          anchor: 'von-restorff-effect',
          says: 'Make the one action or fact that matters most the one that differs.',
        },
      ],
      where: ['/tokens-css/#type'],
      before:
        'Five sizes, xs to xl, the largest 1.5× body, with a body and a heading leading and no tracking.',
      after:
        '`--mc-text-2xl` 2rem and `--mc-text-display` 2.5 to 3.5rem; `--mc-leading-display` 1.1; `--mc-tracking-heading` -0.018em and `--mc-tracking-display` -0.022em. Elements adopt them in later Tasks.',
      firstPass: ['T-04'],
      breaks: [],
      keep: 'Keep: a page title can be twice the body. A revert drops the new Type tokens and their Tailwind keys.',
      reach: 2,
    },
    {
      id: 'type-roles',
      title:
        'Each type role is one class, and visually hidden text one shared rule.',
      rules: [
        {
          chapter: 'element',
          anchor: 'law-of-similarity',
          says: 'Give things that behave alike one look.',
        },
        {
          chapter: 'region',
          anchor: 'text-and-tables',
          says: 'Set numbers in tables with tabular numerals.',
        },
      ],
      where: ['/tokens-css/#space', '/styles-css/'],
      before:
        'Each element set its own size, leading and weight, and eight rules repeated the visually hidden recipe.',
      after:
        '`.mc-type-display`, `-title`, `-heading`, `-subheading`, `-body`, `-label` and `-caption`, `.mc-numeric` and `.mc-visually-hidden` open styles.css. No element reads them yet.',
      breaks: [],
      keep: 'Keep: later Tasks restyle elements onto the roles. A revert deletes the Ground section.',
      reach: 1,
    },
    {
      id: 'space-scale',
      title:
        'A spacing scale set by the body line, with gaps that carry proximity and heading space twice above as below.',
      rules: [
        {
          chapter: 'region',
          anchor: 'law-of-proximity',
          says: 'Set the space within a group smaller than the space between groups.',
        },
        {
          chapter: 'region',
          anchor: 'text-and-tables',
          says: 'Give a heading more space above it than below.',
        },
      ],
      where: ['/tokens-css/#space'],
      before: 'No spacing tokens: each element wrote its own rem values.',
      after:
        '`--mc-line` and `--mc-space-2xs` to `--mc-space-4xl`; `--mc-gap-within`, `--mc-gap-between` and `--mc-gap-section`; `--mc-space-heading-above` and `-below`. `browser/rules/rhythm.ts` checks heading space, stacked text and proximity.',
      breaks: [],
      keep: 'Keep: later Tasks space elements on the scale. A revert drops the Space group, its Tailwind keys and the rhythm rules.',
      reach: 1,
    },
    {
      id: 'radius-scale',
      title: 'A radius scale, so a box inside a box can take a smaller radius.',
      rules: [
        {
          chapter: 'screen',
          anchor: 'aesthetic-usability-effect',
          says: 'Polish what people see first.',
        },
      ],
      where: ['/tokens-css/#light'],
      before: 'One radius, 6px, so a menu item sat at 6px inside a 6px panel.',
      after:
        '`--mc-radius-sm` 4px, `--mc-radius` 6px, `--mc-radius-lg` 10px and `--mc-radius-full`.',
      breaks: [],
      keep: 'Keep: later Tasks nest radii. A revert drops the three new radii.',
      reach: 1,
    },
    {
      id: 'checks',
      title:
        'The checks know the new values: a display leading, rhythm rules, a float elevation, the 600 face and an oklch resolver.',
      rules: [
        {
          chapter: 'region',
          anchor: 'text-and-tables',
          says: 'Space stacked text by the line height of the smaller text.',
        },
      ],
      where: ['/tokens-css/'],
      before:
        'The leading rule knew body and heading; `expectFloats` probed one shadow; the token resolver lived inside the series test and read only hex and `color-mix()`.',
      after:
        '`LEADING.display`; `expectHeadingSpace`, `expectStacked` and `expectProximity`; `expectFloats(locator, scheme, elevation)`; `withRealBold` loads 600; `test/tokens.mjs` resolves `oklch()` for the series and tints tests.',
      breaks: [
        '`expectFloats` takes an optional third argument, the elevation; calls with two still pass',
      ],
      keep: 'Keep: the specs hold the system. A revert takes the rules back with the tokens they check.',
      reach: 1,
    },
  ],
}
