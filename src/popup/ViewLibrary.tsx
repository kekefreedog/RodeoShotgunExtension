import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import browser from 'webextension-polyfill'
import { LIBRARY_PREFIX, parseView, type SavedView } from '../shared/view-layout'
import { count, Icon, Layout, TemplatePreview } from './TemplatePreview'
import { Dialog, useTransfer } from './ViewTransfer'
import { activeTab, currentCopy, download, entry, save, type Entry } from './view-store'

export { ImportView } from './ViewTransfer'

type Action =
  | { kind: 'menu' | 'rename' | 'delete'; item: Entry }
  | { kind: 'replace'; item: Entry; json: string }

function More({ item, open }: { item: Entry; open: (action: Action) => void }) {
  return <button aria-label={'Actions for ' + item.view.layout_name} aria-haspopup="dialog"
    className="icon-btn more-btn" onClick={() => open({ kind: 'menu', item })}><Icon name="more" /></button>
}

export default function ViewLibrary({ children }: { children?: React.ReactNode }) {
  const { busy, run, load, slot, setStatus, feedback } = useTransfer()
  const [records, setRecords] = useState<Record<string, SavedView>>({})
  const [screen, setScreen] = useState('home')
  const [search, setSearch] = useState('')
  const [action, setAction] = useState<Action>()
  const open = screen !== 'home'
  const homeY = useRef(0)
  const listY = useRef(0)
  const scroller = useRef<HTMLDivElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const libraryButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let mounted = true
    let revision = 0
    function refresh() {
      const current = ++revision
      browser.storage.local.get(null).then(values => {
        if (mounted && revision === current) {
          setRecords(Object.fromEntries(Object.entries(values).filter(([key]) => key.startsWith(LIBRARY_PREFIX))) as Record<string, SavedView>)
        }
      }).catch(() => { if (mounted) setStatus('Could not read saved pages in this browser.') })
    }
    function changed(changes: Record<string, unknown>, area: string) {
      if (area === 'local' && Object.keys(changes).some(key => key.startsWith(LIBRARY_PREFIX))) refresh()
    }
    browser.storage.onChanged.addListener(changed)
    refresh()
    return () => {
      mounted = false
      browser.storage.onChanged.removeListener(changed)
    }
  }, [setStatus])

  // Keep the extension popup narrow for settings, and allow more space for previews.
  useLayoutEffect(() => {
    document.body.classList.toggle('show-library', open)
    if (open) {
      window.scrollTo(0, 0)
      backButton.current?.focus({ preventScroll: true })
      if (scroller.current) scroller.current.scrollTop = screen === 'library' ? listY.current : 0
    } else if (homeY.current) {
      window.scrollTo(0, homeY.current)
      libraryButton.current?.focus({ preventScroll: true })
    }
    return () => document.body.classList.remove('show-library')
  }, [open, screen])

  // Delay layout analysis until the submenu is opened.
  const entries = useMemo(() => {
    const items: Entry[] = []
    if (open) {
      for (const [key, record] of Object.entries(records)) {
        try { items.push(entry(key, record)) } catch { /* Retain unreadable records for recovery. */ }
      }
      items.sort((a, b) => (b.record.updated ?? b.record.saved) - (a.record.updated ?? a.record.saved))
    }
    return items
  }, [open, records])
  const total = Object.keys(records).length
  const selected = entries.find(item => item.key === screen)
  const filtered = entries.filter(item => [item.view.layout_name, ...item.preview.widgets.flatMap(w => [w.title, w.entity])]
    .some(label => label.toLowerCase().includes(search.trim().toLowerCase())))

  function navigate(next: string) {
    if (!open) homeY.current = window.scrollY
    if (screen === 'library') listY.current = scroller.current?.scrollTop ?? 0
    setAction(undefined)
    setStatus('')
    setScreen(next)
  }

  async function persist(record: SavedView, key?: string) {
    const item = await save(record, key)
    setRecords(previous => ({ ...previous, [item.key]: record }))
    return item
  }

  function perform(task: () => Promise<void>) {
    setAction(undefined)
    void run(task)
  }

  function saveCopy() {
    perform(async () => {
      const item = await persist({ json: await currentCopy(), saved: Date.now() })
      setSearch('')
      if (scroller.current) scroller.current.scrollTop = 0
      setStatus('Saved “' + item.view.layout_name + '” in this browser.')
    })
  }

  function actions(action: Action) {
    const { item } = action
    const { record, key, view } = item
    const cancel = () => setAction(undefined)
    async function checkSaved() {
      const current = (await browser.storage.local.get(key))[key] as SavedView | undefined
      if (!current || current.json !== record.json || current.updated !== record.updated || current.saved !== record.saved)
        throw new Error('This saved page changed. Please review it again.')
    }
    async function update(values: Partial<SavedView>) {
      await checkSaved()
      await persist({ ...record, ...values, updated: Date.now() }, key)
    }
    const label = view.layout_name

    if (action.kind === 'menu') return (
      <Dialog title={label} cancel={cancel}>
        <div className="view-menu">
          <button onClick={() => navigate(key)}><Icon name="eye" />Preview</button>
          <button disabled={!slot} onClick={() => { cancel(); void load(item) }}><Icon name="paste" />Load for paste</button>
          <button onClick={() => perform(async () => {
            await update({ favorite: !record.favorite })
            setStatus(record.favorite ? 'Removed from favorites.' : 'Added to favorites.')
          })}><Icon name="star" />{record.favorite ? 'Remove from favorites' : 'Add to favorites'}</button>
          <button onClick={() => setAction({ kind: 'rename', item })}><Icon name="edit" />Rename</button>
          <button onClick={() => perform(async () => {
            await persist({ json: record.json, label: label + ' (Copy)', saved: Date.now() })
            navigate('library')
            setSearch('')
            setStatus('Created “' + label + ' (Copy)”.')
          })}><Icon name="duplicate" />Duplicate</button>
          <button disabled={!slot?.hasCopy} onClick={() => perform(async () => {
            setAction({ kind: 'replace', item, json: await currentCopy() })
          })}><Icon name="replace" />Replace with current</button>
          <button onClick={() => perform(async () => download(item.json))}><Icon name="export" />Export JSON</button>
          <button className="danger" onClick={() => setAction({ kind: 'delete', item })}><Icon name="trash" />Delete</button>
        </div>
      </Dialog>
    )

    if (action.kind === 'rename') return (
      <Dialog title="Rename saved page" cancel={cancel}>
        <form onSubmit={event => {
          event.preventDefault()
          const name = String(new FormData(event.currentTarget).get('name')).trim()
          if (name) perform(async () => {
            await update({ label: name })
            setSearch('')
            setStatus('Renamed to “' + name + '”.')
          })
        }}>
          <input aria-label="Page name" name="name" defaultValue={label} autoFocus required pattern=".*\S.*" />
          <p>Exports and pasted copies will use this name.</p>
          <footer><button type="button" onClick={cancel}>Cancel</button><button className="primary">Rename</button></footer>
        </form>
      </Dialog>
    )

    const replacement = action.kind === 'replace' ? action.json : null
    return (
      <Dialog title={replacement ? 'Replace saved page?' : 'Delete saved page?'} cancel={cancel}>
        <p>{replacement ? 'Replace the saved layout of “' + label + '” with the current copy of “' + parseView(replacement).layout_name + '”?'
          : 'Remove “' + label + '” from this browser? This cannot be undone.'}</p>
        <footer>
          <button onClick={cancel}>Cancel</button>
          <button className={replacement ? 'primary' : 'destructive'} onClick={() => perform(async () => {
            if (replacement) {
              if (await currentCopy() !== replacement) throw new Error('The ShotGrid copy changed. Please review it again.')
              await update({ json: replacement })
              setStatus('Replaced the saved layout.')
            } else {
              await checkSaved()
              await browser.storage.local.remove(key)
              setRecords(previous => {
                const remaining = { ...previous }
                delete remaining[key]
                return remaining
              })
              navigate('library')
              setStatus('Deleted “' + label + '” from this library.')
            }
          })}>{replacement ? 'Replace saved page' : 'Delete page'}</button>
        </footer>
      </Dialog>
    )
  }

  if (!open) return <>
    {children}
    <section className="view-tools view-home" aria-label="Page templates">
      <h2 className="feature-category">Page templates</h2>
      <button ref={libraryButton} className="open-library" onClick={() => navigate('library')}>
        <Icon name="library" /><span>Copied Pages Saved<small>Browse and manage your templates</small></span>
        <b className="view-count">{total}</b><Icon name="next" />
      </button>
      <button disabled={busy} onClick={() => run(async () => {
        const tab = await activeTab()
        await browser.tabs.create({ url: browser.runtime.getURL('popup/index.html#import=' + tab) })
      })}>
        <Icon name="import" /><span>Import Copied Page<small>Preview a JSON file and load or save it</small></span>
      </button>
      <button disabled={busy || !slot?.hasCopy} onClick={() => run(async () => download(await currentCopy()))}>
        <Icon name="export" />
        <span>Export Copied Page<small>{slot?.hasCopy ? 'Download the current copy as JSON' : 'Use Copy View in ShotGrid first'}</small></span>
      </button>
      {feedback}
    </section>
  </>

  return (
    <section className="view-tools view-library" aria-label="Saved pages" onKeyDown={event => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) navigate(selected ? 'library' : 'home')
    }}>
      <header className="view-top">
        <button ref={backButton} className="icon-btn" aria-label={selected ? 'Back to saved pages' : 'Back to settings'}
          onClick={() => navigate(selected ? 'library' : 'home')}><Icon name="back" /></button>
        <h1>{selected ? selected.view.layout_name : 'Copied Pages Saved'}</h1>
        {selected ? <More item={selected} open={setAction} /> : <b className="view-count">{total}</b>}
      </header>
      {!selected && <div className="view-controls">
        <button className="primary save-copy" disabled={busy || !slot?.hasCopy} onClick={saveCopy}>
          <Icon name="plus" />Save Current Copied Page
        </button>
        {!slot?.hasCopy && <small>Use Copy View in a ShotGrid tab to save a new page.</small>}
        <label><Icon name="search" /><input type="search" aria-label="Search templates" placeholder="Search pages and widgets"
          value={search} onChange={event => setSearch(event.target.value)} /></label>
      </div>}
      <div className="view-scroll" ref={scroller}>
        {selected ? <TemplatePreview view={selected.view} preview={selected.preview} saved={selected.record.saved} /> : <>
          {total > entries.length && <p className="view-muted">{total - entries.length} unreadable. Stored copies were preserved.</p>}
          {!filtered.length && <div className="view-empty">
            <Icon name="library" />
            <strong>{search ? 'No matching pages' : 'Your library is empty'}</strong>
            <p>{search ? 'Try another page or widget name.' : 'Save your current copy above or import a JSON file from Page templates.'}</p>
          </div>}
          {[true, false].map(favorite => {
            const group = filtered.filter(item => !!item.record.favorite === favorite)
            return group.length > 0 && <section key={String(favorite)}>
              <h2>{favorite ? 'Favorites' : 'All templates'}</h2>
              {group.map(item => <article className="view-card" key={item.key}>
                <button className="view-card-body" onClick={() => navigate(item.key)} aria-label={'Preview ' + item.view.layout_name}>
                  <Layout preview={item.preview} small />
                  <span>
                    <strong>{item.view.layout_name}</strong>
                    <span>{item.preview.type} · {count(item.preview.widgets.length, 'widget')}</span>
                    <small>{new Date(item.record.updated ?? item.record.saved).toLocaleString()}</small>
                  </span>
                </button>
                <More item={item} open={setAction} />
              </article>)}
            </section>
          })}
        </>}
      </div>
      {selected && <footer className="view-buttons">
        <button disabled={busy} onClick={() => run(async () => download(selected.json))}><Icon name="export" />Export JSON</button>
        <button className="primary" disabled={busy || !slot} onClick={() => load(selected)}><Icon name="paste" />Load for paste</button>
      </footer>}
      {!selected && <p className="view-local">Saved in this browser profile. Export backups before removing the add-on.</p>}
      {selected && !slot && <p className="view-local">Open the add-on on a ShotGrid tab to load this page.</p>}
      {feedback}
      {action && <React.Fragment key={action.kind}>{actions(action)}</React.Fragment>}
    </section>
  )
}
