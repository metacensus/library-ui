import { feature, noSearch } from '../../feature'
import Audit from './components/Audit'

export const auditRoute = feature({ component: Audit, search: noSearch })
