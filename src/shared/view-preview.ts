import { object, type View, type WidgetNode } from './view-layout'

export interface PreviewWidget {
  title: string
  entity: string
  mode: string
  divider: boolean
  collapsed: boolean
  height: number
  background?: string
  color?: string
  fields: string[]
  filters: { source: string; conditions: string[] }[]
}

export interface PreviewRow {
  widths: number[]
  stacks: PreviewWidget[][]
}

export interface Preview {
  type: string
  rows: PreviewRow[]
  widgets: PreviewWidget[]
  fields: number
  conditions: number
}

const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : []
const children = (node: WidgetNode): WidgetNode[] => Object.values(node.children ?? {})
const shortType = (node: WidgetNode) => node.type.split('.').pop() || node.type
const inactive = (value: unknown) => value === false || value === 'false'

// ShotGrid stores title colors as comma-separated RGB channels.
function rgb(value: unknown): string | undefined {
  const channels = text(value)
  if (/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(channels)) return channels
  if (/^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(channels) &&
    channels.split(',').every(component => Number(component) <= 255)) return 'rgb(' + channels + ')'
}

function filterValue(value: unknown): string {
  if (value == null) return 'empty'
  if (object(value)) {
    const id = typeof value.id === 'number' ? ' #' + value.id : ''
    return text(value.name) || (text(value.type) || 'Reference') + id
  }
  return Array.isArray(value) ? value.map(filterValue).join(', ') : String(value)
}

// Report query leaves separately from presentation rules and search field lists.
function collectFilters(branch: unknown, filters: PreviewWidget['filters'], source = '') {
  if (!object(branch) && !Array.isArray(branch)) return
  if (source && object(branch) && Array.isArray(branch.conditions)) {
    const conditions: string[] = []
    function visit(node: unknown, disabled = false) {
      if (!object(node)) return
      const off = disabled || inactive(node.active) || node.user_disabled_project_filter === true
      if (Array.isArray(node.conditions)) {
        node.conditions.forEach(child => visit(child, off))
      } else if (text(node.path)) {
        const values = list(node.values).map(filterValue).join(', ')
        conditions.push([off ? 'Disabled ·' : '', text(node.path), text(node.relation).replaceAll('_', ' '), values]
          .filter(Boolean).join(' '))
      }
    }
    visit(branch)
    if (conditions.length) filters.push({ source: text(branch.filter_name) || source, conditions })
    return
  }
  for (const [key, value] of Object.entries(branch)) {
    if (['formatting_rules', 'group_settings', 'filter_states', 'validation_filters', 'quick_search_filter'].includes(key)) continue
    const name = /(?:^|_)filters?$/.test(key) ? key.replaceAll('_', ' ') : source
    collectFilters(value, filters, name)
  }
}

function describe(node: WidgetNode): PreviewWidget {
  const wrapper = node.type === 'SG.Widget.Canvas.Wrapper'
  const outer = node.settings ?? {}
  const primary = !Array.isArray(node.children) && node.children?.child
  const content = wrapper ? primary || children(node)[0] || node : node
  const settings = content.settings ?? {}
  const entity = text(settings.entity_type)
  const mode = text(settings.mode) || text(outer.variation_display_name) || shortType(content)
  const divider = shortType(content) === 'Divider'
  const collapsed = outer.collapsed === true || outer.collapsed === 'true'
  const filters: PreviewWidget['filters'] = []
  const fields: string[] = []

  // A single query often includes dormant card, calendar and grid definitions.
  // Only the active display contributes visible columns.
  function inspect(current: WidgetNode) {
    const options = current.settings ?? {}
    collectFilters(options, filters)
    for (const column of list(options.columns)) {
      fields.push(object(column) ? text(column.field_label_override) || text(column.field) || 'Field' : text(column) || 'Field')
    }
    const display = text(options.mode)
    const variants = Object.entries(current.children ?? {})
    const active = variants.find(([key]) => key === display + '_content')
    for (const [key, child] of variants) {
      if (active && key.endsWith('_content') && key !== active[0]) continue
      inspect(child)
    }
  }
  inspect(content)
  return {
    title: text(outer.title) || text(settings.title) || entity || shortType(content),
    entity, mode, divider, collapsed, fields, filters,
    height: divider ? 9 : collapsed ? 40 : typeof outer.height === 'number'
      ? Math.min(1200, Math.max(100, outer.height)) : 300,
    background: rgb(outer.title_bg_color),
    color: rgb(outer.title_text_color)
  }
}

function rowOf(node: WidgetNode): PreviewRow {
  if (node.type !== 'SG.Widget.Canvas.Row') return { widths: [100], stacks: [[describe(node)]] }
  // parseView already verified that every stack reference resolves exactly once.
  const widths = list(node.settings?.column_widths).map(width => {
    const value = typeof width === 'number' ? width : Number(text(width).replace(/%$/, ''))
    return Number.isFinite(value) && value > 0 ? value : 1
  })
  const stacks = list(node.settings?.column_widgets).slice(0, widths.length).map(stack =>
    list(stack).map(key => describe((node.children as Record<string, WidgetNode>)[String(key)])))
  return { widths, stacks }
}

export function previewView(view: View): Preview {
  const root = view.widget_spec
  const rows: PreviewRow[] = []
  function layout(node: WidgetNode) {
    if (node.type === 'SG.Widget.Canvas.Body') {
      for (const key of list(node.settings?.rows)) layout((node.children as Record<string, WidgetNode>)[String(key)])
    } else if (!node.settings?.entity_type && !node.settings?.mode && node.type !== 'SG.Widget.Canvas.Wrapper' &&
      node.type !== 'SG.Widget.Canvas.Row' && children(node).some(child =>
        child.type.startsWith('SG.Widget.Canvas.') || child.settings?.entity_type || child.type.endsWith('EntityQueryPage'))) {
      children(node).forEach(layout)
    } else {
      rows.push(rowOf(node))
    }
  }
  layout(root)
  const widgets = rows.flatMap(row => row.stacks.flat()).filter(widget => !widget.divider)
  const mode = widgets[0]?.mode || shortType(root)
  return {
    type: root.type.startsWith('SG.Widget.Canvas.') || rows.length > 1 ? 'Dashboard'
      : mode.charAt(0).toUpperCase() + mode.slice(1),
    rows, widgets,
    fields: widgets.reduce((sum, widget) => sum + widget.fields.length, 0),
    conditions: widgets.flatMap(widget => widget.filters).reduce((sum, filter) => sum + filter.conditions.length, 0)
  }
}
