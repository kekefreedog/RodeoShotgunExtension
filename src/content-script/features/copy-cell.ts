import Toastify from 'toastify-js'
import 'toastify-js/src/toastify.css'

const ICON_CLASS = 'rdo-copy-icon'
const BODY_CLASS = 'rdo-copy-cell'
const CELL_SELECTOR = 'td.sg_cell'
const FLOAT_SIZE = 18

let listeners: AbortController | null = null

function isTruncated(cell: HTMLElement): boolean {
  const content = cell.querySelector('.sg_cell_content')
  if (!content?.textContent?.trim()) return false

  // ShotGrid can clip the cell, its content wrapper, or a nested link.
  const clipped = (el: Element) =>
    (el.clientWidth > 0 && el.scrollWidth > el.clientWidth) ||
    (el.clientHeight > 0 && el.scrollHeight > el.clientHeight)
  if (clipped(cell) || clipped(content)) return true
  for (const child of content.querySelectorAll('*')) {
    if (child.textContent?.trim() && clipped(child)) return true
  }
  return false
}

function positionIcon(cell: HTMLElement, icon: HTMLElement): void {
  if (!isTruncated(cell)) {
    icon.classList.remove(`${ICON_CLASS}--outside`)
    icon.style.left = icon.style.top = ''
    // Leave room for ShotGrid's edit pencil on short rows.
    icon.classList.toggle(`${ICON_CLASS}--shift`, cell.offsetHeight <= 36)
    if (icon.parentNode !== cell) cell.append(icon)
    return
  }

  // The grid clips its cells. Mount the button outside the grid and keep
  // its hit area touching the source cell so the pointer can reach it.
  const rect = cell.getBoundingClientRect()
  const { clientWidth: width, clientHeight: height } = document.documentElement
  let left = Math.floor(rect.right)
  let top = Math.round(rect.top + (rect.height - FLOAT_SIZE) / 2)
  if (left + FLOAT_SIZE > width) {
    left = Math.ceil(rect.left) - FLOAT_SIZE
    if (left < 0) {
      // A full-width cell only has space above or below it.
      left = width - FLOAT_SIZE
      top = rect.top >= FLOAT_SIZE ? Math.ceil(rect.top) - FLOAT_SIZE : Math.floor(rect.bottom)
    }
  }
  icon.classList.remove(`${ICON_CLASS}--shift`)
  icon.classList.add(`${ICON_CLASS}--outside`)
  icon.style.left = `${left}px`
  icon.style.top = `${Math.max(0, Math.min(top, height - FLOAT_SIZE))}px`
  icon.style.setProperty('--rdo-copy-size', `${FLOAT_SIZE}px`)
  if (icon.parentNode !== document.body) document.body.append(icon)
}

function cellText(cell: HTMLElement): string {
  const text = rawCellText(cell)
  // Number cells are displayed with thousands separators ("10,000.56") — copy the
  // plain value so it can be pasted straight into a spreadsheet or a calculation.
  if (cell.getAttribute('data_type') === 'number') return parseNumber(text)
  return text
}

function rawCellText(cell: HTMLElement): string {
  const text = (cell.querySelector('.sg_cell_content')?.textContent ?? '').trim()
  if (text) return text
  // Icon-only cells (e.g. status) carry their value in the sg_tip attribute
  return (cell.getAttribute('sg_tip') ?? '').trim()
}

function parseNumber(text: string): string {
  if (!text) return text // Number('') is 0 — keep empty cells empty
  const parsed = Number(text.replace(/,/g, ''))
  // Leave anything Number() can't make sense of untouched (e.g. "--", ranges)
  return Number.isFinite(parsed) ? String(parsed) : text
}

export function enable(): void {
  if (listeners) return
  listeners = new AbortController()
  const options = { capture: true, signal: listeners.signal }
  document.body.classList.add(BODY_CLASS)

  // Virtualized grids recycle their cells. Only track the current hover.
  let cell: HTMLElement | null = null
  const icon = document.createElement('div')
  icon.className = ICON_CLASS
  icon.title = 'Copy cell text'

  const resize = new ResizeObserver(update)
  function hide(): void {
    resize.disconnect()
    cell = null
    icon.remove()
  }

  function update(): void {
    if (!cell?.isConnected || !cell.offsetWidth) return hide()
    positionIcon(cell, icon)
  }

  document.addEventListener('mouseover', e => {
    if (!(e.target instanceof Element) || e.target === icon) return
    const next = e.target.closest<HTMLElement>(CELL_SELECTOR)
    if (next === cell) return
    hide()
    if (!next || next.getAttribute('data_type') === 'checkbox' || !cellText(next)) return
    cell = next
    icon.classList.toggle(`${ICON_CLASS}--list`, cell.matches('[data_type="status_list"], [data_type="list"]'))
    resize.observe(cell)
    update()
  }, options)

  document.addEventListener('mouseout', e => {
    if (!cell || e.relatedTarget === icon) return
    if (e.relatedTarget instanceof Node && cell.contains(e.relatedTarget)) return
    hide()
  }, options)
  document.addEventListener('scroll', hide, options)
  window.addEventListener('resize', update, options)
  options.signal.addEventListener('abort', hide)

  // Capture before ShotGrid's cell editor can handle the press.
  document.addEventListener('mousedown', e => {
    if (e.target === icon) e.stopPropagation()
  }, options)
  document.addEventListener('click', e => {
    if (e.target !== icon) return
    e.stopPropagation()
    e.preventDefault()
    if (!cell?.isConnected) return
    navigator.clipboard.writeText(cellText(cell)).then(
      () => Toastify({ text: 'Cell copied! ✅' }).showToast(),
      () => Toastify({ text: 'Copy failed 🔴' }).showToast()
    )
  }, options)
}

export function disable(): void {
  document.body.classList.remove(BODY_CLASS)
  listeners?.abort()
  listeners = null
}
