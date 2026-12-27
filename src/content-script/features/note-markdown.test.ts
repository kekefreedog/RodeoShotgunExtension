import { browser, expect } from '@wdio/globals'
import { initNoteMarkdown } from './note-markdown.js'
import '../index.scss'

describe('Markdown with native note sizing', () => {
  it('follows the last blank line inside and after a code block and detaches cleanly', async () => {
    const card = document.createElement('div')
    const editor = document.createElement('textarea')
    editor.style.cssText = 'height:54px;width:210px;padding:4px;font:14px/20px monospace'
    card.append(editor)
    document.body.append(card)
    const controller = new AbortController()
    try {
      initNoteMarkdown(editor, controller.signal)
      const code = '*Note*\n```\n**literal**\n\nnext line\n'
      for (const value of [code, code + '```\n__after__\n']) {
        editor.value = value
        editor.dispatchEvent(new Event('input'))
        const layer = card.querySelector<HTMLElement>('.rdo-note-preview')!
        expect(layer.textContent).toBe(value)
        expect(layer.scrollHeight).toBe(editor.scrollHeight)
        editor.scrollTop = editor.scrollHeight
        await browser.waitUntil(() => editor.scrollTop > 0 && layer.scrollTop === editor.scrollTop)
      }

      controller.abort()
      editor.value = '**another draft**'
      editor.dispatchEvent(new Event('input'))
      expect(card.querySelector('.rdo-note-preview')).toBeNull()
      expect(card.classList.contains('rdo-note-anchor')).toBe(false)
      expect(editor.classList.contains('rdo-note-has-italics')).toBe(false)
      expect(editor.style.getPropertyValue('--rdo-note-ink')).toBe('')
    } finally {
      controller.abort()
      card.remove()
    }
  })
})
