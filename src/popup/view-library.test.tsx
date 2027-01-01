import React from 'react'
import { mock } from '@wdio/browser-runner'
import { expect } from '@wdio/globals'
import { render, fireEvent, cleanup, waitFor } from '@testing-library/react'
import browser from 'webextension-polyfill'
import ViewLibrary, { ImportView } from './ViewLibrary.js'
import { LIBRARY_PREFIX, parseView, type SavedView, type ViewRequest } from '../shared/view-layout.js'
import { previewView } from '../shared/view-preview.js'
import playlists from '../../doc/template/shotgrid-view-playlists.example.json?raw'
import dashboard from '../../doc/template/shotgrid-view-pm-dashboard.example.json?raw'
import booking from '../../doc/template/shotgrid-view-booking.example.json?raw'
import './style.scss'
import './view-library.scss'

mock('webextension-polyfill')

describe('Native layout previews', () => {
  it('uses the active display, canvas placement order, colors, collapse and column widths', () => {
    const list = previewView(parseView(playlists))
    expect(list.widgets.length).toBe(1)
    expect(list.fields).toBe(8)
    expect(list.widgets[0].filters[0].conditions[0]).toContain('Disabled')
    const pm = previewView(parseView(dashboard))
    expect(pm.rows.map(row => row.widths)).toEqual([[50, 50], [100], [30, 70], [100]])
    expect(pm.widgets.length).toBe(7)
    expect(pm.fields).toBe(77)
    expect(pm.conditions).toBe(86)
    expect(pm.rows[1].stacks[0].every(widget => widget.divider)).toBe(true)
    expect(pm.rows[0].stacks[0][1].title).toContain('Flags')
    expect(pm.widgets[1].collapsed).toBe(true)
    expect(pm.widgets[1].background).toBe('rgb(253,203,204)')
    const schedule = previewView(parseView(booking))
    expect(schedule.rows[0].widths).toEqual([33, 33, 34])
    expect(schedule.widgets.map(widget => widget.entity)).toEqual(['Booking', 'Task', 'Booking'])
    expect(schedule.fields).toBe(29)
  })

  it('preserves unknown widgets without interpreting imported styles or titles', () => {
    const view = parseView(JSON.stringify({
      layout_name: 'Unknown', date: 1, site_urn: 'urn:studio',
      widget_spec: { type: 'Studio.Future', settings: { title: '<script>', title_bg_color: 'url(https://example.com/)' } }
    }))
    const widget = previewView(view).widgets[0]
    expect(widget.title).toBe('<script>')
    expect(widget.background).toBeUndefined()
    expect(widget.mode).toBe('Future')
  })
})

