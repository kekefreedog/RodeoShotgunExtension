import browser from 'webextension-polyfill'
import { LIBRARY_PREFIX, parseView, type SavedView, type View, type ViewReply, type ViewRequest } from '../shared/view-layout'
import { previewView, type Preview } from '../shared/view-preview'

export interface Template {
  view: View
  preview: Preview
  json: string
}

export interface Entry extends Template {
  key: string
  record: SavedView
}

export function template(json: string, label?: string): Template {
  const view = parseView(json)
  // Keep the raw archive byte-for-byte until the user explicitly renames it.
  if (label && label !== view.layout_name) {
    view.layout_name = label
    json = JSON.stringify(view)
    parseView(json)
  }
  return { view, preview: previewView(view), json }
}

export function entry(key: string, record: SavedView): Entry {
  return { key, record, ...template(record.json, record.label) }
}

export async function save(record: SavedView, key = LIBRARY_PREFIX + crypto.randomUUID()): Promise<Entry> {
  const item = entry(key, record)
  await browser.storage.local.set({ [key]: record })
  return item
}

export async function activeTab(): Promise<number> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  if (tab?.id == null) throw new Error('Open the destination ShotGrid tab.')
  return tab.id
}

export async function send(tab: number, request: ViewRequest): Promise<ViewReply> {
  const reply = await browser.tabs.sendMessage(tab, {
    channel: 'view-library', ...request
  }).catch(() => undefined) as ViewReply | undefined
  if (!reply) throw new Error('Open or refresh a ShotGrid tab, then try again.')
  if (reply.error) throw new Error(reply.error)
  return reply
}

export async function currentCopy(): Promise<string> {
  const { json } = await send(await activeTab(), { action: 'read' })
  if (!json) throw new Error('Choose Copy View in ShotGrid first.')
  parseView(json)
  return json
}

export function download(json: string) {
  const name = parseView(json).layout_name.replace(/[^\p{L}\p{N} _.-]/gu, '_').slice(0, 100)
  const link = document.createElement('a')
  link.download = name + '.json'
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not access the page library.'
}
