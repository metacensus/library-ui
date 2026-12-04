/**
 * The families every element sits in, in import order: an element's family is
 * its directory, `src/<id>/`, and it imports only from its own family or one
 * listed before it.
 */
export const FAMILIES = [
  {
    id: 'foundations',
    name: 'Foundations',
    holds:
      'The helpers every family may draw on: class names, reveal motion and citation formats.',
  },
  {
    id: 'brand',
    name: 'Brand',
    holds:
      "The marks, the organization's facts, JSON-LD and links, and its audience and contributor pictograms.",
  },
  {
    id: 'controls',
    name: 'Controls',
    holds: 'What a reader presses, types into or chooses with.',
  },
  {
    id: 'surfaces',
    name: 'Surfaces and overlays',
    holds: 'What holds content: cards, chips and the panels that float.',
  },
  {
    id: 'feedback',
    name: 'Feedback',
    holds:
      'What says how things stand: notices and loading, empty and error states.',
  },
  {
    id: 'navigation',
    name: 'Navigation and layout',
    holds: "The page's chrome and the reader's display and citation tools.",
  },
  {
    id: 'records',
    name: 'Records',
    holds: 'Structured data about a thing or a person: lists, tables, cards.',
  },
  {
    id: 'evidence',
    name: 'Evidence',
    holds: 'Source documents, read and anchored to.',
  },
] as const satisfies readonly { id: string; name: string; holds: string }[]

/** A family's id, the name of its directory. */
export type Family = (typeof FAMILIES)[number]['id']

/**
 * Each published element's family, keyed by its published name as the
 * sampler's `shows` lists it: a main-entry binding bare, any other entry's
 * binding or file under that entry's path.
 */
export const FAMILY_OF: Readonly<Record<string, Family>> = {
  cn: 'foundations',
  Reveal: 'foundations',
  CheckIcon: 'foundations',
  CloseIcon: 'foundations',
  MinusIcon: 'foundations',
  PlusIcon: 'foundations',
  QuoteIcon: 'foundations',
  SlidersIcon: 'foundations',
  formatBibtex: 'foundations',
  formatCitationText: 'foundations',
  formatRis: 'foundations',
  'tokens.css': 'foundations',
  'fonts.css': 'foundations',
  'styles.css': 'foundations',

  MetaCensusArrow: 'brand',
  MetaCensusLockup: 'brand',
  MetaCensusMark: 'brand',
  MetaCensusWordmark: 'brand',
  LogoArrowMorph: 'brand',
  ARROW: 'brand',
  ARROW_SEGMENTS: 'brand',
  ARROW_VIEWBOX: 'brand',
  BARS: 'brand',
  BAR_RECTS: 'brand',
  CAP_RADIUS: 'brand',
  LOCKUP_MARK_BOX: 'brand',
  LOCKUP_VIEWBOX: 'brand',
  MARK_VIEWBOX: 'brand',
  STROKE_WIDTH: 'brand',
  WORDMARK_VIEWBOX: 'brand',
  barAt: 'brand',
  'marks/arrow.svg': 'brand',
  'marks/favicon.svg': 'brand',
  'marks/mark.svg': 'brand',
  'marks/wordmark-lockup.svg': 'brand',
  'marks/wordmark.svg': 'brand',
  OrganizationJsonLd: 'brand',
  AudienceIcon: 'brand',
  AUDIENCES: 'brand',
  AUDIENCE_LABELS: 'brand',
  ContributorFlavorKey: 'brand',
  'organization/advisoryBoard': 'brand',
  'organization/cofounders': 'brand',
  'organization/contributors': 'brand',
  'organization/humansTxt': 'brand',
  'organization/organization': 'brand',
  'organization/organizationJsonLd': 'brand',
  'organization/organizationJsonLdScript': 'brand',
  'site-links/FOOTER_COLUMNS': 'brand',
  'site-links/HEADER_LINKS': 'brand',
  'site-links/JOIN_PATH': 'brand',
  'site-links/LEGAL_PATH': 'brand',
  'site-links/SECTION_LINKS': 'brand',
  'site-links/TEXT_LICENCE': 'brand',

  Button: 'controls',
  Checkbox: 'controls',
  Field: 'controls',
  FieldError: 'controls',
  Input: 'controls',
  Label: 'controls',
  RadioGroup: 'controls',
  Select: 'controls',
  Textarea: 'controls',
  IconButton: 'controls',
  SearchInput: 'controls',
  SegmentedControl: 'controls',
  Tooltip: 'controls',

  Chip: 'surfaces',
  DisclosureCard: 'surfaces',
  Dialog: 'surfaces',
  Drawer: 'surfaces',
  Menu: 'surfaces',
  Popover: 'surfaces',

  Notice: 'feedback',
  LoadingState: 'feedback',
  EmptyState: 'feedback',
  ErrorState: 'feedback',
  NotFound: 'feedback',

  Footer: 'navigation',
  Header: 'navigation',
  Nav: 'navigation',
  PageHeader: 'navigation',
  Rail: 'navigation',
  SectionShell: 'navigation',
  SiteFooter: 'navigation',
  SiteHeader: 'navigation',
  DisplayChoices: 'navigation',
  DisplayControls: 'navigation',
  displayScript: 'navigation',
  useStill: 'navigation',
  useTheme: 'navigation',
  CiteThisPage: 'navigation',
  SplitView: 'navigation',

  DescriptionList: 'records',
  Checklist: 'records',
  TextDiff: 'records',
  ListDiff: 'records',
  DataTable: 'records',
  ContributorCard: 'records',
  scaleBand: 'records',
  scaleLinear: 'records',
  scaleLog: 'records',
  scaleTime: 'records',

  'pdf/PdfPage': 'evidence',
  'pdf/PdfReader': 'evidence',
  'pdf/configurePdf': 'evidence',
  'pdf/quadFromRect': 'evidence',
  'pdf/quadsFromFractions': 'evidence',
  'pdf.css': 'evidence',
}
