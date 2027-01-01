import { parseView, VIEW_KEY, type ViewReply, type ViewRequest } from '../../shared/view-layout'

// Only the site identifier crosses worlds. The page never receives an extension
// message or a library item through the DOM.
export function currentSite(): string | null {
  const root = document.documentElement
  root.removeAttribute('data-rdo-view-site')
  document.dispatchEvent(new Event('rdo-view-site'))
  const site = root.getAttribute('data-rdo-view-site')
  root.removeAttribute('data-rdo-view-site')
  return site
}

export class ViewSlot {
  private last?: { previous: string | null; staged: string }

  handle(request: ViewRequest, storage: Storage, site: string | null): ViewReply {
    const current = storage.getItem(VIEW_KEY)
    if (request.action === 'status') {
      return { undo: !!this.last && this.last.staged === current, hasCopy: !!current, site: site || undefined }
    }
    if (request.action === 'read') return { json: current }

    if (request.action === 'undo') {
      if (!this.last || this.last.staged !== current)
        throw new Error('The copied view changed. Nothing was restored.')
      const { previous } = this.last
      if (previous === null) storage.removeItem(VIEW_KEY)
      else storage.setItem(VIEW_KEY, previous)
      this.last = undefined
      if (storage.getItem(VIEW_KEY) !== previous) throw new Error('Could not verify the restored copy.')
      return { undo: false }
    }

    if (request.action !== 'stage') throw new Error('Unknown view action.')
    if (current !== request.expected) throw new Error('The copied view changed. Please load again.')
    const view = parseView(request.json)
    const destination = site || (current && parseView(current).site_urn)
    if (!destination) throw new Error('Use Copy View on the destination site once, then retry.')
    if (view.site_urn !== destination) throw new Error('This view belongs to another ShotGrid site.')
    const staged = JSON.stringify({ ...view, date: Date.now() })
    if (storage.getItem(VIEW_KEY) !== current) throw new Error('The copied view changed. Please load again.')
    storage.setItem(VIEW_KEY, staged)
    if (storage.getItem(VIEW_KEY) !== staged) throw new Error('Could not verify the staged copy.')
    this.last = { previous: current, staged }
    return { undo: true }
  }
}
