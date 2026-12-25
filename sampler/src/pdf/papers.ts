import type { PdfMark } from '@metacensus/library-ui/pdf'

// Each paper's file is made by scripts/sampler-papers; its anchors are the
// generator's, pasted in. A change to the generator re-pins them:
// test/sampler-papers.test.mjs names what is stale and prints what to paste.

export type Paper = {
  id: string
  title: string
  /** What it is and what to look at. */
  form: string
  /** Served at /papers/<file>. */
  file: string
  sha256: string
  /** What `quadsFromFractions` needs of each page. */
  pages: {
    view: [number, number, number, number]
    rotate: 0 | 90 | 180 | 270
  }[]
  marks: PdfMark[]
}

const twoColumnMarks: PdfMark[] = [
  {
    id: 'two-column:abstract',
    label: 'The abstract, in a sentence',
    look: 'fill',
    anchor: {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: {
          sha256:
            '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
        },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: [
              {
                page: 1,
                points: [119.84, 642, 234.24, 642, 234.24, 651, 119.84, 651],
              },
            ],
          },
          {
            type: 'TextQuoteSelector',
            exact: 'raenshekro kin vou shanet. Kal',
            prefix: ' of Far Gon, Kok\nAbstract\nKi no ',
            suffix: ' bo bron zo zigol do da, di mer ',
          },
        ],
      },
    },
  },
  {
    id: 'two-column:offset',
    label: 'A phrase in the introduction',
    look: 'fill',
    badge: '1',
    anchor: {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: {
          sha256:
            '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
        },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: [
              {
                page: 1,
                points: [
                  127.16, 531.5, 225.65, 531.5, 225.65, 541, 127.16, 541,
                ],
              },
            ],
          },
          {
            type: 'TextQuoteSelector',
            exact: 'la mo dar chengoumpour',
            prefix: 'dun fim trat.\nShan stekzem trat ',
            suffix: ' fa pim sim kasba\ntrot bret la b',
          },
        ],
      },
    },
  },
  {
    id: 'two-column:wrap',
    label: 'A phrase over a line break',
    look: 'outline',
    color: '#c2410c',
    badge: 'A',
    tag: 'wrap',
    anchor: {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: {
          sha256:
            '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
        },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: [
              {
                page: 1,
                points: [258.18, 531.5, 297, 531.5, 297, 541, 258.18, 541],
              },
              {
                page: 1,
                points: [54, 520, 93.93, 520, 93.93, 529.5, 54, 529.5],
              },
            ],
          },
          {
            type: 'TextQuoteSelector',
            exact: 'sim kasba\ntrot bret la',
            prefix: 't la mo dar chengoumpour fa pim ',
            suffix: ' ba shaem go. Zok brem ber gael,',
          },
        ],
      },
    },
  },
  {
    id: 'two-column:page',
    label: 'A phrase over a page break',
    look: 'dashed',
    tag: 'page',
    anchor: {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: {
          sha256:
            '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
        },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: [
              {
                page: 2,
                points: [494.78, 67.5, 558, 67.5, 558, 77, 494.78, 77],
              },
              {
                page: 3,
                points: [54, 721.5, 108.09, 721.5, 108.09, 731, 54, 731],
              },
            ],
          },
          {
            type: 'TextQuoteSelector',
            exact: 'broukful ven bo.\nMak ba mes',
            prefix: 'or ba ke nouk, ba sol ba de pik ',
            suffix: ' kler vou za bo ze, ba dae grae,',
          },
        ],
      },
    },
  },
  {
    id: 'two-column:cell',
    label: 'A table cell',
    look: 'underline',
    anchor: {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: {
          sha256:
            '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
        },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: [
              {
                page: 2,
                points: [57, 694.75, 73.76, 694.75, 73.76, 703.25, 57, 703.25],
              },
            ],
          },
          {
            type: 'TextQuoteSelector',
            exact: 'Ni te',
            prefix: 'e go ka ke\nMo se 61.8 14.2 7.33\n',
            suffix: ' 22.0 76.9 5.81\nNo tu 34.1 25.2 ',
          },
        ],
      },
    },
  },
  {
    id: 'two-column:method',
    label: 'A phrase the second edition rewords',
    look: 'underline',
    badge: '2',
    anchor: {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: {
          sha256:
            '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
        },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: [
              {
                page: 1,
                points: [
                  117.41, 229.5, 197.96, 229.5, 197.96, 239, 117.41, 239,
                ],
              },
            ],
          },
          {
            type: 'TextQuoteSelector',
            exact: 'zou fa se fok. Broul',
            prefix: 'i = α xi + β (1)\nSou brok ke fa ',
            suffix: ' shour far zouve go, pok\nshorste',
          },
        ],
      },
    },
  },
  {
    id: 'two-column:caption',
    label: 'A figure caption',
    look: 'outline',
    anchor: {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: {
          sha256:
            '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
        },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: [
              {
                page: 2,
                points: [
                  86.82, 372.25, 139.47, 372.25, 139.47, 380.75, 86.82, 380.75,
                ],
              },
            ],
          },
          {
            type: 'TextQuoteSelector',
            exact: 'Fok du plaet ba',
            prefix: '\n75\n1.5\n100\n2.0\nde fu\nFigure 1. ',
            suffix: ' kler ga kal.\nVous tit sol gaele',
          },
        ],
      },
    },
  },
  {
    id: 'two-column:reference',
    label: 'A reference',
    look: 'dashed',
    anchor: {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: {
          sha256:
            '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
        },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: [
              {
                page: 3,
                points: [
                  66.04, 231.25, 117.26, 231.25, 117.26, 239.75, 66.04, 239.75,
                ],
              },
            ],
          },
          {
            type: 'TextQuoteSelector',
            exact: 'W. Kal, pler sa',
            prefix: 'm va mae pak 2020, vol. 13.\n[3] ',
            suffix: ' rok bo 1999, vol. 8.\n[4] C. Cho',
          },
        ],
      },
    },
  },
  {
    id: 'two-column:plot',
    label: 'The line plot, a region',
    look: 'outline',
    anchor: {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: {
          sha256:
            '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
        },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: [
              {
                page: 2,
                points: [54, 385.5, 297, 385.5, 297, 517.5, 54, 517.5],
              },
            ],
          },
        ],
      },
    },
  },
  {
    id: 'two-column:equation',
    label: 'The second equation, a region',
    look: 'fill',
    color: '#0f766e',
    anchor: {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      type: 'Annotation',
      target: {
        source: {
          sha256:
            '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
        },
        selector: [
          {
            type: 'PdfQuadSelector',
            quads: [
              {
                page: 1,
                points: [
                  146.62, 73.5, 204.38, 73.5, 204.38, 106.5, 146.62, 106.5,
                ],
              },
            ],
          },
        ],
      },
    },
  },
]

