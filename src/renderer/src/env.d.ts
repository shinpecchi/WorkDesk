import type { WorkdeskApi } from '../../shared/api'

declare global {
  interface Window {
    workdesk: WorkdeskApi
  }
}
