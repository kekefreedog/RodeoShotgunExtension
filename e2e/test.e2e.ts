import { browser, expect } from '@wdio/globals'

describe('ShotGridRodeoFx Extension', () => {
  let id: string
  let tab: WebdriverIO.BrowsingContext

  before(async () => {
    id = await browser.installExtension('./public')

    // Match the manifest without contacting ShotGrid or requiring an account.
    const url = 'https://test.shotgrid.autodesk.com/'
    const page = await browser.mock(url)
    page.respond(`<!doctype html>
      <body class="sg_dark_theme">
        <div class="sgw_review_app_related_versions_menus_wrapper">
          <div class="quick_filter_input_container"><input></div>
        </div>
        <div class="sgw_review_app_related_versions_top_pane"></div>
      </body>`, {
      headers: { 'Content-Type': 'text/html' },
      fetchResponse: false
    })
    tab = await browser.url(url)
  })

  it('loads the theme stylesheet and review player button', async () => {
    await expect(tab.$('body')).toHaveElementClass('rdo-dark-enhanced')
    const color = await tab.execute(() => getComputedStyle(document.body).getPropertyValue('--sg_BODY_BACKGROUND_COLOR'))
    expect(color.trim()).toBe('#0f0f0f')
    await expect(tab.$('.rdo-btn-a')).toHaveText('No QC Versions')
  })

  // Firefox disallows direct WebDriver navigation to moz-extension URLs.
  if (browser.capabilities.browserName === 'chrome') {
    it('applies popup changes to an open page and remembers them', async () => {
      const popup = await browser.newWindow(`chrome-extension://${id}/popup/index.html`, { type: 'tab' })
      if (!('$' in popup)) throw new Error('Extension tests require WebDriver BiDi')
      await expect(popup.$('.popup-name')).toHaveText('Shotgun Rodeo FX')
      expect(await popup.execute(() => document.title)).toBe('Shotgun Rodeo FX')
      await popup.$('[aria-label="Disable Darkest Mode"]').click()
      await expect(tab.$('body')).not.toHaveElementClass('rdo-dark-enhanced')

      await popup.refresh()
      await expect(popup.$('[aria-label="Enable Darkest Mode"]')).toHaveAttribute('aria-checked', 'false')
    })
  }
})
