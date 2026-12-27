import { browser, expect } from '@wdio/globals'

describe('Playlist note editor', () => {
  let id: string
  let tab: WebdriverIO.BrowsingContext
  let playlist = 42

  before(async () => {
    id = await browser.installExtension('./public')
    const page = await browser.mock('https://test.shotgrid.autodesk.com/*')
    page.respond(`<!doctype html>
      <body class="sg_dark_theme" style="background:#1b1b1b;color:#eee;font:13px Arial">
        <article style="width:265px">
          <div class="commit_status_container sg newflex hbox pstart acenter">
            <div class="status_label">Saved</div>
            <div class="noselect sg_button draft_retry" sg_selector="button:note_retry" hidden>Retry</div>
          </div>
          <div id="editor"></div>
        </article>
        <textarea id="other"></textarea>
      </body>`, { headers: { 'Content-Type': 'text/html' }, fetchResponse: false })
  })

  beforeEach(async () => {
    tab = await browser.url(`https://test.shotgrid.autodesk.com/page/notes_app?playlist_id=${playlist++}#aaa_DEFAULT`)
    await tab.execute(() => {
      const field = document.createElement('textarea')
      field.style.height = '88px'
      field.value = 'Initial note'
      document.querySelector('#editor')!.append(field)
    })
    await expect(tab.$('#editor textarea')).toHaveElementClass('rdo-note-editor')
  })

  it('fits the note plus one line on insertion, typing, wrapping and deletion', async () => {
    const note = tab.$('#editor textarea')
    await expect(tab.$('#other')).not.toHaveElementClass('rdo-note-editor')
    const noteBackground = () => tab.execute(() =>
      getComputedStyle(document.querySelector('#editor textarea')!).backgroundColor
    )
    expect(await noteBackground()).toBe('rgb(60, 60, 60)')

    const visibleLines = () => tab.execute(() => {
      const field = document.querySelector<HTMLTextAreaElement>('#editor textarea')!
      const style = getComputedStyle(field)
      return (field.clientHeight - 2 * parseFloat(style.paddingTop)) / parseFloat(style.lineHeight)
    })
    const expectLines = (count: number) => browser.waitUntil(
      async () => Math.abs(await visibleLines() - count) < 0.1,
      { timeoutMsg: `Expected space for ${count} lines` }
    )
    await expectLines(2)
    const text = 'First line\nSecond line\n'
    await note.setValue(text)
    await expectLines(4)
    expect(await note.getValue()).toBe(text)

    await note.setValue('This sentence wraps onto several lines when the card gets narrower.')
    const wide = await visibleLines()
    await tab.execute(() => { document.querySelector('article')!.style.width = '125px' })
    await browser.waitUntil(async () => await visibleLines() > wide)
    await note.setValue('Short')
    await expectLines(2)

    await tab.execute(() => {
      document.body.classList.remove('sg_dark_theme')
      document.body.style.setProperty('--sg_INPUT_BACKGROUND_COLOR', '#fafafa')
    })
    expect(await noteBackground()).toBe('rgb(250, 250, 250)')
  })

  it('decorates Markdown while preserving the original textarea, text and selection', async () => {
    const note = tab.$('#editor textarea')
    const source = '**warm light**\n---\n# Review\n~~old~~ `v003`'
    await note.setValue(source)
    const preview = tab.$('.rdo-note-preview')
    await expect(preview).toHaveAttribute('aria-hidden', 'true')
    expect(await preview.getProperty('textContent')).toBe(source)
    expect(await note.getValue()).toBe(source)
    await expect(tab.$('.rdo-md-bold')).toHaveText('warm light')
    await expect(tab.$('.rdo-md-rule')).toHaveText('---')
    await expect(tab.$('.rdo-md-heading')).toHaveText('# Review')
    await expect(tab.$('.rdo-md-strike')).toHaveText('old')
    await expect(tab.$('.rdo-md-code')).toHaveText('`v003`')

    await tab.execute(() => { document.querySelector('article')!.style.width = '108px' })
    await browser.waitUntil(() => tab.execute(() => {
      const field = document.querySelector('textarea')!
      const rect = field.getBoundingClientRect()
      const layer = document.querySelector('.rdo-note-preview')!.getBoundingClientRect()
      return rect.width === layer.width && rect.height === layer.height &&
        rect.x === layer.x && rect.y === layer.y &&
        document.elementFromPoint(rect.x + 10, rect.y + 10) === field
    }))
    await tab.execute(() => {
      const field = document.querySelector('textarea')!
      field.focus()
      field.setSelectionRange(2, 6)
    })
    await browser.keys('soft')
    expect(await note.getValue()).toBe(source.replace('warm', 'soft'))
    await expect(tab.$('.rdo-md-bold')).toHaveText('soft light')
    expect(await note.getProperty('selectionStart')).toBe(6)
    await note.setValue('Plain note')
    await expect(preview).not.toExist()
  })

  it('handles replacement drafts and keeps literal markup inert', async () => {
    await tab.$('#editor textarea').setValue('**First draft**')
    await expect(tab.$('.rdo-note-preview')).toExist()
    const source = '__New draft__\n`**literal**`\n<img src=x>\nSQ__010__v01'
    await tab.execute(value => {
      const replacement = document.createElement('textarea')
      replacement.value = value
      document.querySelector('#editor textarea')!.replaceWith(replacement)
    }, source)
    await expect(tab.$$('.rdo-md-bold')).toBeElementsArrayOfSize(1)
    await expect(tab.$('.rdo-md-bold')).toHaveText('New draft')
    await expect(tab.$$('.rdo-note-preview')).toBeElementsArrayOfSize(1)
    await expect(tab.$('.rdo-note-preview img')).not.toExist()
    expect(await tab.$('.rdo-note-preview').getProperty('textContent')).toBe(source)
  })

  it('previews italics, bold italics and blockquotes without changing the note', async () => {
    const note = tab.$('#editor textarea')
    const source = '> Keep *warm* and _soft_ light\n**bold** __also bold__\n***both*** ___both___\nSQ010_SH020_v004'
    await note.setValue(source)
    const formatted = await tab.execute(() => {
      const layer = document.querySelector('.rdo-note-preview')!
      const quote = layer.querySelector('.rdo-md-quote')!
      const text = (selector: string) => Array.from(layer.querySelectorAll(selector), el => el.textContent)
      return {
        source: layer.textContent,
        quote: quote.textContent,
        highlight: getComputedStyle(quote).backgroundColor,
        italic: text('.rdo-md-italic'),
        bold: text('.rdo-md-bold'),
        style: getComputedStyle(quote.querySelector('.rdo-md-italic > span')!, '::before').fontStyle,
        caret: getComputedStyle(document.querySelector('textarea')!).caretColor,
      }
    })
    expect(formatted.source).toBe(source)
    expect(formatted.quote).toBe('> Keep *warm* and _soft_ light')
    expect(formatted.highlight).not.toBe('rgba(0, 0, 0, 0)')
    expect(formatted.italic).toEqual(['warm', 'soft', 'both', 'both'])
    expect(formatted.bold).toEqual(['bold', 'also bold', 'both', 'both'])
    expect(formatted.style).toBe('italic')
    expect(formatted.caret).not.toBe('rgba(0, 0, 0, 0)')
    expect(await note.getValue()).toBe(source)

    await tab.execute(() => {
      const editor = document.querySelector('textarea')!
      editor.setSelectionRange(8, 12)
    })
    await browser.keys('cool')
    expect(await note.getValue()).toBe(source.replace('warm', 'cool'))
    expect(await note.getProperty('selectionStart')).toBe(12)
    await note.setValue('Compare A > B and SQ010_SH020_v004')
    await expect(tab.$('.rdo-note-preview')).not.toExist()
    await expect(note).not.toHaveElementClass('rdo-note-has-italics')
  })

  it('leaves escaped markers and code examples alone', async () => {
    const note = tab.$('#editor textarea')
    await note.setValue('\\> example\n\\*plain\\* and `_literal_`\n* list item\n2 * 3 * 4')
    await expect(tab.$('.rdo-md-code')).toHaveText('`_literal_`')
    await expect(tab.$('.rdo-md-italic')).not.toExist()
    await expect(tab.$('.rdo-md-quote')).not.toExist()
  })

  it('previews fenced code while typing and resumes formatting after the closing fence', async () => {
    const note = tab.$('#editor textarea')
    const block = '```python\n# heading\n\n**literal** _name_\n> quote\n---\n`inline`'
    await note.setValue(block)
    const code = tab.$('.rdo-md-code-block')
    expect(await code.getProperty('textContent')).toBe(block)
    await expect(tab.$('.rdo-md-code-block *')).not.toExist()

    const source = block + '\n```\n**After**\n```\ntoto\n```\n---'
    await note.addValue(source.slice(block.length))
    await expect(tab.$$('.rdo-md-code-block')).toBeElementsArrayOfSize(2)
    await expect(tab.$('.rdo-md-bold')).toHaveText('After')
    await expect(tab.$$('.rdo-md-rule')).toBeElementsArrayOfSize(1)
    expect(await tab.$('.rdo-note-preview').getProperty('textContent')).toBe(source)
    expect(await note.getValue()).toBe(source)
    const layout = await tab.execute(() => {
      const code = document.querySelectorAll('.rdo-md-code-block')[1]
      const style = getComputedStyle(code)
      return {
        lines: code.getBoundingClientRect().height / parseFloat(style.lineHeight),
        background: style.backgroundColor,
      }
    })
    expect(layout.lines).toBeCloseTo(3, 1)
    expect(layout.background).not.toBe('rgba(0, 0, 0, 0)')
  })

  if (browser.capabilities.browserName === 'chrome') {
    it('switches Markdown and styling independently without losing a selection or draft', async () => {
      const note = tab.$('#editor textarea')
      const source = '*light*\n```\n**literal**\n\nmore code\n```\n---\n__end__\n'
      await note.setValue(source)
      await tab.execute(() => document.querySelector('textarea')!.setSelectionRange(1, 6))
      const popup = await browser.newWindow(`chrome-extension://${id}/popup/index.html`, { type: 'tab' })
      if (!('$' in popup)) throw new Error('Extension tests require WebDriver BiDi')
      await popup.$('[aria-label="Disable Note Styling & Auto-Resize"]').click()
      await expect(note).not.toHaveElementClass('rdo-note-editor')
      await expect(tab.$('.rdo-md-code-block')).toExist()
      // Chrome defers scroll events in a background tab.
      await tab.activate()
      const native = await tab.execute(() => {
        const editor = document.querySelector('textarea')!
        const layer = document.querySelector<HTMLElement>('.rdo-note-preview')!
        editor.scrollTop = editor.scrollHeight
        return {
          height: getComputedStyle(editor).height,
          fontMatches: getComputedStyle(editor).fontFamily === getComputedStyle(layer).fontFamily,
          widthMatches: editor.clientWidth === layer.clientWidth,
          autoHeight: editor.style.getPropertyValue('--rdo-note-height'),
        }
      })
      expect(native).toEqual({ height: '88px', fontMatches: true, widthMatches: true, autoHeight: '' })
      await browser.waitUntil(() => tab.execute(() => {
        const editor = document.querySelector('textarea')!
        return editor.scrollTop > 0 && editor.scrollTop === document.querySelector('.rdo-note-preview')!.scrollTop
      }))
      await popup.activate()
      await popup.$('[aria-label="Disable Live Markdown Preview"]').click()
      await expect(tab.$('.rdo-note-preview')).not.toExist()
      await expect(note).not.toHaveElementClass('rdo-note-has-italics')
      await expect(tab.$('#editor')).not.toHaveElementClass('rdo-note-anchor')
      await popup.refresh()
      await expect(popup.$('[aria-label="Enable Live Markdown Preview"]')).toHaveAttribute('aria-checked', 'false')
      await popup.$('[aria-label="Enable Note Styling & Auto-Resize"]').click()
      await expect(note).toHaveElementClass('rdo-note-editor')
      await tab.execute(() => document.querySelector('textarea')!.dispatchEvent(new Event('input')))
      await expect(tab.$('.rdo-note-preview')).not.toExist()
      await popup.$('[aria-label="Enable Live Markdown Preview"]').click()
      await expect(tab.$$('.rdo-note-preview')).toBeElementsArrayOfSize(1)
      await expect(tab.$('.rdo-md-italic')).toExist()
      expect(await note.getValue()).toBe(source)
      expect(await note.getProperty('selectionStart')).toBe(1)
      expect(await note.getProperty('selectionEnd')).toBe(6)
    })
  }
})