describe('Page templates', () => {
  const view = { layout_name: 'Crew', site_urn: 'urn:demo', date: 1, widget_spec: { type: 'Grid' } }
  const json = JSON.stringify(view, null, 2)
  const records: Record<string, SavedView> = {}
  const native = JSON.stringify({ ...view, layout_name: 'Latest' })
  const key = LIBRARY_PREFIX + 'old'
  let current: string | null
  let stages: [number, ViewRequest][]

  beforeEach(() => {
    stages = []
    current = native
    for (const id of Object.keys(records)) delete records[id]
    ;(browser.storage.local.get as any).mockImplementation(async (id: string | null) => id ? { [id]: records[id] } : records)
    ;(browser.storage.local.set as any).mockImplementation(async (values: object) => Object.assign(records, values))
    ;(browser.storage.local.remove as any).mockImplementation(async (id: string) => { delete records[id] })
    ;(browser.tabs.sendMessage as any).mockImplementation(async (tab: number, request: ViewRequest) => {
      if (request.action === 'status') return { hasCopy: !!current, site: view.site_urn }
      if (request.action === 'read') return { json: current }
      if (request.action === 'stage') stages.push([tab, request])
      return {}
    })
  })

  afterEach(() => cleanup())

  it('lists saved pages first, followed by import and export', () => {
    const popup = render(<ViewLibrary />)
    const labels = popup.container.querySelectorAll('.view-home > button > span')
    expect(Array.from(labels, label => label.firstChild?.textContent)).toEqual([
      'Copied Pages Saved', 'Import Copied Page', 'Export Copied Page'
    ])
  })

  it('exports the exact native JSON without saving and opens an import bound to the ShotGrid tab', async () => {
    const popup = render(<ViewLibrary />)
    const button = popup.getByText('Export Copied Page').closest('button')!
    await waitFor(() => expect(button.disabled).toBe(false))
    const original = HTMLAnchorElement.prototype.click
    let download: Promise<string> | undefined
    try {
      HTMLAnchorElement.prototype.click = function () {
        download = fetch(this.href).then(response => response.text())
      }
      fireEvent.click(button)
      await waitFor(() => expect(download).toBeDefined())
      expect(await download).toBe(native)
    } finally {
      HTMLAnchorElement.prototype.click = original
    }
    fireEvent.click(popup.getByText('Import Copied Page'))
    await waitFor(() => expect(browser.tabs.create).toHaveBeenCalledWith({ url: browser.runtime.getURL('popup/index.html#import=1') }))
    expect(Object.keys(records)).toHaveLength(0)
  })

  it('keeps import and the library available when there is no native copy', async () => {
    current = null
    const popup = render(<ViewLibrary />)
    expect(popup.getByText('Export Copied Page').closest('button')!.disabled).toBe(true)
    fireEvent.click(popup.getByText('Copied Pages Saved'))
    expect(popup.getByText('Save Current Copied Page').closest('button')!.disabled).toBe(true)
    expect(popup.getByText('Your library is empty')).toBeDefined()
    fireEvent.click(popup.getByLabelText('Back to settings'))
    expect(popup.getByText('Import Copied Page')).toBeDefined()
  })

  it('saves independent copies with the same name and confirms removal', async () => {
    const popup = render(<ViewLibrary />)
    fireEvent.click(popup.getByText('Copied Pages Saved'))
    const save = popup.getByText('Save Current Copied Page') as HTMLButtonElement
    await waitFor(() => expect(save.disabled).toBe(false))
    fireEvent.click(save)
    await popup.findByLabelText('Preview Latest')
    fireEvent.click(save)
    await waitFor(() => expect(popup.getAllByLabelText('Preview Latest')).toHaveLength(2))
    expect(Object.values(records).map(record => record.json)).toEqual([native, native])
    for (const label of ['Cancel', 'Delete page']) {
      fireEvent.click(popup.getAllByLabelText('Actions for Latest')[0])
      fireEvent.click(popup.getByText('Delete'))
      fireEvent.click(popup.getByText(label))
      await waitFor(() => expect(Object.keys(records)).toHaveLength(label === 'Cancel' ? 2 : 1))
    }
    await waitFor(() => expect(popup.getAllByLabelText('Preview Latest')).toHaveLength(1))
  })

  it('browses, searches and previews legacy records and manages them without changing the source JSON', async () => {
    records[key] = { json: dashboard, saved: 1 }
    const popup = render(<ViewLibrary />)
    fireEvent.click(popup.getByText('Copied Pages Saved'))
    const card = await popup.findByLabelText('Preview PM Dashboard')
    expect(card.querySelectorAll('.map-row')).toHaveLength(4)
    const search = popup.getByLabelText('Search templates')
    fireEvent.change(search, { target: { value: 'absent' } })
    expect(popup.getByText('No matching pages')).toBeDefined()
    fireEvent.change(search, { target: { value: 'milestones' } })
    fireEvent.click(popup.getByLabelText('Preview PM Dashboard'))
    expect(popup.getByText('77 fields')).toBeDefined()
    expect(popup.container.querySelectorAll('.map-widget')).toHaveLength(7)
    fireEvent.click(popup.getByLabelText('Back to saved pages'))
    fireEvent.click(popup.getByLabelText('Actions for PM Dashboard'))
    fireEvent.click(popup.getByText('Add to favorites'))
    await popup.findByText('Favorites')
    fireEvent.click(popup.getByLabelText('Actions for PM Dashboard'))
    fireEvent.click(popup.getByText('Rename'))
    fireEvent.change(popup.getByLabelText('Page name'), { target: { value: 'Weekly' } })
    fireEvent.click(popup.getByText('Rename'))
    await popup.findByLabelText('Preview Weekly')
    expect(records[key].json).toBe(dashboard)
    expect(records[key].favorite).toBe(true)
    fireEvent.click(popup.getByLabelText('Actions for Weekly'))
    fireEvent.click(popup.getByText('Duplicate'))
    await popup.findByLabelText('Preview Weekly (Copy)')
    expect(Object.keys(records)).toHaveLength(2)
    fireEvent.click(popup.getByLabelText('Actions for Weekly'))
    fireEvent.click(popup.getByText('Replace with current'))
    fireEvent.click(await popup.findByText('Replace saved page'))
    await waitFor(() => expect(records[key].json).toBe(native))
    expect(records[key].label).toBe('Weekly')
    expect(records[key].favorite).toBe(true)
  })

  it('previews first, loads without saving into the original tab and supports a separate save', async () => {
    const tab = render(<ImportView destination={33} />)
    const file = new File([json], 'crew.json', { type: 'application/json' })
    fireEvent.change(tab.getByLabelText('Page JSON'), { target: { files: [file] } })
    await tab.findByText('Crew')
    expect(Object.keys(records)).toHaveLength(0)
    expect(stages).toHaveLength(0)
    fireEvent.click(tab.getByText('Load for paste'))
    fireEvent.click(await tab.findByText('Replace copy'))
    await tab.findByText(/Ready to paste/)
    expect(stages).toEqual([[33, { channel: 'view-library', action: 'stage', json, expected: native }]])
    expect(Object.keys(records)).toHaveLength(0)
    fireEvent.click(tab.getByText('Undo last load'))
    await tab.findByText('Restored the previous copy.')
    fireEvent.click(tab.getByText('Save to library'))
    await waitFor(() => expect(Object.values(records)[0]?.json).toBe(json))
  })

  it('rejects malformed files and keeps foreign templates local', async () => {
    const tab = render(<ImportView destination={33} />)
    const pick = (data: string) => fireEvent.change(tab.getByLabelText('Page JSON'), { target: { files: [new File([data], 'test.json')] } })
    pick('bad')
    await tab.findByText('Invalid or unsafe view JSON.')
    pick(booking)
    await tab.findByText(/belongs to a different site/)
    expect((tab.getByText('Load for paste') as HTMLButtonElement).disabled).toBe(true)
    expect(stages).toHaveLength(0)
    expect(Object.keys(records)).toHaveLength(0)
  })
})