export const papers: Paper[] = [
  {
    id: 'two-column',
    title: 'A two-column article',
    form: 'Justified columns with equations, two figures and a ruled table: marks over a line break, a page break and a table cell, and on a figure and an equation.',
    file: 'two-column.pdf',
    sha256: '9203bca55dda1d0bc48d3020373daf482c756dca5eed93fd246d4823133b7648',
    pages: [
      { view: [0, 0, 612, 792], rotate: 0 },
      { view: [0, 0, 612, 792], rotate: 0 },
      { view: [0, 0, 612, 792], rotate: 0 },
    ],
    marks: twoColumnMarks,
  },
  {
    id: 'two-column-revised',
    title: 'The article, second edition',
    form: 'The same article with a paragraph added and a phrase reworded, under the first edition’s marks: most reanchor, one is an orphan.',
    file: 'two-column-revised.pdf',
    sha256: '23ab623acb87af46c12873397bec1033f613e9134a78e979af8e8c2c93863c9e',
    pages: [
      { view: [0, 0, 612, 792], rotate: 0 },
      { view: [0, 0, 612, 792], rotate: 0 },
      { view: [0, 0, 612, 792], rotate: 0 },
    ],
    marks: twoColumnMarks,
  },
  {
    id: 'single-column',
    title: 'A single-column article',
    form: 'One column with a short table, then a wide table on a landscape page set by /Rotate 90.',
    file: 'single-column.pdf',
    sha256: 'fb4f8babb98411fa0407568457d7b2dd9402d6adcbc59dc6f55aea648dfbae64',
    pages: [
      { view: [0, 0, 612, 792], rotate: 0 },
      { view: [0, 0, 612, 792], rotate: 0 },
      { view: [0, 0, 612, 792], rotate: 90 },
    ],
    marks: [
      {
        id: 'single-column:body',
        label: 'A phrase in the body',
        look: 'fill',
        badge: 'B',
        anchor: {
          '@context': 'http://www.w3.org/ns/anno.jsonld',
          type: 'Annotation',
          target: {
            source: {
              sha256:
                'fb4f8babb98411fa0407568457d7b2dd9402d6adcbc59dc6f55aea648dfbae64',
            },
            selector: [
              {
                type: 'PdfQuadSelector',
                quads: [
                  {
                    page: 1,
                    points: [
                      161.67, 556.5, 252.27, 556.5, 252.27, 567, 161.67, 567,
                    ],
                  },
                ],
              },
              {
                type: 'TextQuoteSelector',
                exact: 'ta ba ple fout resrous',
                prefix: 'lfa.\nSetting\nKlesbout bae chaem ',
                suffix: ' ru traem fout traes plur ve. Me',
              },
            ],
          },
        },
      },
      {
        id: 'single-column:head',
        label: 'A header cell of the wide table',
        look: 'outline',
        anchor: {
          '@context': 'http://www.w3.org/ns/anno.jsonld',
          type: 'Annotation',
          target: {
            source: {
              sha256:
                'fb4f8babb98411fa0407568457d7b2dd9402d6adcbc59dc6f55aea648dfbae64',
            },
            selector: [
              {
                type: 'PdfQuadSelector',
                quads: [
                  {
                    page: 3,
                    points: [
                      101.5, 335.61, 101.5, 352.12, 92.5, 352.12, 92.5, 335.61,
                    ],
                  },
                ],
              },
              {
                type: 'TextQuoteSelector',
                exact: 'Nek',
                prefix: 'hour nim kem si.\nSample Nam Nat ',
                suffix: ' Nem Nes Nim Nis Num Nut\nPos sti',
              },
            ],
          },
        },
      },
      {
        id: 'single-column:row',
        label: 'A row of the wide table, a region',
        look: 'dashed',
        tag: 'row',
        anchor: {
          '@context': 'http://www.w3.org/ns/anno.jsonld',
          type: 'Annotation',
          target: {
            source: {
              sha256:
                'fb4f8babb98411fa0407568457d7b2dd9402d6adcbc59dc6f55aea648dfbae64',
            },
            selector: [
              {
                type: 'PdfQuadSelector',
                quads: [
                  { page: 3, points: [199, 54, 199, 738, 187, 738, 187, 54] },
                ],
              },
            ],
          },
        },
      },
    ],
  },
  {
    id: 'scan-text',
    title: 'A scan with a text layer',
    form: 'A skewed, uneven photocopy with a hidden OCR layer, a few words misread.',
    file: 'scan-text.pdf',
    sha256: '87c9d89592e59ee5bc8dd76760b9ca7f4fbebcef7fe3b0ec2af9b986952ae5e2',
    pages: [
      { view: [0, 0, 612, 792], rotate: 0 },
      { view: [0, 0, 612, 792], rotate: 0 },
    ],
    marks: [
      {
        id: 'scan-text:lines',
        label: 'A phrase over skewed lines',
        look: 'fill',
        anchor: {
          '@context': 'http://www.w3.org/ns/anno.jsonld',
          type: 'Annotation',
          target: {
            source: {
              sha256:
                '87c9d89592e59ee5bc8dd76760b9ca7f4fbebcef7fe3b0ec2af9b986952ae5e2',
            },
            selector: [
              {
                type: 'PdfQuadSelector',
                quads: [
                  {
                    page: 1,
                    points: [
                      446.62, 613.83, 543.2, 612.28, 543.38, 623.28, 446.8,
                      624.82,
                    ],
                  },
                  {
                    page: 1,
                    points: [
                      72.29, 605.81, 148.71, 604.59, 148.89, 615.59, 72.47,
                      616.81,
                    ],
                  },
                ],
              },
              {
                type: 'TextQuoteSelector',
                exact: 'tot sa zaem fi gram.\nBel dir note del,',
                prefix: 'kouplem fi man. Stimshur fen fa ',
                suffix: ' fukpo de bru. Seraetar tren vil',
              },
            ],
          },
        },
      },
      {
        id: 'scan-text:misread',
        label: 'A phrase over a misread word',
        look: 'outline',
        tag: 'ocr',
        anchor: {
          '@context': 'http://www.w3.org/ns/anno.jsonld',
          type: 'Annotation',
          target: {
            source: {
              sha256:
                '87c9d89592e59ee5bc8dd76760b9ca7f4fbebcef7fe3b0ec2af9b986952ae5e2',
            },
            selector: [
              {
                type: 'PdfQuadSelector',
                quads: [
                  {
                    page: 1,
                    points: [
                      132.09, 559.85, 216.47, 558.5, 216.65, 569.5, 132.26,
                      570.85,
                    ],
                  },
                ],
              },
              {
                type: 'TextQuoteSelector',
                exact: 'kla de d0u ta bun',
                prefix: 'alkergrus virnever.\nChe ratgrok ',
                suffix: ' chor nosbo bokmu traenken saer ',
              },
            ],
          },
        },
      },
    ],
  },
  {
    id: 'scan-plain',
    title: 'A scan with no text',
    form: 'A copy of a copy with no text layer at all: only region marks can lie on it.',
    file: 'scan-plain.pdf',
    sha256: 'd64f4f638b31d3c3feb5ad58869d953b7f08adb87fcdf001d3e6298d0c333f25',
    pages: [
      { view: [0, 0, 612, 792], rotate: 0 },
      { view: [0, 0, 612, 792], rotate: 0 },
    ],
    marks: [
      {
        id: 'scan-plain:paragraph',
        label: 'A paragraph, a region',
        look: 'dashed',
        anchor: {
          '@context': 'http://www.w3.org/ns/anno.jsonld',
          type: 'Annotation',
          target: {
            source: {
              sha256:
                'd64f4f638b31d3c3feb5ad58869d953b7f08adb87fcdf001d3e6298d0c333f25',
            },
            selector: [
              {
                type: 'PdfQuadSelector',
                quads: [
                  {
                    page: 1,
                    points: [
                      68.13, 586.46, 534.61, 583.66, 534.84, 622.66, 68.36,
                      625.46,
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      {
        id: 'scan-plain:chart',
        label: 'The bar chart, a region',
        look: 'outline',
        color: '#1d4ed8',
        anchor: {
          '@context': 'http://www.w3.org/ns/anno.jsonld',
          type: 'Annotation',
          target: {
            source: {
              sha256:
                'd64f4f638b31d3c3feb5ad58869d953b7f08adb87fcdf001d3e6298d0c333f25',
            },
            selector: [
              {
                type: 'PdfQuadSelector',
                quads: [
                  {
                    page: 1,
                    points: [
                      65.18, 95.47, 545.17, 92.59, 546.19, 262.59, 66.2, 265.47,
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
    ],
  },
  {
    id: 'accented',
    title: 'A note with accents and hyphens',
    form: 'Accented words, and two words split by a hyphen at the end of a line: find reads past both.',
    file: 'accented.pdf',
    sha256: '5adf6634d69a5ff187b2185b93ac3dd6540b204989b445f2aa2b453fdbeb3a30',
    pages: [{ view: [0, 0, 612, 792], rotate: 0 }],
    marks: [],
  },
]
