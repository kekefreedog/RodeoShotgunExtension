# ShotGridRodeoFx

Browser extension that improves the ShotGrid UI for Rodeo FX. Works on **Firefox** (MV3, ≥ 109) and **Chrome** (MV3, ≥ 137).

Active on `https://shotgun.rodeofx.com/*` and `https://rodeofx.shotgrid.autodesk.com/*`.

---

## Features

You can switch the following features on or off from the extension popup without reloading the page.

| Feature | Default | Description |
|---|---|---|
| **Darkest Mode** | on | Deeper blacks and blue accent on top of ShotGrid's dark theme |
| **Logo Replacement** | on | Replaces the ShotGrid logo with the Rodeo FX logo (light/dark aware) |
| **Loading Progress Bar** | on | Shows loading progress at the bottom of the frame |
| **Rounded Corners** | on | Softens the corners of controls and panels |
| **Note Styling & Auto-Resize** | on | Styles the Notes editor and fits the text with one line to spare |
| **Live Markdown Preview** | on | Previews Markdown while keeping every character editable, even with auto-resize off |
| **Full-Screen Widget Refresh** | on | Adds a refresh button beside the exit icon on supported full-screen widgets |
| **Copy Cell Button** | on | Copies the full value and moves the button outside truncated cells |
| **Copy Field Name Button** | on | Copies a column's API field name |
| **Dev Copy Button** | off | Copies a cell's entity as a code snippet in the selected language |
| **Secret** | on | Click a user's avatar ten times for a surprise |

