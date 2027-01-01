# PM Dashboard · Anatomy of a copied ShotGrid canvas

**Observed on 1 January 2027 in Firefox on macOS** · [Previous Playlists experiment](./shotgrid-view-copy-paste.md) · [Complete anonymized PM example](./shotgrid-view-pm-dashboard.example.json)

**Copy View captured all seven data widgets, their positions and six dividers in a single JSON object.** The same storage key that held the Playlists list view now holds a canvas. An add-on can archive both as opaque strings. To edit them visually, it must first identify the root widget type.

This investigation read the new `CopyPasteTabLayout` value after the user chose Copy View. It verified the stored layout and tested edits offline. No edited PM Dashboard was written to Firefox, pasted into ShotGrid or saved. The earlier live paste verified a Playlist grid on the same page. This distinction matters for cross-page formatting and nested widget behavior.

## What was copied

| Property | Playlists | PM Dashboard |
| --- | --- | --- |
| Root type | `SG.Widget.EntityQuery.EntityQueryPage` | `SG.Widget.Canvas.Body` |
| Compact UTF-8 bytes | 6,740 | 55,735, about 8.27 times larger |
| Widget nodes, counting every recursive `children` entry and the root | 17 | 45 |
| Entity queries | 1 | 7 |
| Active displays | 1 list | 6 lists and 1 thumbnail grid |
| Display fields | 8 | 73 list columns and 4 thumbnail descriptors, counting repeated fields |
| Formatting rules | 1 | 35 |
| Additional page-saved filters | 1 | 1, on Client only |

Both copies have the same four top-level keys, `layout_name`, `site_urn`, `widget_spec` and `date`. Both came from the same site. The PM value represents a **single view** with several widgets. It does not contain its sibling dashboard tabs. The copy was made at 15:00:25.115 UTC. The original held 55,709 Unicode code points and 55,713 UTF-16 code units. Emoji in widget titles explain the difference. Compare complete strings or UTF-8 bytes consistently when verifying a transfer.

## Layout in display order

The table follows the ordering arrays, with each column read from top to bottom. Arrows below show stacking order within a column. A collapsed widget still contains its full query and display settings.

| Position | Row key | Left or full width | Right |
| --- | --- | --- | --- |
| 1 | `row_1` | **50%** · Milestones → Flags → Notes | **50%** · My Shows → Versions by date |
| 2 | `row_3` | **100%** · Two horizontal dividers | |
| 3 | `row_2` | **30%** · Projet Group | **70%** · Client |
| 4 | `row_4` | **100%** · Four horizontal dividers | |

The original label is “Projet Group”. The layout has three expanded data widgets and four collapsed ones. The six dividers have `mode: "hr"` and their own wrappers.

### Resolve references before editing

1. Read `widget_spec.settings.rows`. Its value is `["row_1", "row_3", "row_2", "row_4"]`. Sorting names or using the insertion order of `children` would move the divider row.
2. Resolve each row through `widget_spec.children[rowKey]`. Its `settings.num_columns` and `settings.column_widths` describe the visible columns. The nested arrays in `settings.column_widgets` list the wrapper keys in display order.
3. Resolve each key against that row's own `children`. Multiple rows use `child_0`. Use the pair `(rowKey, wrapperKey)` as the local address within this capture. Titles and entity types can repeat.
4. Read the wrapper's `settings` for the title, border, colors, collapse state and height. Its `children.child` contains the data query or divider. In this example, every query has `embedded: true`, an empty `context_entity_token` and a separate `browser_content` child.
5. For a list, follow `query.children.list_content.settings`. For thumbnails, use `query.children.thumb_content.settings`. Keep other branches untouched.

**Two arrays have extra empty columns.** The 30/70 row declares two columns and stores `[["child_0"], ["child_2"], []]`. The two-divider row declares one and stores `[["child_0", "child_1"], []]`. Render only the declared columns. Preserve the trailing empty arrays when exporting. If an extra array contains a real reference, report it before editing. The last row's divider order is also significant, even though its four visible titles are identical.

### One widget, three levels of settings

