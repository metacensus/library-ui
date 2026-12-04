import { useEffect, useState } from 'react'
import {
  DisplayChoices,
  LoadingState,
  Menu,
  NotFound,
  Popover,
  Rail,
  SectionShell,
  Header,
  SiteFooter,
  ToastProvider,
} from '@metacensus/library-ui'
import { organization } from '@metacensus/library-ui/organization'
import { configurePdf } from '@metacensus/library-ui/pdf'
import People from './People'
import { fetchSample, type Sample } from './sample'
import Settings from './Settings'
import Survey from './Survey'
import Surveys, { FILTERS, type Filter } from './Surveys'
import './app.css'

configurePdf({ assets: '/pdf-assets/' })

const SECTIONS = ['Surveys', 'People', 'Settings']

/** The screen's path, from the hash: `#/surveys/s-12` is surveys, s-12. A hash
 *  that is no path, `#s-12-note`, is a link within the screen: it keeps it. */
function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, '').split('/')
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const changed = () => {
      if (!/^#[^/]/.test(location.hash)) setRoute(read())
    }
    addEventListener('hashchange', changed)
    return () => removeEventListener('hashchange', changed)
  }, [])
  return route
}

export default function App() {
  const [section, id = '', ...rest] = useRoute()
  const [sample, setSample] = useState<Sample>()
  const [pageSize, setPageSize] = useState(25)
  useEffect(() => {
    fetchSample().then(setSample)
  }, [])

  const here = section || 'surveys'
  const found = rest.length === 0

  function screen() {
    if (here === 'surveys' && found) {
      if (Object.hasOwn(FILTERS, id)) {
        return (
          <Surveys
            sample={sample}
            setSample={setSample}
            filter={id as Filter}
            pageSize={pageSize}
            setPageSize={setPageSize}
          />
        )
      }
      if (!sample) return <LoadingState />
      const survey = sample.surveys.find((s) => s.id === id)
      if (survey) return <Survey survey={survey} people={sample.people} />
    }
    if (here === 'people' && found && !id) {
      return <People people={sample?.people} />
    }
    if (here === 'settings' && found && !id) {
      return (
        <Settings
          me={sample?.people[0]}
          pageSize={pageSize}
          setPageSize={setPageSize}
        />
      )
    }
    return (
      <NotFound
        homeHref="#/surveys"
        homeLabel="Go to Surveys"
        title="Screen not found"
      >
        Survey desk has no screen at this address.
      </NotFound>
    )
  }

  return (
    <ToastProvider>
      <Header
        homeHref="#/surveys"
        nav={<span className="sampler-title">Survey desk</span>}
        actions={
          <>
            <Popover trigger="Help" variant="text" className="app-help">
              <p>
                Survey desk is a sample app. It composes the library's
                components as a MetaCensus app does, and its surveys and people
                are generated: nothing here is saved or sent.
              </p>
              <a href="/">Back to the sampler</a>
            </Popover>
            <Menu
              trigger="Account"
              variant="secondary"
              align="end"
              items={[
                { id: 'settings', label: 'Settings' },
                { id: 'sign-out', label: 'Sign out', disabled: true },
              ]}
              onAction={() => {
                location.hash = '#/settings'
              }}
            />
          </>
        }
      />
      <SectionShell
        label={SECTIONS.find((s) => s.toLowerCase() === here)}
        links={
          here === 'surveys'
            ? Object.entries(FILTERS).map(([filter, label]) => ({
                href: filter ? `#/surveys/${filter}` : '#/surveys',
                label,
                current: filter === id,
              }))
            : undefined
        }
        rail={
          <Rail
            sections={SECTIONS.map((label) => ({
              href: `#/${label.toLowerCase()}`,
              label,
              current: label.toLowerCase() === here,
            }))}
            footer={<DisplayChoices />}
          />
        }
      >
        {screen()}
      </SectionShell>
      <SiteFooter origin={organization.url} />
    </ToastProvider>
  )
}
