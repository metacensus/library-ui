import { feature, noSearch } from '../../feature'
import People from './components/People'

export const peopleRoute = feature({ component: People, search: noSearch })
