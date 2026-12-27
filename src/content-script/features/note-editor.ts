import { initNoteMarkdown } from './note-markdown'

// The Notes app adds and replaces playlist cards as the user scrolls.
const EDITOR = 'textarea:not([readonly], [disabled], [hidden], [aria-hidden="true"])'
const STATUS = '.commit_status_container'
const CARD_PARTS = `${STATUS}, ${EDITOR}`
const enabled = { styling: false, markdown: false }
const active = new Map<HTMLTextAreaElement, AbortController>()

function styleEditor(editor: HTMLTextAreaElement, signal: AbortSignal): void {
  editor.classList.add('rdo-note-editor')
  signal.addEventListener('abort', () => {
    editor.classList.remove('rdo-note-editor')
    editor.style.removeProperty('--rdo-note-height')
  }, { once: true })
  if (CSS.supports('field-sizing', 'content')) return

  // Older Firefox versions need a measured height. scrollHeight includes
  // the spare line of bottom padding but excludes the two 1px borders.
  function fit(): void {
    if (!editor.clientWidth) return
    editor.style.setProperty('--rdo-note-height', '0px')
    editor.style.setProperty('--rdo-note-height', `${editor.scrollHeight + 2}px`)
    editor.scrollTop = 0
  }

  let width: number | undefined
  const resize = new ResizeObserver(([entry]) => {
    if (width === entry.contentRect.width) return
    width = entry.contentRect.width
    fit()
  })
  resize.observe(editor)
  signal.addEventListener('abort', () => resize.disconnect(), { once: true })
  editor.addEventListener('input', fit, { signal })
  editor.addEventListener('focus', fit, { signal })
}

function enhance(part: Element): void {
  // Either half of the note card can arrive first. Only pair a single
  // editor with its own Saved / Retry row, never the whole playlist.
  let group = part.parentElement
  while (group && group !== document.body) {
    const editors = group.querySelectorAll<HTMLTextAreaElement>(EDITOR)
    const statuses = group.querySelectorAll(STATUS)
    if (editors.length > 1 || statuses.length > 1) return
    if (!editors.length || !statuses.length) {
      group = group.parentElement
      continue
    }
    const editor = editors[0]
    if (active.has(editor)) return
    const controller = new AbortController()
    active.set(editor, controller)
    if (enabled.styling) styleEditor(editor, controller.signal)
    if (enabled.markdown) initNoteMarkdown(editor, controller.signal)
    return
  }
}

const observer = new MutationObserver(records => {
  for (const record of records) {
    if (record.target instanceof Element && record.target.classList.contains('rdo-note-preview')) continue
    for (const node of record.removedNodes) {
      if (!(node instanceof Element)) continue
      if (node instanceof HTMLTextAreaElement) detach(node)
      node.querySelectorAll('textarea').forEach(detach)
    }
    for (const node of record.addedNodes) {
      if (!(node instanceof Element) || !node.isConnected) continue
      if (node.matches(CARD_PARTS)) enhance(node)
      node.querySelectorAll(CARD_PARTS).forEach(enhance)
    }
  }
})

function detach(editor: HTMLTextAreaElement): void {
  active.get(editor)?.abort()
  active.delete(editor)
}

// Apply both settings together on startup and rebuild only our decorations
// when either changes. ShotGrid retains the original textarea and draft.
function configure(): void {
  observer.disconnect()
  active.forEach((_, editor) => detach(editor))
  if (!enabled.styling && !enabled.markdown) return
  document.querySelectorAll(STATUS).forEach(enhance)
  observer.observe(document.body, { childList: true, subtree: true })
}

let pending = false
function noteFeature(key: keyof typeof enabled) {
  function set(value: boolean): void {
    if (enabled[key] === value || !/^\/page\/notes_app\/?$/.test(location.pathname)) return
    enabled[key] = value
    if (pending) return
    pending = true
    queueMicrotask(() => {
      pending = false
      configure()
    })
  }
  return { enable: () => set(true), disable: () => set(false) }
}

export const noteEditor = noteFeature('styling')
export const noteMarkdown = noteFeature('markdown')
