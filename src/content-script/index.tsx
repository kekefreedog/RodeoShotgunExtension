/**
 * ShotGrid content script — orchestrator.
 *
 * Reads feature settings from browser.storage.sync on startup, enables the
 * active features, then listens for storage changes so the popup can toggle
 * features live without a page reload.
 */

import browser from 'webextension-polyfill'
import type { DevCopyFormat, FeatureSettings, Settings } from '../shared/types'
import { DEFAULT_SETTINGS } from '../shared/types'
import * as DarkTheme from './features/dark-theme'
import * as Logo      from './features/logo'
import * as QcGroups  from './features/qc-groups'
import * as NoQcBtn   from './features/no-qc-button'
import * as RecordNameFit from './features/record-name-fit'
import * as ProgressBar from './features/progress-bar'
import * as CopyCell   from './features/copy-cell'
import * as CopyFieldName from './features/copy-field-name'
import * as DevCopyCell from './features/dev-copy-cell'
import * as RoundedCorners from './features/rounded-corners'
import * as Secret     from './features/secret'
import { noteEditor, noteMarkdown } from './features/note-editor'
import { currentSite, ViewSlot } from './features/view-slot'
import type { ViewRequest } from '../shared/view-layout'
import './index.scss'

// The popup and its import tab share one extension document. Only the optional
// destination tab ID travels in the URL fragment.
const slot = new ViewSlot()
browser.runtime.onMessage.addListener((message: unknown, sender: browser.Runtime.MessageSender) => {
  if (sender.id !== browser.runtime.id || sender.url?.split('#')[0] !== browser.runtime.getURL('popup/index.html')
    || !message || typeof message !== 'object' || !('channel' in message) || message.channel !== 'view-library') return
  const request = message as ViewRequest & { channel: string }
  try {
    const site = request.action === 'stage' || request.action === 'status' ? currentSite() : null
    return Promise.resolve(slot.handle(request, window.localStorage, site))
  } catch (error) {
    return Promise.resolve({ error: error instanceof Error ? error.message : 'ShotGrid storage is unavailable.' })
  }
})

// ── Feature registry ──────────────────────────────────────────────────────

const FEATURES: Record<keyof FeatureSettings, { enable(): void; disable(): void }> = {
  darkTheme:          DarkTheme,
  logoReplacement:    Logo,
  qcGroupHiding:      QcGroups,
  noQcButton:         NoQcBtn,
  recordNameFit:      RecordNameFit,
  progressBar:        ProgressBar,
  noteEditor,
  noteMarkdown,
  // The widget script runs in the page world, without extension storage.
  widgetRefresh: {
    enable() { document.documentElement.toggleAttribute('data-rdo-widget-refresh', true) },
    disable() { document.documentElement.toggleAttribute('data-rdo-widget-refresh', false) },
  },
  copyCell:           CopyCell,
  copyFieldName:      CopyFieldName,
  devCopyCell:        DevCopyCell,
  roundedCorners:     RoundedCorners,
  secret:             Secret,
}

// ── Bootstrap ─────────────────────────────────────────────────────────────

async function init(): Promise<void> {
  const settings = await browser.storage.sync.get(DEFAULT_SETTINGS) as Settings
  // Options must be in place before the features that read them start
  DevCopyCell.setFormat(settings.devCopyFormat)
  applySettings(settings)
}

function applySettings(settings: FeatureSettings): void {
  for (const [key, feature] of Object.entries(FEATURES)) {
    settings[key as keyof FeatureSettings] ? feature.enable() : feature.disable()
  }
}

// ── Live toggle ───────────────────────────────────────────────────────────

browser.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return
  for (const [key, { newValue }] of Object.entries(changes)) {
    // Option keys carry a value, not an on/off flag — route them to their feature
    if (key === 'devCopyFormat') {
      DevCopyCell.setFormat(newValue as DevCopyFormat)
      continue
    }
    const feature = FEATURES[key as keyof FeatureSettings]
    if (!feature) continue
    newValue ? feature.enable() : feature.disable()
  }
})

init()
