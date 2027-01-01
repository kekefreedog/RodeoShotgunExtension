import React, { useEffect, useRef, useState } from 'react'
import { MAX_BYTES, parseView, type ViewReply } from '../shared/view-layout'
import { Icon, TemplatePreview } from './TemplatePreview'
import { activeTab, message, save, send, template, type Template } from './view-store'

export function Dialog({ title, cancel, children }: { title: string; cancel: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = ref.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} className="view-dialog" onCancel={cancel}
      onClick={event => { if (event.target === event.currentTarget) cancel() }}>
      <div>
        <header><h3>{title}</h3>
          <button className="icon-btn" aria-label="Close" onClick={cancel}><Icon name="close" /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

interface Replacement {
  tab: number
  expected: string
  previous: string
  next: Template
}

// A popup follows the active tab. An import stays bound to its original
// destination even though the file picker now occupies a separate tab.
export function useTransfer(target?: number | null) {
  const [slot, setSlot] = useState<(ViewReply & { tab: number })>()
  const [pending, setPending] = useState<Replacement>()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let mounted = true
    if (target !== null) {
      const probe = async () => {
        const tab = target ?? await activeTab()
        const info = await send(tab, { action: 'status' })
        if (mounted) setSlot({ ...info, tab })
      }
      void probe().catch(() => { if (mounted) setSlot(undefined) })
    }
    return () => { mounted = false }
  }, [target])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setStatus('')
    try {
      await action()
    } catch (error) {
      setStatus(message(error))
    } finally {
      setBusy(false)
    }
  }

  async function stage(next: Template, tab: number, expected: string | null) {
    if (target === undefined && tab !== await activeTab()) throw new Error('Active tab changed. Please load again.')
    await send(tab, { action: 'stage', json: next.json, expected })
    setSlot({ tab, hasCopy: true, site: next.view.site_urn, undo: true })
    setStatus('Ready to paste “' + next.view.layout_name + '”. Reopen the ShotGrid view menu in Design Mode and choose Paste View.')
  }

  function load(next: Template) {
    return run(async () => {
      if (target === null) throw new Error('Open the import from a ShotGrid tab to load this page.')
      const tab = target ?? await activeTab()
      const info = await send(tab, { action: 'status' })
      if (info.site && info.site !== next.view.site_urn) throw new Error('This page belongs to another ShotGrid site.')
      const { json } = await send(tab, { action: 'read' })
      if (json != null && json !== next.json) {
        let previous = 'the current copy'
        try { previous = '“' + parseView(json).layout_name + '”' } catch { /* Allow recovery of a malformed copy. */ }
        setPending({ next, tab, expected: json, previous })
      } else {
        await stage(next, tab, json ?? null)
      }
    })
  }

  const feedback = <>
    {(status || slot?.undo) && <div className="view-feedback">
      {status && <p role="status">{status}</p>}
      {slot?.undo && <button className="text-btn" disabled={busy} onClick={() => run(async () => {
        if (target === undefined && slot.tab !== await activeTab()) throw new Error('Return to the original ShotGrid tab.')
        await send(slot.tab, { action: 'undo' })
        const info = await send(slot.tab, { action: 'status' })
        setSlot({ ...info, tab: slot.tab })
        setStatus('Restored the previous copy.')
      })}>Undo last load</button>}
    </div>}
    {pending && <Dialog title="Replace ShotGrid copy?" cancel={() => setPending(undefined)}>
      <p>Replace {pending.previous} with “{pending.next.view.layout_name}” in the ShotGrid copy slot?</p>
      <footer>
        <button onClick={() => setPending(undefined)}>Cancel</button>
        <button className="primary" onClick={() => {
          setPending(undefined)
          void run(() => stage(pending.next, pending.tab, pending.expected))
        }}>Replace copy</button>
      </footer>
    </Dialog>}
  </>
  return { slot, busy, run, load, feedback, setStatus }
}

export function ImportView({ destination }: { destination?: number }) {
  const id = destination ?? Number(location.hash.split('=')[1])
  const target = Number.isSafeInteger(id) && id >= 0 ? id : null
  const { busy, run, load, slot, setStatus, feedback } = useTransfer(target)
  const [page, setPage] = useState<Template>()
  const [saved, setSaved] = useState(false)
  const chooser = useRef<HTMLInputElement>(null)
  const foreign = slot?.site && page && slot.site !== page.view.site_urn

  function inspect(file: File) {
    setPage(undefined)
    setSaved(false)
    void run(async () => {
      if (file.size > MAX_BYTES) throw new Error('Choose a JSON file up to 4 MiB.')
      setPage(template(await file.text()))
    })
  }

  return (
    <main className="view-tools view-import">
      <header className="view-top"><Icon name="import" /><h1>Import Copied Page</h1></header>
      <div className="view-file">
        <p>Choose a trusted JSON export from ShotGrid or Rodeo Toolkit. Preview it here before saving or loading.</p>
        <input ref={chooser} hidden type="file" aria-label="Page JSON" accept=".json,application/json"
          onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) inspect(file)
          }} />
        <button disabled={busy} className={page ? '' : 'primary'} onClick={() => chooser.current?.click()}>
          <Icon name="import" />{page ? 'Choose another file' : 'Choose JSON file'}
        </button>
        {!page && <small>One copied tab · Up to 4 MiB</small>}
      </div>
      {page && <>
        <h2>{page.view.layout_name}</h2>
        <TemplatePreview view={page.view} preview={page.preview} />
        <p className="view-target">{!slot ? 'To paste, open the import from a ShotGrid tab or load a saved copy there.'
          : foreign ? 'This page belongs to a different site. You can still save it locally.'
            : 'Load into the original ShotGrid tab' + (slot.site ? ' · ' + slot.site : '')}</p>
        <footer className="view-buttons">
          <button disabled={busy || saved} onClick={() => run(async () => {
            await save({ json: page.json, saved: Date.now() })
            setSaved(true)
            setStatus('Saved in Copied Pages Saved on this browser.')
          })}><Icon name={saved ? 'check' : 'library'} />{saved ? 'Saved' : 'Save to library'}</button>
          <button className="primary" disabled={busy || !slot || !!foreign} onClick={() => load(page)}>
            <Icon name="paste" />Load for paste
          </button>
        </footer>
      </>}
      {feedback}
    </main>
  )
}
