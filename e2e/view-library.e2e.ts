import { browser, expect } from '@wdio/globals'
import { appendFileSync, cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { VIEW_KEY } from '../src/shared/view-layout.js'

describe('ShotGrid view handoff', () => {
  let id: string
  let page: WebdriverIO.BrowsingContext
  let temporary: string | undefined

  before(async () => {
    if (browser.capabilities.browserName === 'firefox') {
      // Firefox disallows WebDriver navigation to moz-extension URLs. Ask a
      // disposable test build to exercise the popup in an inactive tab.
      temporary = mkdtempSync(join(tmpdir(), 'rodeo-view-test-'))
      cpSync('./public', temporary, { recursive: true })
      appendFileSync(join(temporary, 'background/background.js'), `
        ;browser.runtime.onMessage.addListener(message => {
          if (message === 'test-copy') browser.tabs.create({ active: false, url: browser.runtime.getURL('popup/index.html') })
        })
      `)
      appendFileSync(join(temporary, 'contentScript/index.js'), `
        ;if (location.hostname === 'test.shotgrid.autodesk.com') {
          document.addEventListener('test-copy', () => browser.runtime.sendMessage('test-copy'), { once: true })
        }
      `)
      // Run the clicks inside the test popup, without granting WebDriver
      // privileged Firefox access. Reload once to verify extension persistence.
      appendFileSync(join(temporary, 'popup/popup.js'), `
        ;const testObserver = new MutationObserver(() => {
          const loaded = sessionStorage.saved === 'yes'
          const button = document.querySelector('.open-library') ||
            document.querySelector(loaded ? '.view-card-body, .view-buttons .primary' : '.save-copy')
          if (button && !button.matches(':disabled') && !button.dataset.pressed) {
            button.dataset.pressed = 'true'
            button.click()
          }
          if (!loaded && document.querySelector('.view-card')) {
            testObserver.disconnect()
            sessionStorage.saved = 'yes'
            location.reload()
          }
        })
        testObserver.observe(document.body, { childList: true, subtree: true, attributes: true })
      `)
    }
    id = await browser.installExtension(temporary ?? './public')
    const url = 'https://test.shotgrid.autodesk.com/page/111'
    const mock = await browser.mock(url)
    mock.respond(`<!doctype html><body class="sg_dark_theme">
      <script>window.SG = {globals: {site_urn: 'urn:studio'}}; localStorage.other = 'preserve'</script>
      <button onclick="this.textContent='Pasted'">Paste View</button>
      <button onclick="this.textContent='Saved'">Save</button>
    </body>`, { headers: { 'Content-Type': 'text/html' }, fetchResponse: false })
    page = await browser.url(url)
    await expect(page.$('body')).toHaveElementClass('rdo-dark-enhanced')
  })

  it('reads the current site even before the first copy', async () => {
    expect(await page.execute(() => {
      document.dispatchEvent(new Event('rdo-view-site'))
      const site = document.documentElement.getAttribute('data-rdo-view-site')
      document.documentElement.removeAttribute('data-rdo-view-site')
      return site
    })).toBe('urn:studio')
  })

  after(async () => {
    if (id) await browser.uninstallExtension(id)
    if (temporary) rmSync(temporary, { recursive: true, force: true })
  })

  it('saves, reloads and stages in the active ShotGrid tab without invoking Paste or Save', async () => {
    const json = JSON.stringify({ site_urn: 'urn:studio', layout_name: 'Daily', date: 1, widget_spec: { type: 'Grid' } })
    await page.execute((key, value) => localStorage.setItem(key, value), VIEW_KEY, json)
    let undo: (() => Promise<void>) | undefined
    if (temporary) {
      await page.execute(() => document.dispatchEvent(new Event('test-copy')))
      await browser.waitUntil(() => page.execute(key => JSON.parse(localStorage.getItem(key)!).date > 1, VIEW_KEY))
    } else {
      const handle = await browser.getWindowHandle()
      const popup = await browser.newWindow(`chrome-extension://${id}/popup/index.html`, { type: 'tab' })
      if (!('$' in popup)) throw new Error('Extension tests require WebDriver BiDi')
      await browser.switchToWindow(handle)
      await popup.refresh()
      const press = async (selector: string) => {
        await expect(popup.$(selector)).toBeEnabled()
        await popup.execute(css => document.querySelector<HTMLButtonElement>(css)!.click(), selector)
      }
      await press('.open-library')
      await press('.save-copy')
      await expect(popup.$('.view-library [role=status]')).toHaveText(expect.stringContaining('Saved “Daily”'))
      await popup.refresh()
      await press('.open-library')
      await expect(popup.$('.view-card strong')).toHaveText('Daily')
      await press('.view-card-body')
      await page.execute(key => localStorage.removeItem(key), VIEW_KEY)
      await browser.switchToWindow(handle)
      await press('.view-buttons .primary')
      await expect(popup.$('.view-library [role=status]')).toHaveText(expect.stringContaining('Ready to paste'))
      undo = async () => {
        await press('.view-feedback .text-btn')
        await expect(popup.$('.view-library [role=status]')).toHaveText('Restored the previous copy.')
        expect(await page.execute(key => localStorage.getItem(key), VIEW_KEY)).toBeNull()

        // A separate importer tab must use the original destination even after
        // the popup disappears. Previewing a file alone leaves storage intact.
        await press('[aria-label="Back to saved pages"]')
        await press('[aria-label="Back to settings"]')
        await press('.view-home button:nth-of-type(2)')
        const importer = await browser.waitUntil(async () =>
          (await browser.browsingContexts()).find(tab => tab.url.includes('/popup/index.html#import=')))
        await expect(importer.$('.view-import')).toExist()
        await importer.execute(data => {
          const files = new DataTransfer()
          files.items.add(new File([data], 'weekly.json', { type: 'application/json' }))
          const input = document.querySelector<HTMLInputElement>('input[type=file]')!
          input.files = files.files
          input.dispatchEvent(new Event('change', { bubbles: true }))
        }, json.replace('Daily', 'Weekly'))
        await expect(importer.$('h2')).toHaveText('Weekly')
        expect(await page.execute(key => localStorage.getItem(key), VIEW_KEY)).toBeNull()
        await expect(importer.$('.view-buttons .primary')).toBeEnabled()
        await importer.$('.view-buttons .primary').click()
        await expect(importer.$('[role=status]')).toHaveText(expect.stringContaining('Ready to paste'))
        expect(await page.execute(key => JSON.parse(localStorage.getItem(key)!).layout_name, VIEW_KEY)).toBe('Weekly')
        await importer.$('.view-feedback .text-btn').click()
        await expect(importer.$('[role=status]')).toHaveText('Restored the previous copy.')
      }
    }
    const staged = await page.execute(key => JSON.parse(localStorage.getItem(key)!), VIEW_KEY)
    expect(staged.date).toBeGreaterThan(1)
    expect({ ...staged, date: 1 }).toEqual(JSON.parse(json))
    await undo?.()
    expect(await page.execute(() => localStorage.other)).toBe('preserve')
    expect(await page.execute(() => Array.from(document.querySelectorAll('button'), node => node.textContent))).toEqual(['Paste View', 'Save'])
  })
})
