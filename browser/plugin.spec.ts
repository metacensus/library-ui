import { expect, test } from '@playwright/test'
import type { ElementType } from 'react'
import type { PluginHost } from '@metacensus/library-ui/plugin'

/** A fixture host mounts a fixture plugin under `/reports`, on its own memory
 *  history, inside its own QueryClientProvider. */
const mountFixture = (page: import('@playwright/test').Page, at: string) =>
  page.evaluate((at) => {
    const { plugin, query, router, h, mount } = window.harness
    interface Clients {
      greet: (name: string) => string
    }
    const root = plugin.createPluginRoot<Clients>()
    const Home = () => {
      const host = plugin.usePluginHost<Clients>()
      const greeting = query.useQuery({
        queryKey: ['greeting'],
        queryFn: () => host.clients.greet(host.identity.login),
      })
      return h(
        'div',
        null,
        h('p', { id: 'greeting' }, greeting.data ?? 'loading'),
        h(
          router.Link as ElementType,
          { to: '/items/$id', params: { id: '9' } },
          'Open item 9',
        ),
      )
    }
    const index = router.createRoute({
      getParentRoute: () => root,
      path: '/',
      component: Home,
    })
    const item = router.createRoute({
      getParentRoute: () => root,
      path: '/items/$id',
      component: () => {
        const { host } = router.useRouteContext({ strict: false }) as {
          host: PluginHost<Clients>
        }
        const { id } = router.useParams({ strict: false }) as { id: string }
        return h(
          'p',
          { id: 'item' },
          `item ${id}, ${host.identity.canWrite ? 'writable' : 'read-only'}`,
        )
      },
    })
    const routes = root.addChildren([index, item])

    const history = router.createMemoryHistory({ initialEntries: [at] })
    window.calls = [[history]]
    const element = plugin.mountPlugin(
      { routes },
      {
        host: {
          clients: { greet: (name: string) => `Hello, ${name}` },
          identity: { login: 'ada', canWrite: false },
        },
        path: '/reports',
        history,
      },
    )
    return mount(
      h(
        query.QueryClientProvider,
        { client: new query.QueryClient() },
        h('main', null, h('h1', null, 'Host'), element),
      ),
    )
  }, at)

const location = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      (window.calls[0]![0] as { location: { pathname: string } }).location
        .pathname,
  )

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('the plugin renders under the host path and reads a host client through PluginHost', async ({
  page,
}) => {
  await mountFixture(page, '/reports')
  await expect(page.getByRole('heading', { name: 'Host' })).toBeVisible()
  await expect(page.locator('#greeting')).toHaveText('Hello, ada')
})

test('a plugin link moves the host history, and a route reads the host from its context', async ({
  page,
}) => {
  await mountFixture(page, '/reports')
  await page.getByRole('link', { name: 'Open item 9' }).click()
  await expect(page.locator('#item')).toHaveText('item 9, read-only')
  expect(await location(page)).toBe('/reports/items/9')
})

test('a deep path under the host path opens that plugin route', async ({
  page,
}) => {
  await mountFixture(page, '/reports/items/3')
  await expect(page.locator('#item')).toHaveText('item 3, read-only')
})