The Flags widget is the second item in the first column of `row_1`. Its address illustrates the separation between layout, query and display.

```text
widget_spec.children.row_1
├── settings.column_widgets[0][1] = "child_4"
└── children.child_4                             Canvas.Wrapper
    ├── settings.title, collapsed, height         Widget presentation
    └── children.child                           EntityQuery.EntityQueryPage
        ├── settings.entity_type = "Task"
        ├── settings.filters                     Primary filter
        ├── settings.filter_panel_main_entity_type_settings
        ├── settings.formatting_rules
        └── children.list_content.settings       NewGrid
            ├── columns
            ├── column_widths
            └── sorts
```

Changing the dashboard name affects `layout_name`. Changing a widget caption affects the wrapper's `settings.title`. A named filter has a third label at `query.settings.filters.filter_name`. Keep these operations independent. The wrapper heights include fractional values. Round them for a preview only.

## The seven data widgets

The addresses below omit the common `children` and `child` segments. Counts refer to field positions, including repeated fields across widgets.

| Address | Widget | Entity / display | Fields | Per page | State | Enabled / total rules |
| --- | --- | --- | ---: | ---: | --- | ---: |
| `row_1/child_0` | Milestones | Task list | 18 | 200 | Expanded | 9 / 20 |
| `row_1/child_4` | Flags | Task list | 11 | 25 | Collapsed | 0 / 11 |
| `row_1/child_3` | Notes | Note list | 13 | 75 | Collapsed | 1 / 1 |
| `row_1/child_1` | My Shows | Project thumbnails | 4 | 200 | Expanded | 0 / 0 |
| `row_1/child_2` | Versions by date | Version list | 14 | 200 | Collapsed | 3 / 3 |
| `row_2/child_0` | Projet Group | Group list | 2 | 50 | Expanded | 0 / 0 |
| `row_2/child_2` | Client | Custom non-project entity list | 15 | Unspecified | Collapsed | 0 / 0 |

All 45 nodes are accounted for by one body, four rows, 13 wrappers, seven query pages, seven master-detail children, six list grids, one thumbnail grid and six dividers. Counting every node as an editable on-screen widget would overstate what the user sees.

### Filter behavior

There are **70 leaf conditions in the seven primary filters**. This count includes disabled project conditions. Separate panel filters add 15 leaves and the one additional saved filter adds one. Formatting conditions contribute another 37. These four categories account for all 123 objects with a `path` and a `relation` in the capture. They do not form one 123-condition query.

| Widget | Primary leaves | Panel leaves | What the stored filters describe |
| --- | ---: | ---: | --- |
| Milestones | 15 | 1 | Excludes specified Shot, Asset and Task statuses. Due in calendar week 0 or 1. Accepts the milestone flag or a populated milestone category or type. The panel adds a studio criterion. |
| Flags | 13 | 1 | Looks for an exclamation mark in one of three note fields or a task status of `rtk` or `flag`. Includes team and status criteria. The panel stores a separate milestone condition. |
| Notes | 16 | 2 | Unread notes, subject and type exclusions, linked entity restrictions, team membership and project statuses. The panel combines one fixed date and relative week −1 with OR. |
| My Shows | 3 | 0 | Current person in either of two team roles, with Lost excluded. |
| Versions by date | 7 | 11 | Three current-person role alternatives plus project status exclusions. The panel holds a studio, nine alternative status codes and a department. The five strings in `quick_search_filter` identify fields. |
| Projet Group | 12 | 0 | Requires a linked project, excludes three project statuses and matches group names using one prefix and seven exclusions. |
| Client | 4 | 0 | Three alternative project-to-studio paths or a fixed Tag reference. The separate saved filter **Persons** contains one condition on `sg_type`. |

These descriptions reflect serialized conditions. Runtime results and the exact effect of individual panel controls were not independently tested. A useful review feature would flag the **fixed date in Notes** beside the relative week criterion, so an artist can decide whether that date should travel with a template.

### Values an editor should preserve

