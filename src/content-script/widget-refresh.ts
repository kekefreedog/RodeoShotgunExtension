// Runs in the page so it can use ShotGrid's own widget registry. Keep this
// entry independent of the extension's storage, messaging and other features.
interface Widget {
  reload_all_entities?(): void
  get_parent?(): {
    zoom_child_widget?: Widget
    return_from_zoom?(): void
    zoom_to_full_screen?(): void
  }
}

interface ShotGridPage {
  SG?: { globals?: { site_urn?: string }; Widget?: { get_instance_by_id(id: number): Widget | undefined } }
  wrappedJSObject?: ShotGridPage
}

(() => {
  const overlay = '.sgw_canvas_wrapper_fullsize'
  const closeSelector = `${overlay} > .header > .close_button`
  const page = window as ShotGridPage

  document.addEventListener('rdo-view-site', () => {
    const site = (page.SG ?? page.wrappedJSObject?.SG)?.globals?.site_urn
    if (typeof site === 'string' && site) document.documentElement.setAttribute('data-rdo-view-site', site)
  })

  function instance(element: Element | null): Widget | undefined {
    const id = element?.id.match(/^sgw_(\d+)_/)
    if (!id) return
    // Firefox before 128 runs this script in the isolated world.
    const sg = page.SG ?? page.wrappedJSObject?.SG
    return sg?.Widget?.get_instance_by_id?.(Number(id[1]))
  }

  function refreshAction(wrapper: Element): (() => void) | undefined {
    // Zoom creates its own child. The dashboard's refresh button targets
    // the original child, which is hidden behind the full-screen widget.
    const root = wrapper.querySelector(':scope > .zoom_body > [id]')
    if (!root) return
    const child = instance(root)
    if (typeof child?.reload_all_entities === 'function') return child.reload_all_entities.bind(child)

    const mode = instance(root.querySelector('.sgw_entity_query_mode[id]'))
    if (typeof mode?.reload_all_entities === 'function') return mode.reload_all_entities.bind(mode)

    // Charts and other non-query widgets only support rebuilding the view.
    // Use the owning wrapper's lifecycle and keep the same widget maximized.
    const owner = child?.get_parent?.()
    if (!owner || owner.zoom_child_widget !== child || !owner.return_from_zoom || !owner.zoom_to_full_screen) return
    return () => {
      owner.return_from_zoom?.()
      owner.zoom_to_full_screen?.()
    }
  }

  function install(close: Element): void {
    const header = close.parentElement
    const wrapper = header?.parentElement
    if (!header || !wrapper || header.querySelector('.refresh_button, .rdo-widget-refresh')) return
    if (!refreshAction(wrapper)) return

    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'rdo-widget-refresh'
    button.title = 'Refresh widget'
    button.setAttribute('aria-label', button.title)
    button.addEventListener('click', event => {
      event.stopPropagation()
      // Resolve again in case ShotGrid has replaced the displayed grid.
      refreshAction(wrapper)?.()
    })
    close.before(button)
  }

  // The overlay can arrive all at once or receive its grid after the header.
  const widgets = new MutationObserver(records => {
    for (const { addedNodes } of records) {
      for (const node of addedNodes) {
        if (!(node instanceof Element) || !node.isConnected) continue
        if (node.matches(closeSelector)) install(node)
        else if (node.matches(`${overlay} > .zoom_body, ${overlay} > .zoom_body > [id]`)) {
          const close = node.closest(overlay)?.querySelector(':scope > .header > .close_button')
          if (close) install(close)
        } else if (node.childElementCount) {
          node.querySelectorAll(closeSelector).forEach(install)
        }
      }
    }
  })

  // Read the flag on startup as well as on changes, in either script load order.
  const flag = 'data-rdo-widget-refresh'
  function syncSetting(): void {
    if (document.documentElement.hasAttribute(flag)) {
      widgets.observe(document.body, { childList: true, subtree: true })
      document.querySelectorAll(closeSelector).forEach(install)
    } else {
      widgets.disconnect()
      document.querySelectorAll(`${overlay} > .header > .rdo-widget-refresh`).forEach(button => button.remove())
    }
  }
  new MutationObserver(syncSetting).observe(document.documentElement, { attributeFilter: [flag] })
  syncSetting()
})()
