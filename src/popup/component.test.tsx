import React from 'react'
import { mock } from '@wdio/browser-runner'
import { $$, $, expect } from '@wdio/globals'
import { render } from '@testing-library/react'
import extension from 'webextension-polyfill'

import { DEFAULT_SETTINGS, FEATURE_DEFS } from '../shared/types'
import Component from './component.js'

mock('webextension-polyfill')

describe('Popup Component', () => {
  it('renders the extension header', async () => {
    render(<Component />)
    await expect($('h1.popup-name')).toHaveText('Shotgun Rodeo FX')
  })

  it('renders a toggle for each feature', async () => {
    render(<Component />)
    await expect($$('.feature-item')).toBeElementsArrayOfSize(FEATURE_DEFS.length)
  })

  it('renders all toggle switches', async () => {
    render(<Component />)
    await expect($$('[role="switch"]')).toBeElementsArrayOfSize(FEATURE_DEFS.length)
  })

  it('saves a toggle without changing the other settings', async () => {
    render(<Component />)
    await $('[aria-label="Disable Darkest Mode"]').click()
    await expect($('[aria-label="Enable Darkest Mode"]')).toHaveAttribute('aria-checked', 'false')
    expect(extension.storage.sync.set).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, darkTheme: false })
  })

  it('lets users disable each Notes and dashboard feature independently', async () => {
    render(<Component />)
    const settings = { ...DEFAULT_SETTINGS }
    for (const [key, label] of [
      ['noteEditor', 'Note Styling & Auto-Resize'],
      ['noteMarkdown', 'Live Markdown Preview'],
      ['widgetRefresh', 'Full-Screen Widget Refresh'],
    ] as const) {
      await $(`[aria-label="Disable ${label}"]`).click()
      settings[key] = false
      await expect($(`[aria-label="Enable ${label}"]`)).toHaveAttribute('aria-checked', 'false')
      expect(extension.storage.sync.set).toHaveBeenCalledWith({ ...settings })
    }
    await expect($('[aria-label="Disable Copy Cell Button"]')).toHaveAttribute('aria-checked', 'true')
  })
})
