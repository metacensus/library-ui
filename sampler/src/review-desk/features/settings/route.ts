import { feature, noSearch } from '../../feature'
import Settings from './components/Settings'

export const settingsRoute = feature({
  component: Settings,
  search: noSearch,
})
