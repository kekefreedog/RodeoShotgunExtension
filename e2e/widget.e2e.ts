import { browser, expect } from '@wdio/globals'

describe('Dashboard widget refresh', () => {
  let id: string

  before(async () => {
    id = await browser.installExtension('./public')
    const page = await browser.mock('https://test.shotgrid.autodesk.com/*')
    page.respond(`<!doctype html>
      <style>
        body { background:#292929; color:#ccc; font:16px Arial; }
        .header { position:relative; background:#161616; height:25px; }
        .title { padding-left:8px; line-height:25px; font-weight:bold; }
        .close_button { position:absolute; top:5px; right:4px; width:16px; height:16px; }
      </style>
      <body class="sg_dark_theme">
        <div class="sg_page">
          <div class="sgw_canvas_wrapper">
            <div class="title">My Projects</div>
            <button class="refresh_button" onclick="this.textContent='Reloaded'">Refresh</button>
            <button class="zoom_button" onclick="openWidget(21)">Zoom</button>
          </div>
          <template>
            <div class="sgw_canvas_wrapper_fullsize">
              <div class="header">
                <div class="title">My Projects</div>
                <div class="zoom_widget_close close_button">&#8601;</div>
              </div>
              <div class="zoom_body">
                <div class="sgw_entity_query_entity_query_page">
                  <input value="Active"><select><option>All</option><option>Filter 3</option></select>
                  <output>Original</output>
                </div>
              </div>
            </div>
          </template>
        </div>
        <script>
          const widgets = new Map()
          window.SG = { Widget: { get_instance_by_id: id => widgets.get(id) } }
          function openWidget(id) {
            const view = document.querySelector('template').content.firstElementChild.cloneNode(true)
            const grid = view.querySelector('.zoom_body > div')
            grid.id = 'sgw_' + id + '_child'
            view.querySelector('.close_button').onclick = () => view.remove()
            let requests = 0
            widgets.set(id, {
              reload_all_entities() {
                grid.querySelector('output').textContent = id + ' request ' + (++requests)
              }
            })
            document.querySelector('.sg_page').append(view)
          }
          if (location.hash === '#chart') {
            const chart = { get_parent: () => owner }
            const owner = {
              zoom_child_widget: chart,
              return_from_zoom() { document.querySelector('.sgw_canvas_wrapper_fullsize').remove() },
              zoom_to_full_screen() { openWidget(32) }
            }
            openWidget(31)
            widgets.set(31, chart)
          } else {
            openWidget(12)
          }
        </script>
      </body>`, { headers: { 'Content-Type': 'text/html' }, fetchResponse: false })
  })

  it('reloads only the displayed query, including after reopening a same-title widget', async () => {
    const tab = await browser.url('https://test.shotgrid.autodesk.com/page/123')
    const refresh = '.rdo-widget-refresh'
    await expect(tab.$$(refresh)).toBeElementsArrayOfSize(1)
    await expect(tab.$('.sgw_canvas_wrapper ' + refresh)).not.toExist()
    await tab.$('.zoom_button').click()
    await expect(tab.$$(refresh)).toBeElementsArrayOfSize(2)
    const current = '.sgw_canvas_wrapper_fullsize:last-child '
    const button = tab.$(current + refresh)
    await expect(button).toHaveAttribute('aria-label', 'Refresh widget')
    const bounds = await tab.execute(() => {
      const close = document.querySelector('.sgw_canvas_wrapper_fullsize:last-child .close_button')!
      const rect = close.previousElementSibling!.getBoundingClientRect()
      return { width: rect.width, gap: close.getBoundingClientRect().left - rect.right }
    })
    expect(bounds.width).toBe(24)
    expect(bounds.gap).toBeGreaterThanOrEqual(0)
    await tab.$('#sgw_21_child input').setValue('xii')
    await tab.$('#sgw_21_child select').selectByVisibleText('Filter 3')
    await button.click()
    await expect(tab.$('#sgw_21_child output')).toHaveText('21 request 1')
    await expect(tab.$('#sgw_21_child input')).toHaveValue('xii')
    await expect(tab.$('#sgw_21_child select')).toHaveValue('Filter 3')
    await expect(tab.$('#sgw_12_child output')).toHaveText('Original')
    await expect(tab.$('.refresh_button')).toHaveText('Refresh')
    await tab.$(current + '.close_button').click()
    await expect(tab.$$(refresh)).toBeElementsArrayOfSize(1)
    await tab.$('.zoom_button').click()
    await tab.$(current + refresh).click()
    await expect(tab.$('#sgw_21_child output')).toHaveText('21 request 1')
    await expect(tab.$$(refresh)).toBeElementsArrayOfSize(2)
  })

  it('resolves a replacement query mode when ShotGrid keeps the same header', async () => {
    const tab = await browser.url('https://test.shotgrid.autodesk.com/page/125')
    await expect(tab.$('.rdo-widget-refresh')).toExist()
    await tab.$('.zoom_button').click()
    await tab.execute(() => {
      const replacement = document.getElementById('sgw_21_child')!
      replacement.className = 'sgw_entity_query_mode'
      const container = document.createElement('div')
      container.id = 'sgw_33_child'
      container.append(replacement)
      document.querySelectorAll('.sgw_canvas_wrapper_fullsize')[1].remove()
      document.getElementById('sgw_12_child')!.replaceWith(container)
    })
    await expect(tab.$$('.rdo-widget-refresh')).toBeElementsArrayOfSize(1)
    await tab.$('.rdo-widget-refresh').click()
    await expect(tab.$('#sgw_21_child output')).toHaveText('21 request 1')
  })

  it('uses the owner of a non-query widget and avoids duplicating native controls', async () => {
    const tab = await browser.url('https://test.shotgrid.autodesk.com/page/124#chart')
    await tab.$('.rdo-widget-refresh').click()
    await expect(tab.$('#sgw_31_child')).not.toExist()
    await expect(tab.$('#sgw_32_child')).toBeDisplayed()
    await expect(tab.$$('.rdo-widget-refresh')).toBeElementsArrayOfSize(1)

    await tab.execute(() => {
      const header = document.querySelector('.sgw_canvas_wrapper_fullsize .header')!
      const native = document.createElement('div')
      native.className = 'refresh_button'
      header.replaceChildren(native, header.querySelector('.close_button')!)
    })
    await expect(tab.$('.header .refresh_button')).toExist()
    await expect(tab.$('.rdo-widget-refresh')).not.toExist()
  })

  if (browser.capabilities.browserName === 'chrome') {
    it('toggles refresh on open and newly maximized widgets without affecting native refresh', async () => {
      const tab = await browser.url('https://test.shotgrid.autodesk.com/page/126')
      await expect(tab.$('.rdo-widget-refresh')).toExist()
      const popup = await browser.newWindow(`chrome-extension://${id}/popup/index.html`, { type: 'tab' })
      if (!('$' in popup)) throw new Error('Extension tests require WebDriver BiDi')
      await popup.$('[aria-label="Disable Full-Screen Widget Refresh"]').click()
      await expect(tab.$('.rdo-widget-refresh')).not.toExist()
      await tab.$('.zoom_button').click()
      await expect(tab.$$('.sgw_canvas_wrapper_fullsize')).toBeElementsArrayOfSize(2)
      await expect(tab.$('.rdo-widget-refresh')).not.toExist()
      await tab.$('.refresh_button').click()
      await expect(tab.$('.refresh_button')).toHaveText('Reloaded')
      await popup.refresh()
      await popup.$('[aria-label="Enable Full-Screen Widget Refresh"]').click()
      await expect(tab.$$('.rdo-widget-refresh')).toBeElementsArrayOfSize(2)
      await tab.$('.sgw_canvas_wrapper_fullsize:last-child .rdo-widget-refresh').click()
      await expect(tab.$('#sgw_21_child output')).toHaveText('21 request 1')
    })
  }
})