- **Four filter locations.** Read `query.settings.filters`, then `panel_filters` and `page_saved_filters` under `filter_panel_main_entity_type_settings`. Keep formatting `condition` objects separate. The Client query also has an empty pivot filter tree.
- **Mixed types.** Each main filter uses the string ID `"0"`. The additional saved filter has numeric ID `1`. The Playlists example used numeric `0` for its main filter. Some leaves use activation strings, some use booleans and some omit the field. The Flags panel tests the string `"false"`. Milestones tests a boolean. Neither type should be coerced.
- **Dynamic and fixed references.** Nine current-person objects use `type: "HumanUser"`, `id: 0` and `valid: "parent_entity_token"`. The Client criterion contains a concrete Tag. Preserve the difference. The four disabled project conditions remain as captured.
- **Different column types.** The six lists use ordered field-name strings. My Shows uses objects with a `field`, label settings and optional link behavior. A generic operation that converts each column to a string would break the thumbnail configuration.
- **Independent sorts.** My Shows stores query creation date descending and thumbnail due date ascending. Client stores query creation date descending, grid code ascending and pivot step ascending. Flags has a grid sort but no query-level sort. Show the scope of each edit. Do not copy one sort across all branches.
- **Group settings.** Grouping can be the boolean `false` or an array. Milestones groups by due week, project and assignee. Notes groups by link and creation day. Client groups by status and tag. Preserve the six null entries in filter-panel field lists and field maps that mention extra columns.

## Formatting and data exposure

### Two page references in a single view

Of the 35 formatting rules, 34 refer to display columns and one applies to a row. All 13 enabled rules reference the dashboard page. All 22 disabled rules reference a second page, split evenly between Milestones and Flags. The capture alone cannot establish why those references exist or whether another page will remap them.

Each rule's `page.id` matched `page_id`. Each of the 34 display-column rules likewise had matching nested and flat column IDs. There were seven distinct non-null column IDs. A rule editor should show enabled state, target and condition together. A simple column move should leave all 35 rules unchanged. Do not remove disabled rules or replace every matching number with a destination ID.

### Private information can live in property names

The export contains no table of query result rows. It **does** contain identifiable data inside saved presentation state. We found 122 entries in nested `group_settings` objects, 113 marked closed and nine open. The query level accounts for 108 entries, with 14 more in two list grids. Some keys encode a person's name, project code, asset, playlist label, date or record ID.

A sanitizer that visits only JSON values will miss those keys. A sanitizer that replaces every key with the same placeholder will silently merge groups. Use a consistent, collision-free map for dynamic keys and preserve repeated references. Keep private exports local unless a user deliberately shares them.

The [repository example](./shotgrid-view-pm-dashboard.example.json) preserves the widget order, settings, counts, mixed types, duplicate reference patterns and nested array lengths. It substitutes sample values for the site, timestamp, people, grouping keys, IDs, internal team paths, studio, identifying filters and fixed date. The two example page IDs are 101 and 102. The example uses an intentionally nonproduction site URN. It is for offline testing only.

The original 55,735-byte capture stays private. The example file has a different byte length because it is anonymized and indented.

## Offline edit and integrity check

Run this from the repository root with Node.js. The test walks the visual order, checks all references and duplicate placements, renames the Flags wrapper and swaps Flags with Notes inside one column. It then undoes just those two edits and checks equality of the complete object. It never writes to the filesystem or Firefox.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const original = JSON.parse(readFileSync('doc/template/shotgrid-view-pm-dashboard.example.json', 'utf8'))
const draft = structuredClone(original)
const body = draft.widget_spec
assert.equal(body.type, 'SG.Widget.Canvas.Body')
assert.deepEqual(body.settings.rows, ['row_1', 'row_3', 'row_2', 'row_4'])
assert.deepEqual([...body.settings.rows].sort(), Object.keys(body.children).sort())

