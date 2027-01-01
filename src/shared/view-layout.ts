// Files are the native CopyPasteTabLayout string. Keep archive metadata outside it.
export const VIEW_KEY = 'CopyPasteTabLayout'
export const LIBRARY_PREFIX = 'view-layout:'
export const MAX_BYTES = 4 * 1024 * 1024

export interface View {
  layout_name: string
  site_urn: string
  date: number
  widget_spec: WidgetNode
}

export interface WidgetNode {
  type: string
  settings?: Record<string, unknown>
  children?: WidgetNode[] | Record<string, WidgetNode>
}

export interface SavedView {
  json: string
  saved: number
  updated?: number
  favorite?: boolean
  label?: string
}

export type ViewRequest =
  | { action: 'read' | 'undo' | 'status' }
  | { action: 'stage'; json: string; expected: string | null }

export interface ViewReply {
  error?: string
  json?: string | null
  undo?: boolean
  hasCopy?: boolean
  site?: string
}

export function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validateWidget(node: unknown): void {
  if (!object(node) || typeof node.type !== 'string' || !node.type.trim())
    throw new Error('Invalid widget in view.')
  const children = node.children ?? {}
  if (!object(children) && !Array.isArray(children)) throw new Error('Invalid widget collection.')
  const row = node.type === 'SG.Widget.Canvas.Row'
  if (row || node.type === 'SG.Widget.Canvas.Body') {
    const settings = node.settings
    if (!object(settings)) throw new Error('Missing canvas layout.')
    const stacks = row ? settings.column_widgets : [settings.rows]
    const columns = row ? settings.num_columns : 1
    if (!Array.isArray(stacks) || typeof columns !== 'number' || !Number.isInteger(columns)
      || columns < 1 || stacks.length < columns
      || (row && (!Array.isArray(settings.column_widths) || settings.column_widths.length !== columns)))
      throw new Error('Invalid canvas columns.')
    const remaining = new Set(Object.keys(children))
    for (const [index, stack] of stacks.entries()) {
      if (!Array.isArray(stack) || (index >= columns && stack.length)
        || stack.some(key => typeof key !== 'string' || !remaining.delete(key)))
        throw new Error('Missing or repeated canvas widget.')
    }
    if (remaining.size) throw new Error('Unplaced canvas widget.')
  }
  Object.values(children).forEach(validateWidget)
}

export function parseView(json: string): View {
  if (typeof json !== 'string' || new Blob([json]).size > MAX_BYTES)
    throw new Error('Choose a view JSON file up to 4 MiB.')
  let view: unknown
  try {
    view = JSON.parse(json, (key, value) => {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error()
      return value
    })
  } catch {
    throw new Error('Invalid or unsafe view JSON.')
  }
  if (!object(view) || typeof view.layout_name !== 'string' || !view.layout_name.trim()
    || typeof view.site_urn !== 'string' || !view.site_urn.trim()
    || typeof view.date !== 'number' || !Number.isSafeInteger(view.date) || view.date < 0)
    throw new Error('Expected a ShotGrid Copy View file.')
  validateWidget(view.widget_spec)
  return view as unknown as View
}
