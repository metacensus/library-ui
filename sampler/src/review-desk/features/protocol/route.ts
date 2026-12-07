import { feature, noSearch } from '../../feature'
import Protocol from './components/Protocol'

export const protocolRoute = feature({
  component: Protocol,
  search: noSearch,
})
