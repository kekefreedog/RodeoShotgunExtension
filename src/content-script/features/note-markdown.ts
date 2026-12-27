// Only decorate Markdown. The textarea remains the sole editable value.
function mark(kind: string, text: string): HTMLSpanElement {
  const span = document.createElement('span')
  span.className = `rdo-md-${kind}`
  span.textContent = text
  return span
}

// An italic typeface can have different advances from the textarea's font.
// Measure with regular text and paint italic glyphs at the same positions.
let graphemes: Intl.Segmenter | undefined

function italic(text: string): HTMLSpanElement {
  const span = mark('italic', '')
  if (typeof Intl.Segmenter === 'function') graphemes ??= new Intl.Segmenter()
  const parts = graphemes ? Array.from(graphemes.segment(text), part => part.segment) : Array.from(text)
  for (const part of parts) {
    if (!part.trim()) {
      span.append(part)
      continue
    }
    const glyph = document.createElement('span')
    glyph.textContent = part
    glyph.dataset.glyph = part
    span.append(glyph)
  }
  return span
}

function formattedText(value: string): DocumentFragment | null {
  if (!/[*_`]|~~|---|^ {0,3}[#>]/m.test(value)) return null
  const result = document.createDocumentFragment()
  // Match equal runs of one, two or three markers. Underscores within
  // names like SQ010_SH020_v004 are part of the name.
  const tokens = /\\.|`[^`]+`|(?<!\*)(\*{1,3})(?![\s*])[^*]+(?<!\s)\1(?!\*)|(?<![\p{L}\p{N}_])(_{1,3})(?![\s_])[^_]+(?<!\s)\2(?![\p{L}\p{N}_])|~~[^~]+~~/gu
  const lines = value.split('\n')
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (index) result.append('\n')
    // Keep the fences, optional language and all interior markup literal.
    // An unfinished block extends to the end of the draft while typing.
    const fence = /^ {0,3}(`{3,})[^`]*$/.exec(line)
    if (fence) {
      const start = index
      while (index + 1 < lines.length) {
        const close = /^ {0,3}(`{3,})[ \t]*$/.exec(lines[++index])
        if (close && close[1].length >= fence[1].length) break
      }
      result.append(mark('code-block', lines.slice(start, index + 1).join('\n')))
      continue
    }
    if (/^ {0,3}-{3,}\s*$/.test(line)) {
      result.append(mark('rule', line))
      continue
    }

    const row = /^ {0,3}>/.test(line) ? mark('quote', '')
      : /^ {0,3}#{1,6}\s+/.test(line) ? mark('heading', '') : result
    let start = 0
    for (const match of line.matchAll(tokens)) {
      const token = match[0]
      if (token.startsWith('\\')) continue
      row.append(line.slice(start, match.index))
      if (token.startsWith('`')) {
        row.append(mark('code', token))
      } else {
        const delimiter = match[1] ?? match[2] ?? '~~'
        const length = delimiter.length
        const text = token.slice(length, -length)
        const body = length === 2 ? mark(delimiter === '~~' ? 'strike' : 'bold', text) : italic(text)
        if (length === 3) body.classList.add('rdo-md-bold')
        row.append(delimiter, body, delimiter)
      }
      start = match.index + token.length
    }
    row.append(line.slice(start))
    if (row !== result) result.append(row)
  }
  if (!result.childElementCount) return null
  // A textarea reserves a line for a final newline. A pre-wrapped div needs
  // an empty inline box there to reach the same scroll position.
  if (value.endsWith('\n')) {
    const tail = result.lastChild instanceof HTMLElement ? result.lastChild : result
    tail.append(mark('empty-line', ''))
  }
  return result
}

export function initNoteMarkdown(editor: HTMLTextAreaElement, signal: AbortSignal): void {
  const layer = document.createElement('div')
  layer.className = 'rdo-note-preview'
  layer.setAttribute('aria-hidden', 'true')
  let composing = false
  let lastValue: string | undefined
  const styled = editor.classList.contains('rdo-note-editor')

  function syncScroll(): void {
    layer.scrollTop = editor.scrollTop
    layer.scrollLeft = editor.scrollLeft
  }

  function align(): void {
    if (!layer.parentElement) return
    const parent = editor.parentElement
    // ShotGrid can replace just the textarea while retaining its container.
    if (!editor.isConnected || parent !== layer.parentElement) {
      lastValue = undefined
      return clear()
    }
    const bounds = editor.getBoundingClientRect()
    const origin = parent.getBoundingClientRect()
    layer.style.left = `${bounds.left - origin.left - parent.clientLeft + parent.scrollLeft + (styled ? 0 : editor.clientLeft)}px`
    layer.style.top = `${bounds.top - origin.top - parent.clientTop + parent.scrollTop + (styled ? 0 : editor.clientTop)}px`
    layer.style.width = `${styled ? bounds.width : editor.clientWidth}px`
    layer.style.height = `${styled ? bounds.height : editor.clientHeight}px`
    // With auto-resize off, follow the native font, padding and scrollbar.
    if (!styled) {
      const style = getComputedStyle(editor)
      for (const prop of ['font-family', 'font-size', 'font-weight', 'font-style', 'font-kerning',
        'font-variant-ligatures', 'line-height', 'letter-spacing', 'word-spacing', 'tab-size',
        'white-space', 'overflow-wrap', 'word-break', 'direction', 'text-align', 'text-indent',
        'padding-top', 'padding-right', 'padding-bottom', 'padding-left']) {
        layer.style.setProperty(prop, style.getPropertyValue(prop))
      }
    }
    syncScroll()
  }

  const resize = new ResizeObserver(align)
  function clear(): void {
    editor.classList.remove('rdo-note-has-italics')
    if (!styled) editor.style.removeProperty('--rdo-note-ink')
    const parent = layer.parentElement
    resize.disconnect()
    if (!parent) return
    layer.remove()
    layer.replaceChildren()
    if (!parent.querySelector(':scope > .rdo-note-preview')) parent.classList.remove('rdo-note-anchor')
  }

  function render(): void {
    const parent = editor.parentElement
    if (!parent || composing) return
    const value = editor.value
    if (lastValue === value && (!layer.hasChildNodes() || layer.parentElement === parent)) return
    lastValue = value
    const content = formattedText(value)
    if (!content) return clear()
    layer.replaceChildren(content)
    if (!styled && !layer.parentElement) {
      const ink = getComputedStyle(editor).color
      editor.style.setProperty('--rdo-note-ink', ink)
      layer.style.setProperty('--rdo-note-ink', ink)
    }
    editor.classList.toggle('rdo-note-has-italics', !!layer.querySelector('.rdo-md-italic'))
    if (layer.parentElement === parent) return
    if (getComputedStyle(parent).position === 'static') parent.classList.add('rdo-note-anchor')
    editor.after(layer)
    resize.observe(editor)
    resize.observe(parent)
    align()
  }

  signal.addEventListener('abort', clear, { once: true })
  editor.addEventListener('compositionstart', () => {
    composing = true
    lastValue = undefined
    clear()
  }, { signal })
  editor.addEventListener('compositionend', () => {
    composing = false
    render()
  }, { signal })
  editor.addEventListener('input', render, { signal })
  // Toolbar actions can replace selected text without a typing event.
  editor.addEventListener('selectionchange', render, { signal })
  editor.addEventListener('focus', render, { signal })
  editor.addEventListener('change', render, { signal })
  editor.addEventListener('scroll', syncScroll, { signal })
  render()
}
