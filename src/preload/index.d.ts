import type { Api } from '../shared/api'
import type { AppEvent } from '../shared/types'

declare global {
  interface Window {
    api: Api
    events: {
      on(cb: (ev: AppEvent) => void): () => void
      onPopupChanged(cb: () => void): () => void
    }
  }
}
