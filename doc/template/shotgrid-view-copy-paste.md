# How ShotGrid copies a view and how the add-on reuses it

**Investigation date** 1 January 2027 · **Browser** Firefox on macOS · **Extension baseline** ShotGridRodeoFx 3.1.0 at `7853444`

**A saved JSON file can become a native ShotGrid tab.** We exported the Playlists view from My Coordo Dashboard, renamed it, swapped its first two columns, and put the edited JSON in Firefox. Choosing **Paste View** created **Playlists · Test (Copy)** beside the original. The new tab showed the same three playlists with **Playlist Name** before **Project**.

The useful integration point is one string in the ShotGrid page's `localStorage`, under **`CopyPasteTabLayout`**. The add-on can archive that value and prepare a new copy for the native paste command. ShotGrid can handle creating the tab, rendering data and saving the page. The live test ended in Design Mode before Save.

> **Scope.** The experiment covered one Playlist list view on the same page. Autodesk [documents copying views between projects on the same site](https://help.autodesk.com/cloudhelp/ENU/SG-Administrator/files/ar-display-options/SG_Administrator_ar_display_options_ar_global_defaults_html.html#copy-a-view). The browser key and JSON format are observations from this client build. Treat them as internal implementation details that may change.

[Live experiment](#live-experiment) · [Client behavior](#client-behavior) · [JSON structure](#json-structure) · [Offline reproduction](#offline-reproduction) · [Add-on design](#add-on-design) · [Verification plan](#verification-plan)

The [PM Dashboard analysis](./shotgrid-view-pm-dashboard.md) covers seven queries and six dividers. The [Booking analysis and PHP reader](#toolkit-php-reader-and-booking-capture) cover a third example with two Booking queries, distinct sorts and a fixed user reference.

## Live experiment

### What changed

| Observation | Before Copy View | After Copy View | After the edited value was pasted |
| --- | --- | --- | --- |
| Firefox Local Storage | No `CopyPasteTabLayout` entry | One JSON string, 6,740 UTF-8 bytes | Edited string, 6,748 UTF-8 bytes, still available |
| Dashboard | Original Playlists tab | Original tab unchanged | New selected tab and original both visible |
| First two columns | Project, Playlist Name | Project, Playlist Name | Playlist Name, Project |
| Results | Three playlists | Three playlists | Three playlists with the same month and day groups |

The macOS clipboard change counter stayed at 246 across the **native Copy View** click. We did not need the contents of the system clipboard to inspect the view. Later, the manual Storage Inspector edit used normal text copy and paste to transfer JSON. That was a separate operation.

Firefox Network Monitor initially showed a JavaScript chunk and an upload initiated by the Autodesk analytics SDK. Further uploads and an updates request appeared later. No identifiable page creation or page save request appeared during the copy. The upload body was not inspected. We cannot infer that the browser sent no data. The client also records analytics events for copying and pasting a tab.

### The exact edit

Only four JSON paths differed between the two files. The two array entries represent a single column swap.

| JSON path | Original | Test |
| --- | --- | --- |
| `layout_name` | `Playlists` | `Playlists · Test` |
| `widget_spec.children.list_content.settings.columns[0]` | `project` | `code` |
| `widget_spec.children.list_content.settings.columns[1]` | `code` | `project` |
| `date` | Original copy time | Fresh time in Unix milliseconds |

The test label contains a middle dot, so the edited value used 6,747 characters and 6,748 UTF-8 bytes. The entire `widget_spec.settings` subtree, including both filters, was equal in the two files. ShotGrid added the localized copy suffix itself. The JSON supplied only `Playlists · Test`.

### Reproduce the live workflow

1. On a page you can design, enter **Design Mode**. From the source tab's menu choose **Copy View**. This captures a single tab. The page name, other tabs and page sharing settings are separate.
2. In Firefox Developer Tools, open **Storage → Local Storage** and select the active ShotGrid origin. Find the exact key `CopyPasteTabLayout`. Use the full **Value** string, since the table preview can truncate long values.
3. Save the original string privately before editing. Parse a copy, change the desired fields and serialize it once. Keep the original site identifier and all unrelated properties. Give the prepared copy a fresh numeric `date`.
4. On the destination origin and in the same browser storage context, replace only that entry's value with the complete compact JSON. Confirm the edit and read it back. In this experiment we checked the full value against the test file and verified Firefox's parsed view.
5. Close and reopen the destination tab menu in Design Mode. Choose **Paste View** once. No page refresh was needed. The new tab appeared to the right of the tab whose menu was used.
6. Review the title, visible columns, records, filters, formatting and tab visibility. Save the page only if the result is wanted. To discard a test, remove just the newly added tab after checking its name. Canceling Design Mode can discard unrelated pending edits.

The direct Storage Inspector route was exercised live. The separate HTML editor and bookmark helper passed 17 checks in an isolated Firefox profile with a simulated site origin. Those checks covered file handling, edits, storage, rejection and undo. They did not exercise the bookmark on the production site or the packaged extension.

## Client behavior

The following observations came from inspecting the cached ShotGrid client code associated with the page. The function names are useful search terms for a future investigation. The add-on can operate without invoking these private functions.

| Stage | Observed client behavior | Consequence for an add-on |
| --- | --- | --- |
| Copy | `SG.Widget.Canvas.Tabs.copy_tab` gets the tab's display name, deep-copies its widget specification, handles the default filter and writes the result through the browser storage manager. | Ask the user to run Copy View before exporting. A selected tab and the last copied view can differ. |
| Cache write | The manager adds `date` with `Date.now()` and stores a JSON string under `CopyPasteTabLayout`. | This is one replaceable slot. Store the archive separately. |
| Cleanup | `init_local_storage_browser` registers a cutoff two calendar days before initialization. Startup cleanup compares that cutoff with the stored `date`. | An older copy can disappear on initialization. There is no demonstrated timer that fires exactly 48 hours after copying. Refresh the timestamp only on the prepared copy. |
| Menu | `can_paste_tab` reads the cached value, checks site identity, the presence of the layout name and project context. Tab eligibility also affects the menu. | Read the key again when opening the tool. A valid JSON string alone does not guarantee paste eligibility. |
| Paste | `paste_tab` checks eligibility again, reads the value, generates an internal child name, builds a display label and initializes permission group codes from the site's groups. | Do not assume the source tab's access rules follow it. Review visibility before saving. |
| Adaptation | `SG.Canvas.Tools.sanitizeWidgetSpecForPaste` walks the widget settings, resolves default filter placeholders and delegates project handling to `SG.FilterPanel.replace_project_in_filters`. It skips the `formatting_rules` branch in this traversal. | Preserve tokens and unknown branches. Verify formatting on a different page. |
| Rendering | The client creates the child specification, inserts the layout after the selected position, selects it and renders the page. | The JSON prepares a copy. The native paste creates the tab in Design Mode. Saving remains a separate user action. |

### Boundaries that matter

- **One site.** The client compares `site_urn` with its active site value. The tested host was `rodeofx.shotgrid.autodesk.com`. A hostname and a ShotGrid site URN serve different purposes. Keep the original URN intact.
- **One storage context.** Tabs must share the same origin and storage partition to see the same value. Another browser profile, container, private window or host can have a separate copy. The old Rodeo FX hostname and Autodesk hostname are distinct web origins. See [MDN on web storage](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API).
- **Project behavior.** Both filters in this example deliberately leave the top-level project condition disabled. Preserve that choice. For other files, the client can refuse a view bound to `context_entity_token: "current_project"` on a global page. Explicit values, project tokens and saved filters can follow different paths. Avoid a global search and replace of project IDs.
- **Page type.** Autodesk documents entity pages and excludes detail pages from this command. Hidden or disabled destination fields and statuses can affect results. A separate cache key, `CopyPasteCanvasWidget`, appeared in the client for individual canvas widgets. This experiment did not test that format.

## JSON structure

The [complete example](./shotgrid-view-playlists.example.json) preserves the observed tree, arrays, primitive types and optional fields. It replaces the site URN, person labels, studio, team field paths, page and column IDs, and timestamp. It is an offline fixture. The example URN deliberately cannot match a live ShotGrid site.

### Top level

| Property | Type | Meaning and edit policy |
| --- | --- | --- |
| `layout_name` | String | Base tab label. Let ShotGrid generate its copy suffix. |
| `site_urn` | String | Site identity. Preserve and compare with trusted destination information. |
| `widget_spec` | Object | Recursive widget tree with `type`, `settings` and `children`. Preserve unfamiliar keys. |
| `date` | Number | Milliseconds since the Unix epoch. Keep the archive's original date for provenance. |

The root type was `SG.Widget.EntityQuery.EntityQueryPage`, with `entity_type: "Playlist"` and `mode: "list"`. The tree held 17 widget nodes, including the root and six direct children. The exported data described the query and display. It contained no playlist result rows or other dashboard tabs.

| Under `widget_spec.children` | Observed type | Purpose |
| --- | --- | --- |
| `list_content` | `SG.Widget.NewGrid` | Active list columns, order, sizing, sort and pagination |
| `card_content` | `SG.Widget.EntityCardList` | Entity cards, title, thumbnail, fields and notes |
| `calendar_content` | `SG.Widget.Calendar` | Calendar and event field layouts |
| `sched_content` | `SG.Widget.EntityQuery.GanttWrapper` | Gantt and companion grid |
| `thumb_content` | `SG.Widget.ThumbnailGrid` | Thumbnail mode |
| `browser_content` | `SG.Widget.MasterDetail` | Master and detail browsing |

### List and sorting

The primary grid lives at `widget_spec.children.list_content.settings`. Its `columns` array is ordered. The object keys in `column_widths` do not define display order.

| Position | Field | Display label in the test | Explicit width |
| --- | --- | --- | --- |
| 1 | `project` | Project | Unspecified |
| 2 | `code` | Playlist Name | 331 px |
| 3 | `sg_status_list` | Status | 53 px |
| 4 | `sg_date_and_time` | Date and Time | Unspecified |
| 5 | `description` | Description | 352 px |
| 6 | `open_notes_count` | Open Notes Count | Unspecified |
| 7 | `created_by` | Created by | Unspecified |
| 8 | `created_at` | Date Created | Unspecified |

The table shows the original order. The grid also retains a width for `sg_status`, a field outside the visible eight. Wrapping settings contain extra fields too. Reordering should change only `columns`. Rebuilding every map from visible columns would discard information.

- The grid requests 50 records per page. Description wrapping is enabled.
- Both `widget_spec.settings.sorts` and the grid's `sorts` specify `sg_date_and_time` descending. A sort editor should update matching entries together and preserve secondary sorts.
- `widget_spec.settings.grouping` groups by month then day, both descending. These directions are independent of the list sort. `pivot_grouping` is a separate setting.
- The example has one enabled display-column formatting rule. It references a page and display column through nested objects and repeated numeric fields. The live edit preserved all four references. Remapping across pages is unverified.

### Active and saved filters

The UI showed one active filter. The JSON carried two independent condition trees. Their paths below are relative to `widget_spec.settings`.

| Filter | Path | ID | Selected | Leaf conditions |
| --- | --- | --- | --- | --- |
| Open Playlists | `filters` | 0 | Yes | 11 |
| Client Submission | `filter_panel_main_entity_type_settings.page_saved_filters[0]` | 1 | No | 10 |

Both trees combine the following groups with AND. The disabled project condition is included in the counts.

| Group | Open Playlists | Client Submission |
| --- | --- | --- |
| Project | Disabled, with `values: [null]` | Same |
| Studio and team | Studio matches OR current person is a coordinator OR current person is a project manager | Same |
| Project status | Excludes Completed, Lost and Delivered | Same |
| Playlist condition | `sg_status_list` equals `act` OR `new` | `code` contains `Client Submission` |
| Time | Date is in the current calendar month OR later than yesterday at midnight | Same |

The time clause can include past dates within this month and dates beyond the month. Reducing it to “upcoming” or “this month” would change results. The saved filter also replaces the playlist status clause with its name condition. It does not simply add another restriction to the active filter.

**Preservation rules for an editor**

- Keep nested AND and OR groups intact, including `qb_multivalued_condition_subgroup`. Preserve the distinction between string flags such as `active: "false"` and booleans such as `selected: false`. In JavaScript, the string `"false"` is truthy.
- Preserve the dynamic person token. This copy uses `type: "HumanUser"`, `id: 0` and `valid: "parent_entity_token"`. Its label contains a person's name. Keep the token object rather than substituting a fixed user ID. The saved filter includes an extra empty `subtype`.
- Retain relative date objects, including `date_token`, `relative_day`, `time` and `parser`. Avoid turning them into a fixed export date.
- When editing a shared studio or team criterion, show the matching paths in both trees and let the user choose which ones to change. Preserve `filter_states`, `filter_id`, `selected`, nulls and unknown fields.
- The client can write a default-filter placeholder in place of explicit conditions. The absence of `conditions` alone does not mean a filter is corrupt.

## Offline reproduction

Run the following command from the repository root with Node.js. It exercises the exact shape of the live edit against the anonymized example. It reads one file, writes no files and never connects to ShotGrid.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const text = readFileSync('doc/template/shotgrid-view-playlists.example.json', 'utf8')
const source = JSON.parse(text)
const edited = structuredClone(source)
const columns = edited.widget_spec.children.list_content.settings.columns

assert.deepEqual(columns.slice(0, 2), ['project', 'code'])
edited.layout_name = 'Playlists · Test'
columns.splice(0, 2, 'code', 'project')
edited.date = Date.now()

const restored = JSON.parse(JSON.stringify(edited))
assert.equal(restored.layout_name, 'Playlists · Test')
assert.deepEqual(restored.widget_spec.children.list_content.settings.columns.slice(0, 2),
  ['code', 'project'])
assert.deepEqual(restored.widget_spec.settings, source.widget_spec.settings)
assert.equal(restored.site_urn, source.site_urn)

// Reverse just the intended edits. Any other difference must fail this check.
restored.layout_name = source.layout_name
restored.date = source.date
restored.widget_spec.children.list_content.settings.columns.splice(0, 2, 'project', 'code')
assert.deepEqual(restored, source)
assert.deepEqual(source, JSON.parse(text))
console.log('Verified rename, column swap and preservation of all other fields.')
JS
```

The original capture stays private. The anonymized example above is sufficient for development and tests. A real user export can include people, internal field paths, project references and saved search criteria even when it contains no result rows.

## Toolkit PHP reader and Booking capture

The companion Rodeo Toolkit 2 class is `App\Library\Shotgun\Template\ViewTemplate`, in `app/Library/Shotgun/Template/ViewTemplate.php`. See `docs/app/ShotgunViewTemplate.md` in that repository for usage. The PHP code and the extension share a JSON format. The add-on and Toolkit exchange native files through explicit export and import actions.

| Example | Native root | Nodes | Display fields | Condition leaves | Enabled / total rules | Dynamic / fixed user references |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Playlists](./shotgrid-view-playlists.example.json) | Entity query | 17 | 8 | 21 | 1 / 1 | 4 / 0 |
| [PM Dashboard](./shotgrid-view-pm-dashboard.example.json) | Canvas | 45 | 77 | 123 | 13 / 35 | 9 / 0 |
| [Booking](./shotgrid-view-booking.example.json) | Canvas | 14 | 29 | 33 | 0 / 11 | 3 / 1 |

These are structural counts across the full widget tree, including inactive branches. A condition leaf has a path and relation. The total includes panel filters, saved filters and formatting conditions. Each sample has a synthetic site URN. The exact captures stayed outside the repositories.

### What Booking adds

The third Firefox capture contained 15,759 UTF-8 bytes. One canvas row holds three independent list widgets. The first and third both query Booking. A lookup by entity type alone would be ambiguous.

| Stack | Width | Entity | Fields | Saved state | Important differences |
| --- | ---: | --- | ---: | --- | --- |
| Left | 33% | Booking | 9 | Collapsed | Two current-person references and time criteria. No explicit query or list sort. |
| Middle | 33% | Task | 10 | Collapsed | One current-person reference, due date ascending in the grid, page size 25 and 11 disabled formatting rules. |
| Right | 34% | Booking | 10 | Expanded | A fixed HumanUser reference and a descending creation-date query sort. |

Both Booking displays keep a separate `filter_panel_sched_mode_settings` branch alongside the main filter panel, even in list mode. Their grid settings omit `records_per_page`. Preserve these differences when applying a field edit. A fixed person filter merits review when reusing the view for another team member. Changing the label does not change the referenced user.

### Integration contract

- Pass the exact native JSON string to `new ViewTemplate($json)`. The original bytes remain available through `toJson()`. An ordinary PHP application can also open a trusted template with `fromFile()`.
- Use `analyze()` for an ordered inventory and per-widget statistics. Each node has a literal `path`. Use that path to read an object, or extend it with `settings` and an existing field name for a targeted edit. Dotted names remain single keys.
- Use the new instance returned by `update($path, $value)`. The site and archive date stay intact. The class checks the placement of canvas children after each edit. Unknown widget types can still be inspected and edited without registering a renderer.
- Prepare the browser copy with `forPaste($destinationSiteUrn)` using an independently known site identity. The caller still controls storage access, conflict detection, undo, native Paste View and page Save.
- The add-on performs file operations locally. In the separate Toolkit editor, **Preview changes** sends the template, optional name and project choices to the signed-in Toolkit server for processing. The endpoint returns the edited JSON and a coverage report with private, no-store caching. It does not publish to ShotGrid.

The generic reader traverses named and indexed child collections. The toolkit's standalone test also uses an unfamiliar root type and a display that has never been observed in the live captures. An unknown widget's settings can be preserved without making assumptions about its rendering. The generic reader cannot validate all site-specific fields.

## Add-on design

The **Page templates** section sits beneath the feature switches. On opening, the popup checks copy availability and undo status. The native JSON stays in ShotGrid until the user requests a copy operation.

### User workflow

1. Select **Copy View** in Design Mode. Choose **Export Copied Page** in the add-on for an exact native JSON download. The export action is disabled when the ShotGrid slot is empty.
2. To keep the template in this profile, choose **Copied Pages Saved → Save Current Copied Page**. Each save creates a separate entry. Search by page name, widget title or entity. Click the thumbnail or name for a larger preview. Use **⋮** for favorites, rename, duplicate, replace with current, export, delete or load.
3. For project edits, open **Production → ShotGrid templates** in Rodeo Toolkit 2 at `/en/shotgun/templates/`. Choose **Import JSON**, optionally rename the view and select projects. Choose **Preview changes**, inspect the individual widget results, then **Download JSON**.
4. From the destination ShotGrid tab, choose **Import Copied Page** in the add-on. The file picker runs in a separate extension tab so the popup may close. Only the original destination tab ID travels in the URL fragment. Selecting a file opens a local preview. It changes neither storage location.
5. Choose **Save to library** to keep an independent copy. Choose **Load for paste** to stage the JSON in the original ShotGrid tab. Either action works independently. A valid foreign-site file can be archived but cannot be staged on the wrong site. If prompted, review both names before choosing **Replace copy**.
6. When the popup says **Ready to paste**, reopen the view menu in Design Mode and choose **Paste View**. Review the new tab before saving. **Undo last load** restores the previous raw copy or an empty slot while the same document is open, provided the staged copy is still current. It cannot remove a pasted tab.

### Preview and storage behavior

The thumbnails and full previews use the same local diagram. The renderer follows canvas row references, column widths and stack order. It reads wrapper titles, RGB colors, approximate heights, collapsed headers and dividers. Record rows are schematic. The add-on makes no request for ShotGrid records. Unknown widgets receive a generic representation. For an entity query with multiple saved display modes, only the active display contributes visible fields.

Expand **Widget details** for displayed columns, **Filter conditions** for query leaves and **Technical information** for the site, root type and copy date. Condition counts include disabled conditions and saved filters. They exclude formatting rules. The example PM Dashboard therefore shows 86 query conditions, while the structural analysis counts 123 leaves including 37 formatting conditions.

An existing record containing only `json` and `saved` still works. Optional `favorite`, `updated` and `label` values live beside the original JSON. A renamed entry uses its label for `layout_name` when exporting or staging. Favorites and timestamps never become ShotGrid fields. **Replace with current** keeps the saved entry's ID, explicit label and favorite flag. It asks for confirmation and rechecks the native copy and saved record before writing. **Delete** removes only the chosen local entry.

Toolkit’s `ProjectScope::apply()` walks the validated widget tree. It replaces positive project constraints and adds missing ones to recognized queries, including saved and panel filters. It combines project choices using OR and retains unrelated conditions, exclusions and formatting. Project records use numeric IDs. Custom links such as `sg_project` and `sg_projects_1` are inferred from the query. A skipped tree remains unchanged. Scope changes are explicit and can supersede a disabled project filter in the original capture.

### Implementation

| Module | Responsibility |
| --- | --- |
| [ViewLibrary](../../src/popup/ViewLibrary.tsx) | Popup actions, searchable submenu, favorites and confirmed library edits |
| [ViewTransfer](../../src/popup/ViewTransfer.tsx) | Import tab, destination selection, confirmation and guarded undo |
| [View store](../../src/popup/view-store.ts) | Archive entries, renamed exports and internal tab messages |
| [Preview analyzer](../../src/shared/view-preview.ts) and [renderer](../../src/popup/TemplatePreview.tsx) | Layout, field and filter summaries, thumbnails and detailed preview |
| [Native file validation](../../src/shared/view-layout.ts) | Parse the envelope, enforce the 4 MiB limit, validate widget types and resolve canvas placements |
| [Content script](../../src/content-script/index.tsx) | Accept requests from this extension’s popup and import document on matched tabs |
| [ViewSlot](../../src/content-script/features/view-slot.ts) | Read and stage the native key, compare before replacing, verify writes and undo |
| [Site identifier](../../src/content-script/widget-refresh.ts) | Answer a synchronous site lookup in the page world, without passing a template through the DOM |
| [Browser tests](../../e2e/view-library.e2e.ts) | Exercise independent library storage, reload and the native handoff against a simulated ShotGrid page |

### Storage ownership

| Location | Suitable contents | Lifetime and pitfalls |
| --- | --- | --- |
| ShotGrid's `window.localStorage` | The single native `CopyPasteTabLayout` key | Shared with other tabs in the same storage context. Native copy or cleanup may replace or remove it. |
| Extension memory | One guarded undo record | Lost when the destination tab reloads, closes or leaves the document. |
| User-selected JSON files | Exact archives and separately named edits | Portable across sessions. Keep private exports out of source control. |
| `browser.storage.sync` | Feature toggle and small UI preferences | The popup already writes settings here. Avoid syncing full view payloads. |
| `browser.storage.local` | One entry per `view-layout:<uuid>`, containing the JSON string and save time | Persists across restarts in an installed profile. Shared by users of that browser profile, subject to quota and removable with the extension. Export independent backups. |

The content script is the natural place to work with the page's storage. A popup has an extension origin. Chrome [documents the storage distinction](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies#persistence), and Mozilla describes [extension-owned storage areas](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage). Verify both browsers in the packaged add-on before relying on equivalent behavior.

Read the key when the user asks to export. The browser's [storage event](https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event) fires in other documents sharing the storage area. A listener in the same document can miss ShotGrid's own Copy View action. Cross-tab events are useful for invalidating a preview, but always read again before writing.

### Import and recovery rules

1. Read only the chosen file and the exact native key. Parse the file as JSON data. Treat strings as text when rendering a preview. Reject invalid JSON, dangerous object keys, invalid numeric timestamps, empty names and unsupported widget shapes before changing anything.
2. Validate the complete widget tree. Unknown widget classes can be archived when they have valid types and children. The editor reports unsupported project relationships.
3. Check both the active web origin and the incoming site URN against a trusted destination. The add-on reads the active site from the page. If unavailable, it uses the site of a validated native copy already present in the destination tab. If the identity is unknown or differs, stop. Never rewrite a foreign URN to make it pass.
4. Keep library metadata, labels and version numbers outside the native object. For an exact archive, export the raw string. For edits, clone the parsed object and change only selected paths. Preserve arrays, unknown settings and primitive types. Use one `JSON.stringify` on the object when staging.
5. Save the previous raw value, including the distinction between an absent key and a stored string. After the user confirms, check it again. If another tab changed it, show the new name and ask the user to review again.
6. Set only `CopyPasteTabLayout`, then compare the entire string read back with the intended string. Handle blocked storage, quota errors and competing writes. A read, comparison and write are separate operations. Never claim atomicity or overwrite a newer copy during recovery.
7. For undo, compare the current value with the recorded staged string. If equal, restore the previous raw value or remove just that key when it was previously absent. Verify the result. If unequal, keep the newer value.
8. Keep live payloads out of logs, telemetry, browser sync and test snapshots. No new clipboard-read permission, ShotGrid API token, network upload or direct Firefox database editing is needed for the add-on file workflow.

### Example of a reversible storage write

The essential operations are `window.localStorage.getItem('CopyPasteTabLayout')` and `window.localStorage.setItem('CopyPasteTabLayout', serialized)` in the ShotGrid origin. Pass the storage object as an argument so the same logic can run against an in-memory test double.

This example covers the storage step **after** validation, site verification and user confirmation. The caller supplies the value seen during preview as `expected` and keeps the returned undo function in memory. An absent key has the value `null`. The caller must handle read, write and quota errors, and avoid reporting success if verification fails.

```js
function stageView(store, expected, validatedView, now = Date.now()) {
  const key = 'CopyPasteTabLayout'
  const next = JSON.stringify({ ...validatedView, date: now })
  if (store.getItem(key) !== expected) {
    throw new Error('The copied view changed. Review it again.')
  }

  store.setItem(key, next)
  if (store.getItem(key) !== next) {
    throw new Error('Could not verify the prepared copy.')
  }

  let pending = true
  return function undo() {
    if (!pending || store.getItem(key) !== next) {
      throw new Error('Undo stopped to preserve the current copy.')
    }
    if (expected === null) store.removeItem(key)
    else store.setItem(key, expected)
    pending = false
    if (store.getItem(key) !== expected) {
      throw new Error('Could not verify the restored copy.')
    }
  }
}
```

The check protects against changes detected before the write or undo. It cannot lock a web storage key across tabs. If a read-back differs, show the current state and offer a fresh preview. A blind retry could destroy a newer native copy.

## Verification plan

| Scenario | Expected check | Evidence |
| --- | --- | --- |
| Native copy and edited paste in Firefox | Name changes, first columns swap, original remains, three results render | Passed live in Design Mode |
| Offline editor and bookmark helper | Exact export, reimport, edits, preservation, validation, undo and conflict handling | 17 checks passed in a separate Firefox profile with simulated origin |
| Original vs edited JSON | Only name, timestamp and first two column entries differ | Verified against the private capture |
| Firefox and Chrome extension builds | Save to library, reload the popup, stage the copy and leave Paste and Save untouched | Passed against simulated ShotGrid pages in isolated browsers |
| Same-site transfer to another project | Destination fields, statuses, token behavior, formatting and visibility reviewed | Native workflow documented by Autodesk, edited transfer untested |
| Save, reopen and inspect | Pasted view survives reload with expected data and access rules | Untested, requires a suitable page and explicit save |
| Negative cases | Empty key, malformed file, wrong site, unknown widget, stale copy and concurrent replacement | Automated slot and popup checks. Browser-specific quota limits still need manual verification |
| Canvas views | Check wrapper references, query settings and ordering | [PM Dashboard](./shotgrid-view-pm-dashboard.md) captured and tested offline. Live canvas paste remains untested. |

Run `npm test` and `npm run test:e2e` in the add-on. The three example files also passed an offline round trip through the Toolkit preview controller, add-on validator, temporary storage and guarded undo. The two-project test scoped 2 Playlists filter trees, 12 PM Dashboard trees and 4 Booking trees. The three empty pivots had no declared project relationship and were left unchanged.

### If a future ShotGrid release changes the behavior

Make a fresh native copy on a disposable page. Compare the key, JSON shape, date units and menu eligibility with this document. Inspect the menu again after the write. If the shape is unfamiliar, preserve the raw export and stop the editor from modifying it until the new format is understood. Update the anonymized fixture and repeat the same-page experiment before adding more automation.
