import React from 'react'
import type { View } from '../shared/view-layout'
import type { Preview, PreviewWidget } from '../shared/view-preview'

const paths = {
  back: 'M20 12H4m7-7-7 7 7 7',
  next: 'm9 6 6 6-6 6',
  import: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  export: 'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  library: 'M3 4h7v7H3zM14 4h7v4h-7zM3 15h7v5H3zM14 12h7v8h-7z',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6',
  plus: 'M4 12h16M12 4v16',
  close: 'M6 6l12 12M18 6 6 18',
  more: 'M12 5h.01M12 12h.01M12 19h.01',
  star: 'm12 2 3.1 6.4 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1z',
  paste: 'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 12h8m-8 4h5',
  duplicate: 'M9 9h12v12H9zM15 5V3H3v12h2',
  replace: 'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',
  edit: 'm3 17 13-13 4 4-13 13H3zm10-10 4 4',
  trash: 'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v7m4-7v7',
  eye: 'M2 12Q12 -3 22 12 12 27 2 12zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  calendar: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-12 0v11m6-11v11M3 15h18',
  list: 'M4 5h16M4 12h16M4 19h16M4 5v14m6-14v14m10-14v14',
  chart: 'M4 20h16M6 16v-4m6 4V4m6 12V8',
  check: 'm5 12 4 4L19 6'
}

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth={name === 'more' ? 3.8 : 1.8}>
    <path d={paths[name]} />
  </svg>
}

export function count(n: number, label: string) {
  return n + ' ' + label + (n === 1 ? '' : 's')
}

function kind(widget: PreviewWidget) {
  if (/thumb|card/i.test(widget.mode)) return 'library'
  if (/calendar|sched|gantt/i.test(widget.mode)) return 'calendar'
  if (/plot|chart|graph/i.test(widget.mode)) return 'chart'
  if (/list|grid|table/i.test(widget.mode)) return 'list'
  return 'eye'
}

// Use the same layout for thumbnails and larger previews. Widget internals
// are schematic marks, never screenshots or live records.
export function Layout({ preview, small = false }: { preview: Preview; small?: boolean }) {
  const scaleHeight = (widget: PreviewWidget) => widget.divider ? 10 : widget.collapsed ? 70 : widget.height
  const heights = preview.rows.map(row => Math.max(1, ...row.stacks.map(stack =>
    stack.reduce((n, widget) => n + scaleHeight(widget), 0))))
  const total = heights.reduce((sum, h) => sum + h, 0) || 1
  const size = small ? 52 : 146
  return (
    <div className={'view-map' + (small ? ' tiny' : '')} aria-hidden="true">
      {preview.rows.map((row, i) => <div key={i} className="map-row"
        style={{ gridTemplateColumns: row.widths.map(width => 'minmax(0,' + width + 'fr)').join(' ') }}>
        {row.stacks.map((stack, j) => <div key={j} className="map-stack">
          {stack.map((widget, k) => {
            if (widget.divider) return <i className="map-rule" key={k} />
            const icon = kind(widget)
            const height = widget.collapsed ? undefined : Math.max(small ? 7 : 36, Math.round(size * widget.height / total))
            return (
              <div key={k} className={'map-widget' + (widget.collapsed ? ' folded' : '')}
                style={{ height }} title={widget.title}>
                <span style={{ backgroundColor: widget.background, color: widget.color }}>
                  {!small && <><Icon name={widget.collapsed ? 'next' : icon} /><b>{widget.title}</b></>}
                </span>
                {!widget.collapsed && <div className={'map-body mode-' + icon} />}
              </div>
            )
          })}
        </div>)}
      </div>)}
      {!preview.widgets.length && <Icon name="library" />}
    </div>
  )
}

export function TemplatePreview({ view, preview, saved }: { view: View; preview: Preview; saved?: number }) {
  return (
    <article className="template-preview">
      <div className="view-summary">
        <strong>{preview.type}</strong>
        <span>{count(preview.widgets.length, 'widget')}</span>
        <span>{count(preview.rows.length, 'row')}</span>
        <span>{count(preview.fields, 'field')}</span>
      </div>
      <Layout preview={preview} />
      <p className="view-muted">Layout preview · {saved ? 'Saved ' + new Date(saved).toLocaleString() : 'No live records'}</p>
      <details>
        <summary>Widget details <span>{preview.widgets.length}</span></summary>
        {preview.widgets.map((widget, index) => <section key={index}>
          <strong><Icon name={kind(widget)} />{widget.title}</strong>
          <p>{[widget.entity, widget.mode, count(widget.fields.length, 'field'), widget.collapsed && 'Collapsed'].filter(Boolean).join(' · ')}</p>
          {widget.fields.length > 0 && <p className="view-muted">{widget.fields.join(', ')}</p>}
        </section>)}
        {!preview.widgets.length && <p>No display widgets found.</p>}
      </details>
      <details>
        <summary>Filter conditions <span>{preview.conditions}</span></summary>
        {preview.widgets.map((widget, i) => widget.filters.length > 0 && <section key={i}>
          <strong>{widget.title}</strong>
          {widget.filters.map((group, j) => <div key={j}>
            <p className="view-muted">{group.source}</p>
            <ul>{group.conditions.map((condition, k) => <li key={k}>{condition}</li>)}</ul>
          </div>)}
        </section>)}
        {!preview.conditions && <p>No query conditions found.</p>}
      </details>
      <details>
        <summary>Technical information</summary>
        <p>Site · {view.site_urn}</p>
        <p>Root · {view.widget_spec.type}</p>
        <p>Copied · {new Date(view.date).toLocaleString()}</p>
      </details>
    </article>
  )
}
