import { useState } from 'react'
import {
  CloseIcon,
  Header,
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

export function RoutedPageHeader() {
  const { linkProps } = useRouter()
  return (
    <PageHeader
      level={2}
      title="Severe toxicity by genotype"
      breadcrumb={[
        { href: '?to=studies', label: 'Studies' },
        { href: '?to=tasks', label: 'Tasks' },
      ].map((crumb) => ({ ...crumb, linkProps: linkProps(crumb.href) }))}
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
        start={<h3 className="drawer-title">Responses</h3>}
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
