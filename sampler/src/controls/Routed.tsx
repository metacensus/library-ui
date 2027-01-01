import { useState, type ReactNode } from 'react'
import {
  Button,
  Chip,
  CloseIcon,
  CodeGlyph,
  FundingGlyph,
  ResearchGlyph,
  ToolIcon,
  Header,
  HoverRail,
  IconButton,
  Nav,
  NotFound,
  PageHeader,
  Rail,
  Tabs,
  type LinkProps,
} from '@metacensus/library-ui'

/** A client router's stand-in. A plain click on a link it hands props to
 *  pushes the href with no document load, as a router's `useLinkProps` does;
 *  a modified click is the browser's. `at` is the href it last pushed. */
function useRouter() {
  const [at, setAt] = useState<string>()
  const linkProps = (href: string): LinkProps => ({
    onClick(event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return
      event.preventDefault()
      history.pushState(null, '', href)
      setAt(href)
    },
  })
  return { at, linkProps }
}

const PAGES = [
  { href: '?to=research', label: 'Research' },
  { href: '?to=blog', label: 'Blog' },
  { href: '?to=about', label: 'About' },
]

export function RoutedNav() {
  const { at, linkProps } = useRouter()
  return (
    <Nav
      links={PAGES.map((page) => ({
        ...page,
        current: at === page.href,
        linkProps: linkProps(page.href),
      }))}
    />
  )
}

export function RoutedHeader() {
  const { linkProps } = useRouter()
  return <Header homeHref="?to=home" homeLinkProps={linkProps('?to=home')} />
}

/** With `deep`, four ancestors, which fold under 36rem; with `sticky`, the
 *  compact copy. */
export function RoutedPageHeader({
  deep,
  sticky,
}: {
  deep?: boolean
  sticky?: boolean
}) {
  const { linkProps } = useRouter()
  const trail = deep
    ? ['Studies', 'Toxicity', 'Genotypes', 'Tasks']
    : ['Studies', 'Tasks']
  return (
    <PageHeader
      level={2}
      title="Severe toxicity by genotype"
      sticky={sticky}
      breadcrumb={trail.map((label) => {
        const href = `?to=${label.toLowerCase()}`
        return { href, label, linkProps: linkProps(href) }
      })}
      status={deep || sticky ? <Chip family="blue">In review</Chip> : undefined}
      description={
        deep || sticky
          ? 'Check each genotype group against the paper, then approve.'
          : undefined
      }
      secondaryActions={
        deep || sticky ? (
          <Button variant="secondary" href="#share">
            Share
          </Button>
        ) : undefined
      }
      action={
        deep || sticky ? <Button href="#approve">Approve</Button> : undefined
      }
    />
  )
}

export function RoutedNotFound() {
  const { linkProps } = useRouter()
  return (
    <NotFound
      level={2}
      homeHref="?to=home"
      homeLinkProps={linkProps('?to=home')}
    />
  )
}

const SECTIONS = [
  { href: '?to=people', label: 'People' },
  { href: '?to=studies', label: 'Studies' },
  { href: '?to=datasets', label: 'Datasets' },
]

export function RoutedRail() {
  const { at, linkProps } = useRouter()
  return (
    <Rail
      sections={SECTIONS.map((section) => ({
        ...section,
        current: at === section.href,
        linkProps: linkProps(section.href),
      }))}
    />
  )
}

const ICONED = [
  { label: 'Research', Glyph: ResearchGlyph },
  { label: 'Code', Glyph: CodeGlyph },
  { label: 'Funding', Glyph: FundingGlyph },
]

/** A collapsible Rail, its icons drawn here since an island's props are data. */
export function CollapsibleRail() {
  const { at, linkProps } = useRouter()
  const section = (label: string, icon: ReactNode, count?: number) => {
    const href = `?to=${label.toLowerCase()}`
    return {
      href,
      label,
      icon,
      count,
      countLabel: count === undefined ? undefined : `${count} waiting`,
      current: (at ?? '?to=code') === href,
      linkProps: linkProps(href),
    }
  }
  return (
    <Rail
      collapsible
      sections={ICONED.map(({ label, Glyph }) =>
        section(label, <Glyph />, label === 'Funding' ? 2 : undefined),
      )}
      footerSections={[section('Settings', <ToolIcon />)]}
    />
  )
}

/** A HoverRail, its icons drawn here since an island's props are data. */
export function RoutedHoverRail() {
  const { at, linkProps } = useRouter()
  const section = (label: string, icon: ReactNode) => {
    const href = `?to=${label.toLowerCase()}`
    return {
      href,
      label,
      icon,
      current: (at ?? '?to=code') === href,
      linkProps: linkProps(href),
    }
  }
  return (
    <HoverRail
      sections={ICONED.map(({ label, Glyph }) => section(label, <Glyph />))}
      footerSections={[section('Settings', <ToolIcon />)]}
    />
  )
}

export function RoutedTabs() {
  const { at, linkProps } = useRouter()
  return (
    <Tabs
      label="Study views"
      links={[
        { href: '?to=summary', label: 'Summary' },
        { href: '?to=questions', label: 'Questions' },
        { href: '?to=history', label: 'History' },
      ].map((tab) => ({
        ...tab,
        current: at === tab.href,
        linkProps: linkProps(tab.href),
      }))}
    />
  )
}

const RUNS = [
  {
    value: 'draft',
    label: 'Draft',
    panel: 'The first reading of the estimate.',
    detail: '0.82 (0.7 to 0.9)',
    progress: 0.4,
  },
  {
    value: 'rerun',
    label: 'Rerun',
    panel: 'The estimate, recomputing.',
    detail: 'Computing',
    progress: true as const,
  },
  {
    value: 'final',
    label: 'Final',
    panel: 'The estimate as published.',
    detail: '0.79 (0.7 to 0.88)',
  },
]

/** Panel mode with a value line, a progress line and a checkbox per tab. */
export function ComparedTabs() {
  const [checked, setChecked] = useState<string[]>(['final'])
  return (
    <Tabs
      label="Estimate runs"
      panels={RUNS}
      checked={checked}
      onCheckedChange={setChecked}
    />
  )
}

const ROWS = Array.from({ length: 40 }, (_, i) => `Row ${i + 1}`)

/** A drawer's chrome on the tabs' line, the chosen panel filling the rest of
 *  a fixed height and scrolling itself. */
export function FilledTabs() {
  return (
    <div className="drawer">
      <Tabs
        label="Table views"
        fill
        start={<h3 className="drawer-title sampler-own">Responses</h3>}
        end={<IconButton icon={<CloseIcon />} label="Close" variant="text" />}
        panels={[
          {
            value: 'rows',
            label: 'Rows',
            panel: (
              <ol>
                {ROWS.map((row) => (
                  <li key={row}>{row}</li>
                ))}
              </ol>
            ),
          },
          {
            value: 'columns',
            label: 'Columns',
            panel: 'Each column the table holds, in its order.',
            preview: 'The table’s columns, with their types.',
          },
        ]}
      />
    </div>
  )
}
