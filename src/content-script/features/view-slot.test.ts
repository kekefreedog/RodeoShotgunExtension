import { expect } from '@wdio/globals'
import { parseView, VIEW_KEY } from '../../shared/view-layout.js'
import { currentSite, ViewSlot } from './view-slot.js'

describe('ShotGrid copy slot', () => {
  const view = { layout_name: 'Schedule', site_urn: 'urn:demo', date: 1, widget_spec: { type: 'Custom', children: [] } }
  const json = JSON.stringify(view)
  const original = JSON.stringify({ ...view, layout_name: 'Original' })
  const slot = new ViewSlot()
  const storage = window.sessionStorage

  beforeEach(() => {
    storage.removeItem(VIEW_KEY)
    storage.setItem('other', 'keep')
  })

  afterEach(() => {
    storage.removeItem(VIEW_KEY)
    storage.removeItem('other')
  })

  it('uses the live site when the slot is empty and never publishes a template through the DOM', () => {
    document.addEventListener('rdo-view-site', () => {
      document.documentElement.setAttribute('data-rdo-view-site', view.site_urn)
    }, { once: true })
    const site = currentSite()
    expect(document.documentElement.hasAttribute('data-rdo-view-site')).toBe(false)
    slot.handle({ action: 'stage', json, expected: null }, storage, site)
    const staged = parseView(storage.getItem(VIEW_KEY)!)
    expect(staged.date).toBeGreaterThan(1)
    expect(staged).toEqual({ ...view, date: staged.date })
    slot.handle({ action: 'undo' }, storage, site)
    expect(storage.getItem(VIEW_KEY)).toBeNull()
    expect(storage.getItem('other')).toBe('keep')
  })

  it('guards mismatched sites, missing identity, stale confirmation and intervening copies', () => {
    const request = { action: 'stage' as const, json, expected: null }
    expect(() => slot.handle(request, storage, null)).toThrow()
    storage.setItem(VIEW_KEY, original)
    expect(() => slot.handle(request, storage, view.site_urn)).toThrow()
    expect(() => slot.handle({ ...request, expected: original }, storage, 'urn:elsewhere')).toThrow()
    expect(storage.getItem(VIEW_KEY)).toBe(original)
    slot.handle({ ...request, expected: original }, storage, null)
    slot.handle({ action: 'undo' }, storage, null)
    expect(storage.getItem(VIEW_KEY)).toBe(original)
    slot.handle({ ...request, expected: original }, storage, null)
    storage.setItem(VIEW_KEY, 'a newer copy')
    expect(() => slot.handle({ action: 'undo' }, storage, null)).toThrow()
    expect(storage.getItem(VIEW_KEY)).toBe('a newer copy')
  })

  it('rejects invalid archives before touching storage', () => {
    for (const data of ['null', '{}', '{', json.replace('"date":1', '"date":-1'),
      json.replace('"date":1', '"date":1,"__proto__":{}'),
      JSON.stringify({ ...view, widget_spec: { type: 'SG.Widget.Canvas.Body', settings: { rows: ['missing'] } } }),
      JSON.stringify({ ...view, widget_spec: { type: 'Custom', children: [null] } })]) {
      expect(() => slot.handle({ action: 'stage', json: data, expected: null }, storage, view.site_urn)).toThrow()
    }
    expect(storage.getItem(VIEW_KEY)).toBeNull()
  })
})