const queries = []
const flagsAddress = 'row_1/child_4'
let dividers = 0
for (const rowKey of body.settings.rows) {
  const row = body.children[rowKey]
  const { num_columns, column_widths, column_widgets } = row.settings
  assert.equal(column_widths.length, num_columns)
  assert.equal(column_widths.reduce((sum, width) => sum + width, 0), 100)
  assert.ok(column_widgets.length >= num_columns)
  assert.ok(column_widgets.slice(num_columns).every(stack => stack.length === 0))
  const ids = column_widgets.slice(0, num_columns).flat()
  assert.deepEqual([...ids].sort(), Object.keys(row.children).sort())
  for (const id of ids) {
    const wrapper = row.children[id]
    assert.equal(wrapper.type, 'SG.Widget.Canvas.Wrapper')
    const widget = wrapper.children.child
    if (widget.type === 'SG.Widget.Divider') {
      dividers++
      continue
    }
    assert.equal(widget.type, 'SG.Widget.EntityQuery.EntityQueryPage')
    const content = widget.settings.mode === 'thumb' ? 'thumb_content' : 'list_content'
    queries.push({
      address: rowKey + '/' + id,
      entity: widget.settings.entity_type,
      fields: widget.children[content].settings.columns.length,
      rules: widget.settings.formatting_rules || []
    })
  }
}
assert.equal(dividers, 6)
assert.equal(queries.length, 7)
assert.equal(queries[1].address, flagsAddress)
assert.deepEqual(queries.map(q => q.fields), [18, 11, 13, 4, 14, 2, 15])
const rules = queries.flatMap(q => q.rules)
assert.equal(rules.length, 35)
assert.equal(rules.filter(rule => rule.enabled).length, 13)

const row = body.children.row_1
const flags = row.children.child_4
const stack = row.settings.column_widgets[0]
assert.deepEqual(stack, ['child_0', 'child_4', 'child_3'])
const oldTitle = flags.settings.title
flags.settings.title = 'Flags · Review'
stack.splice(1, 2, 'child_3', 'child_4')

const edited = JSON.parse(JSON.stringify(draft))
const editedRow = edited.widget_spec.children.row_1
assert.equal(editedRow.children.child_4.settings.title, 'Flags · Review')
assert.deepEqual(editedRow.settings.column_widgets[0], ['child_0', 'child_3', 'child_4'])
assert.deepEqual(editedRow.children.child_4.children, original.widget_spec.children.row_1.children.child_4.children)
editedRow.children.child_4.settings.title = oldTitle
editedRow.settings.column_widgets[0].splice(1, 2, 'child_4', 'child_3')
assert.deepEqual(edited, original)
console.log('Verified 7 queries, 6 dividers, 35 rules and two reversible edits.')
JS
```

The assertions describe this example. Other valid canvases may have more rows, different widths or other widget families. A production editor should allow raw export when it encounters an unfamiliar shape and explain which settings it cannot safely change.

## Implications for ShotGridRodeoFx

1. **Keep one file transfer path.** Read and write the full native envelope as described in the [Playlists notes](./shotgrid-view-copy-paste.md#add-on-design). Dispatch the preview by `widget_spec.type`. A canvas root has `settings.rows` and no root-level `list_content`.
2. **Start with a visual outline.** Show row order, widths, vertical stacks, widget type and collapsed state. Let the user select a wrapper before showing query options. Two Task widgets have different logic and the same local child IDs recur across rows.
3. **Keep edit scopes narrow.** Change the wrapper title for a rename, the stack array for a move inside one row, or the chosen child query for a field edit. Moving between rows requires handling key collisions and moving the wrapper subtree too. That operation was not exercised.
4. **Preview changes before preparing a paste.** Show the affected paths and counts of changed queries, filters and rules. Warn about fixed dates, explicit tag references and other-page formatting rules without silently rewriting them. Offer a separate anonymized example export for a bug report.
5. **Verify the next live test on a suitable page.** Check the title, row order, all seven widget positions, four collapsed panels, six dividers, thumbnail labels, query results and formatting. Confirm the original remains intact. A successful storage read-back proves that Firefox holds the intended JSON. Only a native paste can confirm how ShotGrid renders the edited canvas.

The standalone local editor from the first experiment supports raw JSON edits. Its simple grid controls target root-level lists. The nested canvas editor described here is a proposal for the add-on.