The Notes preview supports `*italics*` or `_italics_`, `**bold**` or `__bold__`, `***bold italics***`, `> quotes`, `# headings`, `~~strikethrough~~`, inline code and `---` dividers. Put three backticks (```` ``` ````) on separate lines around a code block. Markdown inside the block stays literal. The extension leaves the saved text untouched.

In full screen, **Refresh widget** reloads project lists and grids in place. Widgets without a query reload method reopen in full screen and may reset temporary view settings.

The review player also hides QC pipeline-step groups and adds a **No QC Versions** button to copy a filter string.

## Page templates

At the bottom of the popup, choose one of three actions.

| Action | What it does |
| --- | --- |
| **Copied Pages Saved** | Open the searchable library. Use **Save Current Copied Page** to archive the current native copy. Click a thumbnail to inspect a layout, its widgets, conditions and technical information. |
| **Import Copied Page** | Choose a trusted JSON file in a separate tab. Review its layout and choose **Load for paste**, **Save to library**, or both. |
| **Export Copied Page** | Download ShotGrid’s current **Copy View** as native JSON, ready for Toolkit or another editor. No library save is required. |

The **⋮** menu offers preview, load, favorites, rename, duplicate, replace, export and delete. Rename changes the name used when exporting and pasting. Replacing a saved layout preserves an explicit rename and favorite status.

To change project filters, export the JSON, open **Production → ShotGrid templates** in Rodeo Toolkit 2, review the edits and download the result. Import it from the destination ShotGrid tab. **Load for paste** stages the file in that tab and asks before replacing a different copy. Return to ShotGrid, reopen the view menu in Design Mode, choose **Paste View** and review the new tab before saving.

One file holds one tab, including all its widgets. The library stays in the current browser profile and is shared by people using that profile. Export backups before removing the extension. Files can contain names, filters and site identifiers. Only import trusted JSON from the same ShotGrid site. See [storage and recovery](doc/template/shotgrid-view-copy-paste.md#add-on-design).

---

## Setup

Use the Node.js version in `.nvmrc` (24.22.1). With nvm, run

```sh
nvm install
npm ci
```

---

## Scripts

### Build and test

- `npm run build` type-checks the project and builds the unpacked extension in `public/`.
- `npm test` runs the popup tests with mocked extension storage in headless Chrome and Firefox.
- `npm run test:e2e` builds and loads the extension in both browsers against a simulated ShotGrid page. Chrome also checks live popup changes and persistence after reload.

### `npm run watch:firefox`
Builds the extension, launches **Firefox** with the extension loaded at `rodeofx.shotgrid.autodesk.com`. Vite watches for file changes and rebuilds automatically; Firefox reloads the extension on each rebuild.

### `npm run watch:chrome`
Same but launches **Chrome** via web-ext CDP (works with Chrome ≥ 137). Chrome shows a one-time "unsupported flag" info bar on startup — cosmetic, can be dismissed.

> Both watch commands use persistent dev profiles (`.firefox-dev-profile/`, `.chrome-dev-profile/`) stored at the project root and gitignored.

### `npm run bundle:firefox`
Full production build → `releases/firefox/shotgridrodeofx-firefox-v{version}.xpi`

### `npm run bundle:chrome`
Full production build → `releases/chrome/shotgridrodeofx-chrome-v{version}.zip`

---

## Loading the unpacked extension manually

### Firefox
1. Go to `about:debugging#/runtime/this-firefox`
2. **Load Temporary Add-on…** → select `public/manifest.json`

### Chrome
1. Go to `chrome://extensions/` → enable **Developer mode**
2. **Load unpacked** → select the `public/` folder

> Run a bundle command first to populate `public/`.

---

## Project structure

```
src/
  shared/
    types.ts                  # FeatureSettings type, defaults, popup metadata
    view-layout.ts            # Native Copy View validation
    view-preview.ts           # Layout, fields and filter analysis
  content-script/
    index.tsx                 # Orchestrator — reads storage, wires features
    widget-refresh.ts         # Standalone page script for full-screen dashboard widgets
    utils.ts                  # Shared helpers (getLogoUrl, waitForElements)
    index.scss                # ShotGrid UI fixes and feature styles
    dark-theme.scss           # Enhanced dark theme CSS variables
    features/
      view-slot.ts            # Guarded copy, stage and undo
      dark-theme.ts           # Darkest mode toggle
      logo.ts                 # Logo replacement toggle
      qc-groups.ts            # QC group hiding toggle
      no-qc-button.ts         # No QC Versions button toggle
      note-editor.ts          # Notes card detection and auto-resize
      note-markdown.ts        # Live Markdown preview
  background/
    index.ts                  # MV3 service worker
  popup/
    index.html                # Popup entry point
    index.tsx                 # React mount
    component.tsx             # Popup UI — feature toggle list
    ViewLibrary.tsx           # Page actions and saved template submenu
    ViewTransfer.tsx          # Import, replacement confirmation and feedback
    TemplatePreview.tsx       # Thumbnails and widget details
    view-store.ts             # Native downloads, local records and tab messages
    view-library.scss         # Library and import styles
    Switch.tsx                # Reusable toggle switch component
    style.scss                # Popup dark UI styles
static/
  manifest.json               # Unified MV3 manifest (Firefox + Chrome)
  manifestv2.json             # Mirror — kept for version bump script
  icon-*.png / logo-*.png     # Extension icons and RodeoFX logos
public/                       # Compiled output — gitignored, rebuilt by scripts
releases/
  firefox/ / chrome/          # Packaged releases — gitignored
assets/                       # Design source files (PSD originals) — not packaged
```

---

## Adding a new feature switch

Each feature is a self-contained module. Four steps:

### 1. Declare the setting — `src/shared/types.ts`

```ts
// Add to the type:
export type FeatureSettings = {
  // ...existing...
  myFeature: boolean
}

// Add to defaults:
export const DEFAULT_SETTINGS: FeatureSettings = {
  // ...existing...
  myFeature: true,
}

// Add to popup metadata:
export const FEATURE_DEFS = [
  // ...existing...
  {
    key:         'myFeature' as const,
    label:       'My Feature',
    description: 'Short description shown in the popup',
  },
]
```

### 2. Create the feature module — `src/content-script/features/my-feature.ts`

Export `enable()` and `disable()`. Every DOM change made in `enable()` must be reversed in `disable()`.

```ts
export function enable(): void {
  document.body.classList.add('rdo-my-feature')
}

export function disable(): void {
  document.body.classList.remove('rdo-my-feature')
}
```

### 3. Register it — `src/content-script/index.tsx`

```ts
import * as MyFeature from './features/my-feature'

const FEATURES: Record<keyof FeatureSettings, ...> = {
  // ...existing...
  myFeature: MyFeature,
}
```

### 4. Add CSS (optional) — `src/content-script/index.scss`

For togglable styles, scope them to the body class your feature adds:

```scss
body.rdo-my-feature .some-shotgrid-selector {
  // your overrides
}
```

For styles that are always active (not tied to the toggle), add them directly to `index.scss` without the body class guard.

---

The popup toggle, storage persistence, and live reload are handled automatically by the orchestrator in `index.tsx`.
