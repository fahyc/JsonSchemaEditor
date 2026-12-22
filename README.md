# JsonSchemaEditor — Schema Dock

A static HTML/CSS/JavaScript schema and JSON editor. No server-side code, build step, package install, external fonts, or CDN is needed to run it.

## Open it

Serve this folder on a static HTTP server, for example `python -m http.server 8000`, then open `http://localhost:8000`. The browser version retains the example schemas listed in `startup.js`. Double-clicking `index.html` also supports the browser editor with bundled examples, but installation and native file saving require localhost or HTTPS. The app only writes to files you explicitly open and save.

`startup.js` lists browser startup schemas and optional data examples. The generic examples are `project.schema.json`, `person.schema.json`, and `task.schema.json`, plus `project.example.json` and schema-free `notes.example.json`. They demonstrate external references, recursive subtasks, enums, `oneOf` variants, and dictionaries. When served over HTTP(S), files are fetched from beside `index.html`. When opened from disk, `schemas.bundle.js` supplies the same initial documents because browsers restrict file fetches. After changing example files or the startup list, run `node bundle.cjs` to refresh the offline bundle.

A saved browser workspace takes precedence over startup files. The **?** menu has **Reload startup schemas** to load updated copies. Export your edits first, or use Undo immediately after a reload.

Untouched legacy browser examples migrate to the generic set on the first updated launch. Exact hashes identify original examples; customized schemas, file-linked schemas, and schemas needed by retained documents are preserved. Legacy contract fixtures remain under `test-fixtures/` for regression tests only. They are not loaded as examples or cached by the installed app.

## Install as an app

Open the site in desktop Edge or Chrome and choose **Install app** (when offered), or use the browser's app-install menu. Keep the same localhost hostname and port, or the same HTTPS origin, when reopening and updating it. The installed app opens in its own window; multiple files share its sidebar workspace. The manifest registers `.json` file handling. On Windows, use **Open with → Choose another app**, select **Schema Dock JSON Editor**, and choose it as the default for JSON if desired. File association is a Windows/browser installation action, not something the site changes silently. File-handler availability depends on the browser and OS.

The installed app has an independent workspace and starts empty on first use: it does not fetch or load startup examples. **File → Recent files** reopens real files with remembered file handles. Read/write permission may need to be granted again, and moved/deleted files must be located again through **Open JSON**. Open drafts recover on restart; clearing the recent list does not discard open files. Browser mode keeps its existing example startup and does not display the recent-files dropdown. Both modes have the schema-free JSON editor. The launch URL `?app=1` selects the installed workspace explicitly; normal browser visits to `/` use the browser workspace.

After installation and initial offline setup, the application shell works without the local server or an internet connection. Examples are not part of the installed offline shell. AI requests need internet access. Serve the site again to receive updates; **Update ready · Reload** activates a waiting update after confirmation. Changes to the offline shell must increment the cache version in `sw.js`. AI provider requests, API keys, user documents, and example JSON files are not cached by the service worker.

## Open files and schema-free JSON

Use **File → Open JSON**, **Ctrl+O**, the **Open JSON files** button, or Windows file opening. Select several files at once to load their schemas and data into one workspace. Schemas are registered before data is matched, so dependencies opened in the same batch are available. Reopening a file, including through Windows double-click or Recent files, reads its current local contents. If it is already open and the disk contents changed, **Keep workspace version** preserves your edits and **Reload from disk** replaces them without creating another document. Keeping a workspace version does not advance its disk baseline, so a later save still warns about external changes. Source/AI dialogs finish before queued incoming opens are processed, preventing an incoming alert from replacing uncommitted source edits. Different files with the same schema filename require a replacement confirmation, since schema references use canonical filenames.

In the installed PWA, **File → Reload from disk** refreshes the selected linked file and **Reload all from disk** rereads all linked open files. Each changed/unsaved file gets its own keep/reload choice. Unlinked drafts are retained, missing files report errors without removing the workspace document, and reloading keeps the active sidebar selection. Successful reloads can be undone. File permission may need to be renewed after restarting the app.

## Dependency folders and filenames

Choose **File → Choose dependency folder…** in the installed app to grant read access to a folder containing your JSON files. The app remembers the directory handle and discovers neighboring schema files for documents inside that directory (including a document's own subfolder). A double-click launch grants access to the launched file, not permission to browse its parent folder, so this folder grant is required for previously unseen siblings. The API may require permission again on a later session. Directory handles are stored locally; no folder contents are uploaded. See [the directory picker](https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker).

The standard is **`type.schema.json`** for schemas and **`type.json`** or **`type.name.json`** for data, using lowercase words with hyphens. For example, `project.workshop.json` discovers `project.schema.json` beside it. An explicit data `$schema` reference or remembered schema choice takes priority over filename inference. Schema `$ref` dependencies load recursively; visited file handles prevent cycles. Previously granted recent schema handles can also supply dependencies. Documents outside the selected folder cannot be searched through that directory's permission. No remote schema URLs are fetched automatically. Without access, open dependencies together through Open JSON.

Native Save, Save As and PWA Export warn about nonstandard filenames or data names that do not match their associated schema. You can cancel or **Save with this name**; acknowledgment is remembered for that filename/schema pair. This is a discovery convention, not a requirement of JSON Schema. Explicitly removing a data file's schema keeps it in schema-free mode instead of reattaching one during the next discovery pass.

Schema filenames and JSON Schema dialect declarations identify schemas. Documents with suggestive but ambiguous schema fields prompt for their kind. Otherwise a unique compatible open schema is assigned when possible; unmatched data goes under **JSON Files · No Schema**. **Choose schema** attaches/removes a schema later, and **File → Change document kind** corrects schema/data classification. Missing schema dependencies stay visible as validation issues.

The **+** beside JSON Files creates a blank JSON object. Its node editor supports property creation/renaming/removal, empty property names, escaped names, arbitrary JSON types, nested objects/arrays, heterogeneous array items, and reordering. Object/array children remain nodes. Scalars and null can also be root documents. **JSON** edits source text. Malformed opened JSON retains its original source for correction instead of being discarded; syntax must be fixed before disk saving. Schema-free documents receive syntax checks, with no schema property restrictions or game-specific reference inference. Saving formats JSON with two-space indentation; exact whitespace and arbitrary-precision numbers are not preserved by the JavaScript value editor. JSONC/JSON5 and large-file virtualization are outside this version.

## Tools and navigation

Open **Tools** in the graph toolbar or press **Ctrl+K** (Cmd+K on Mac). Filter commands by name and use the arrow keys and Enter. The command list changes when a node is open. Press Enter in graph search to search individual schema fields across open files, including descriptions, types, enum values and rules. Choose a result to jump to that field.

- **Map** toggles the minimap. Click or drag inside it to pan. Use **−** on a card to fold descendants and **◎** to focus on that type and its dependencies. Shared descendants stay visible when another visible branch needs them. **Show all branches** clears focus and folds.
- Shift-click cards to select a group. Drag a selected card to move the group. Open the selection list to edit individual nodes. **Duplicate** creates copies in the active schema's `$defs` and rewrites links within the group.
- Gold warnings mark cards with validation issues. Choose an issue in the validation panel to navigate. **Schema statistics** counts fields, references, branches and nested schema depth without expanding recursion.
- Schema nodes have breadcrumbs, **Bookmark** and **Note** actions. **Tools → Bookmarks & notes** revisits marked locations. These markers stay in the workspace and are excluded from JSON exports.

## Visual schema authoring

Use **Visual rules** on a node or field. Open nested rules and use **Back** or the breadcrumb buttons to return. **Apply all** commits the entire edit in one undo step. Cancel discards it.

- **General** includes type, reference, constant, enum, numeric bounds, length limits and a Unicode regex tester. Use one test string per line.
- **Object** covers required fields, property counts, `patternProperties`, `propertyNames`, `additionalProperties`, `unevaluatedProperties`, `dependentRequired` and `dependentSchemas`. Change a nested schema to **Forbid all values** to set it to `false`.
- **Array** includes size, uniqueness, tuple positions in `prefixItems`, `items`, `contains`, match counts and `unevaluatedItems`.
- **Variants** manages `oneOf`, `anyOf`, `allOf` and `not`. Tagged variants add an object with a required discriminator and a constant string tag. When you add a tag to a closed object, closure moves from `additionalProperties: false` to `unevaluatedProperties: false` so both common fields and branch fields are allowed.
- **Conditions** lets you edit `if`, `then` and `else` directly. The condition builder adds independent rules under `allOf`. Equality values parse as JSON when possible. Quote a numeric-looking string to keep it a string.
- **Annotations** includes title, description, default, examples, deprecation, read/write hints and `$comment`.

**Split source** shows the selected node's JSON next to the form. Committed form changes update the JSON. Editing JSON pauses the form until you apply or revert it. Invalid source blocks closing and saving. Drag the grip beside a field or use its up/down buttons to reorder properties. JavaScript lists integer keys first in numeric order.

In **Tools → Authoring preferences**, standards mode leaves `additionalProperties` unspecified on new objects. By default the editor creates explicitly closed objects. Both modes respect existing schemas. Special string formats are hidden by default. Enable them here to show the format picker, detect formats during inference and validate recognized formats. Preferences are local to the browser or installed workspace.

## Infer a schema from examples

1. Open **Tools → Infer schema from JSON**. Select open documents, choose or drop JSON files, or paste JSON. Data mode initially selects the current file. A top-level array normally represents one sample. Enable **Treat array elements as examples** for a batch.
2. Choose the required frequency, whether to suggest enums, whether to extract repeated structures into `$defs`, and whether to close new objects. Frequencies use occurrences of the containing object. The default requires fields present in every observation. Enum suggestions need 2–10 distinct scalar values and at least twice that many observations.
3. Preview field counts, inferred rules, validation failures and the resulting JSON. A lower frequency threshold can reject examples that omit an inferred requirement. Merge adds missing fields to compatible inline objects and preserves existing constraints. It leaves references and union branches intact. Review warnings before applying.
4. Optionally configure a key and model under **Generate with AI** first. In the preview, expand **Optional AI descriptions** to review outgoing field paths and types. Only the explicit request button contacts that provider. Sample values stay local. Field names can contain sensitive information. Review, edit or clear suggestions before applying.

## Refactoring and review

- **Tools → Definitions and aliases** lists definitions. Use **Find usages** on a node or the **•••** menu on a field. Extract an inline schema to a named definition or rename and move a definition to another open file. These operations update references across open schemas. Save each changed file. Closed files cannot be updated.
- **Inline reference** and **Promote to deep copy** make independent copies with rebased recursive links. **Bundle dependencies into one schema** previews and downloads a copy with referenced documents under local definitions. Missing dependencies stop bundling. Relocation and bundling reject unsupported nested IDs and anchors.
- **Duplicate objects & unused definitions** follows links from every open schema root. It flags unreachable top-level definitions and compares objects by their rules or overlap in field names. Similarity is a review aid. Nothing is removed automatically.
- **Compare schema versions** compares two open files by JSON Pointer and checks open data against both. Narrower rules may break older inputs. Wider rules may produce values older consumers reject. Changes involving composition, references and other ambiguous constraints need manual review. This comparison does not prove schema equivalence.

## Schema authoring

- Click any graph node for the full-screen editor. Change field names, types, descriptions, and required flags.
- **Add child object** searches canonical types across all loaded schema files, including the current type. Selecting a type stores a `$ref`. Creating a type adds one `$defs` definition. Self-references and cycles are retained, never expanded recursively into duplicate graph nodes.
- Imported inline objects keep their original JSON Pointer identity. Reference aliases lead to the target's canonical node.
- Use the **Array** checkbox beside a field's type to make a list. While checked, the dropdown edits the item type, including an object reference or enum. Item constraints are preserved when wrapping/unwrapping. Changing the item type preserves array-level constraints; unchecking Array removes its array-level bounds and uniqueness constraints. Rules remains available for nested arrays and tuple schemas.
- Choose **enum** from the type dropdown to open the choices widget, or use **Edit enum** on an existing enum field. Add, remove, edit, and reorder typed choices without writing an enum JSON array. Strings (including empty strings), numbers, booleans, null, and JSON values are supported; duplicate and invalid values cannot be saved.
- **Rules** edits an individual field's full schema JSON. **Rules & constraints** edits object-level keywords, including dictionaries and conditional rules. **Advanced JSON** edits the entire selected schema node without losing keywords.
- The **×** on a schema node previews how many incoming references will be removed, then deletes the node and its referencing fields, aliases, or union variants across loaded schemas. Required lists and shifted union JSON Pointers are repaired. Removing the last choice makes the union unsatisfiable instead of allowing arbitrary data. Schema deletion keeps data drafts; deleting their root schema requires reimporting it before those drafts can validate. Undo restores the whole edit.
- `oneOf` nodes show their variants, with open, add, remove, and JSON-rule controls.
- **All schemas** shows the complete library. The normal view includes the selected schema and external types it references. Drag empty canvas space to pan; drag a node to move that node, with its connections following it. Use the mouse wheel or trackpad scroll to zoom around the pointer. A normal click still opens a node. **Fit** includes manually moved nodes; the percentage button returns to 100% and recenters the root. **Auto layout** restores the family layout for visible nodes. Manual positions are remembered separately from document contents, independently for browser and installed workspaces. The +/− buttons zoom around the viewport center. Editor forms retain normal scrolling. Hover over a connection for its field label.
- Hover over a node (or focus it with the keyboard) for a larger, scrollable summary. Data previews show fields beyond the compact card, longer strings, and bounded nested-value previews. Schema previews include field types, descriptions, required flags and enum choices. Escape hides the summary. Moving/zooming the graph or opening an editor also dismisses it.
- Parent-to-child columns use family spacing: descendants reserve vertical space, siblings stay together, and their parent is centered over the group. Shared types are positioned once under a deterministic primary parent; all other links, self-links, and cycles remain visible. Different documents and disconnected groups have extra separation.
- Export preserves `$defs`, inline structures, `$ref`, descriptions, defaults, and constraints. The app offers separate download buttons for external schema dependencies. Keep the exported schema and its dependencies together.

## Data authoring

**Promote to root** is available as the **↥** button on node cards and in the node editor header. Choose a filename to create a new workspace file containing a copy of the selected node as its root; the source node stays in place. Use Save (Ctrl+S) or Export to write the new file to disk. The new document starts without the source file's handle, so saving it does not overwrite the source. Creation supports Undo/Redo and draft recovery.

Schema nodes become `.schema.json` files. Self-references and references within the extracted subtree are rebased to the new root. References to types outside the subtree retain their original schema filenames, so those dependencies must stay available alongside the new file. Literal JSON in defaults/examples is preserved, and the copied root does not reuse the original document's `$id`.

For data and schema-free JSON nodes, the dialog ranks the root schemas of currently loaded schema files and suggests the best match at **80% or higher**. You can choose another qualifying schema or **No schema**. Matching counts populated field/value checks and container constraints, with failed checks for unknown fields, invalid values and missing required fields; nested objects and array items are checked recursively. Empty or unconstrained schemas without matching field/value evidence are excluded. Percentages describe approximate fit, not a guarantee of validity; remaining validation issues are shown before creation and stay visible in the editor. If no schema meets the threshold, the new file opens in the schema-free editor. The copied JSON value is preserved exactly.

**Promote to deep copy** replaces a reference in place, preserving its field name. In the schema field editor it turns a `$ref` (or an array item's `$ref`) into an inline copy with its own editable fields. Descriptions, required membership and array constraints are retained. Self-references point at the new copy; other referenced types remain explicit dependencies. Alias-only cycles and missing dependencies report an error without changing the document. The original type remains available.

In schema-free JSON and data forms, the button appears for resolvable reference fields: ID/name/address matches in loaded object instances, JSON Pointer strings, or single-property `{"$ref":"..."}` objects. Reference-like field names include `ownerRef`, `personId`, and `personName`; schema descriptions can identify references too. Local pointers and `filename.json#/pointer` references search open files only. Several matches open a searchable source picker. The target's complete current JSON value is copied once, including its contained children; nested ID strings remain references, so self-references cannot expand forever. Editing a copy does not change its source. Schema-bound data prompts before promotion introduces validation issues and keeps the schema unchanged. All promotions support Undo/Redo and draft recovery.

1. Choose a schema, then use **+** beside Data Files to create a document, or **Import data** to load JSON and choose its schema.
2. Open a node and fill its declared fields. Required fields are initialized; optional fields stay absent until **Add value** is used. Missing required fields remain visible and can be added. Arrays support add, remove, and reorder.
3. Choose a `oneOf` variant in its instance editor. Switching replaces that instance with the selected variant's required fields/defaults after a confirmation, and can be undone.
4. **Find ID / name** searches all loaded data files, with instance-type and identifier-field filters. It inserts only a string. It never copies an object or creates a shared data node. Array reference fields such as `entryContacts` also support search. Import world/region data alongside mission data to supply cross-document candidates.
5. **Dictionary entry** adds keys to dictionaries, objects with pattern rules and explicitly open objects. Standards mode also offers it when `additionalProperties` is omitted. The editor checks `propertyNames` and uses the first matching pattern or the additional property rule to initialize the value. Validation applies all matching rules.
6. Validation reports JSON Pointers and constraints. Click a data error to open the nearest owning node. Invalid imports and source edits are retained for repair, including undeclared fields that can be removed. Saving/exporting valid JSON that violates its schema requires an explicit warning confirmation.
7. The **×** on a data node deletes only that instance and its contained children. Every field outside that subtree and every other open document is preserved, including ID/name reference strings and array entries. A read-only report after deletion lists possible broken references inferred from loaded data, with their document, JSON Pointer, retained value and reason. Identity fields (`id`, `name`, `address`) are excluded from reference guesses. A surviving matching target in a reference’s own document prevents duplicate-file false alarms. Explicit JSON Pointer references to the removed subtree or shifted array indexes are also reported. Matches are suggestions, not proof of a relationship; unloaded files cannot be checked. The report offers **Undo deletion** and **Done**. No reference-pruning controls are offered. Undo/Redo affects only the deleted subtree or root document. This data-deletion behavior also applies to schema-free JSON.

Reference target meanings are not formally encoded in these JSON Schemas. Search uses field names/descriptions to suggest a type and identifier; its visible filters let you correct an ambiguous relationship. External IDs may be typed directly. It does not assert game-world existence or implement engine-only checks described in prose, such as outcome membership, journal event ordering, globally unique IDs, or whether a referenced location exists.

Contained objects remain independent JSON instances in a tree. There is no implicit copy/reuse operation for object-valued data fields.

## Saving

Edits and unfinished drafts recover from local storage, separately for browser and installed workspaces. That is different from saving a physical file: the sidebar dot and header report unsaved file changes. **Save / Ctrl+S** writes to the original file handle; a new/imported document gets a native Save dialog. **Save As / Ctrl+Shift+S** chooses another file. In the installed PWA, **Export…** also uses the native Save dialog and binds the chosen file to the document: subsequent Ctrl+S writes to that exported file. In browser mode, **Export** retains its ordinary download behavior. Browsers without native file access fall back to downloading a copy and cannot claim to have overwritten the source. Ordinary browser downloads do not expose writable handles; reopen an existing downloaded copy via **Open JSON** to bind it. Diagnostic response-dump downloads remain separate from editor documents. The legacy **Import schemas/data** inputs import copies; **Open JSON** preserves native handles for saving in place.

Schema validation issues require confirmation before saving, while malformed JSON must be corrected first. An open JSON source modal is applied before Ctrl+S; active field edits are committed before capturing the save value. External file changes trigger a separate overwrite confirmation. Save As for a schema updates its canonical filename and loaded references/data associations; affected dependent documents become unsaved and must also be saved. Keep referenced files beside each other on disk. Close individual files through **File → Close current file**; unsaved files require confirmation. Undo/redo remains available within the session.

Recent file handles and disk baselines use IndexedDB, while workspace values use local storage. Clearing site data removes recovery drafts and recent handles, but does not delete the files on disk. The app cannot guarantee protection from another program changing a file in the small interval between its pre-save check and write.

## Supported schema behavior

The editor targets Draft 2020-12. Validation covers local and cross-file JSON Pointer `$ref`, `$defs`, scalar, object, array and nullable types, the visual constraints above, and combinations of those rules. The validator tracks evaluated properties and array positions across successful branches. It does not implement the full metaschema, dynamic references, nested resource scopes or anchors. Unknown keywords are preserved without validation.

Omitted `additionalProperties` permits extra fields. Optional format checks cover date, time, date-time, UUID, email, URI, hostname, IPv4 and IPv6 using practical browser checks. They do not cover every RFC edge case. Inference skips hostname detection because ordinary words often resemble hostnames.

The standalone web and installed apps include the full workspace tools. Embedded sessions retain their host-managed controls and read-only restrictions. Visual rules are available in editable embedded sessions.

## Development checks

Run all tests with Playwright and Edge available using `node --test --test-concurrency=2 "*.test.cjs"`. The new dependency-free suites run with `node --test rules.test.cjs inference.test.cjs maintenance.test.cjs`. Run `node tools-browser.test.cjs` for the integrated authoring workflow, including mocked description generation. The PWA test also creates and edits an inferred schema offline.

Run the dependency-free contract tests:

```sh
node --test core.test.cjs
node --test layout.test.cjs
node --test editing.test.cjs
```

For browser integration tests, install Playwright in your development environment and run `node browser.test.cjs`. The test uses a headless installed Microsoft Edge, isolated from your normal browser profile. Set `PLAYWRIGHT_MODULE` to a package directory if Playwright is installed outside this project. It exercises startup from disk, schema editing/undo, canonical self-links, data variants, import/export, persistence, cross-file ID search, array references, dictionaries, optional journal fields, and escaping imported text. It generates `preview.png`.

The production application uses no Playwright or Node dependency.

`node --test documents.test.cjs` checks schema detection, matching, schema-free graph roots, property names, and Save As reference repair. `node pwa-browser.test.cjs` runs an isolated localhost server and headless Edge to exercise simulated OS launch batches with real browser file handles, native saving, schema warnings, recent-file restoration, source repair, external-change cancellation, browser/installed startup separation, and offline reload. The actual Windows installation/default-association UI is a manual check. Stable legacy regression schemas live under `test-fixtures/`; they are not loaded by the app or included in its offline cache.

## AI data generation

Click **Generate with AI**, choose **OpenAI**, **Gemini**, **Claude**, or **Grok (xAI)**, enter that provider’s API key, and click **Load / refresh text models**. Each provider has its own key, model list, selection and generation settings in page memory. Switching providers restores its settings. Nothing is saved to workspace/local/session storage; reloading clears all credentials. Lists are fetched from the selected account, including pagination for Gemini and Claude. Gemini models must advertise generateContent support; known image/audio/video/embedding families are excluded. Other providers use text-family filters. **Enter model ID manually** remains available. Listing a model does not guarantee compatibility with every option.

Choose the required schema, select any open reference data files, and enter your prompt. **Preview outgoing prompt** shows exactly what content will be sent: checked JSON data files (without their schemas), the target schema and its transitive dependencies, then your prompt. Missing schema references stop the request before it is sent.

**Generation options** are specific to the selected provider. Blank optional controls use the provider/model defaults. Temperature and Top P are available, but some reasoning models reject sampling settings.

| Provider | Generation API | Options |
| --- | --- | --- |
| OpenAI | Responses, JSON mode, store: false | Thinking effort, text verbosity, maximum output tokens, sampling |
| Gemini | generateContent, application/json output | Thinking level OR thinking token budget, maximum output tokens, sampling |
| Claude | Messages, JSON-only system instructions | Thinking mode, effort, manual thinking budget, maximum output tokens, sampling; optional workspace ID |
| Grok | Chat Completions, JSON mode | Thinking effort, maximum visible output tokens, sampling |

Gemini thinking levels and budgets depend on the model; leave one blank when setting the other. Claude manual thinking requires at least 1024 tokens and an output limit greater than that budget. Claude defaults to 4096 maximum output tokens because its API requires a limit. Adaptive/manual/disabled/between-tools modes and effort levels are model-dependent. See the official [Gemini thinking guide](https://ai.google.dev/gemini-api/docs/thinking), [Claude thinking guide](https://platform.claude.com/docs/en/build-with-claude/thinking), and [Grok reasoning guide](https://docs.x.ai/developers/model-capabilities/text/reasoning).

**API response history** labels attempts by provider and retains each model-list and generation attempt until page reload or **Clear history**. It includes the full received response text before parsing, HTTP status, available response headers, and any local error or validation issues. Failures automatically expand the panel. Select an earlier attempt or **Download response dump** to inspect or save it. Malformed JSON, HTML error pages, refusals and incomplete output are preserved. Network failures/cancellation may provide no response body. API keys echoed by the service are redacted; request authorization headers are never recorded. History is not saved in browser storage.

All providers receive the same context/schema/dependency/prompt contract. Responses must contain exactly one JSON key, data. Truncations, refusals, safety blocks and malformed output remain in response history instead of being installed as successful results. The editor validates generated data locally against the original schema; it does not translate schemas into a provider-specific restricted subset. Valid data becomes an editable workspace file. Invalid data may be opened explicitly as a draft. Use Save or Export for disk output. Cancel aborts waiting; provider work or charges may already have occurred.

Keys are sent only to fixed provider API origins in authentication headers, never URL query strings or generation prompts. Echoed keys are redacted from response history and dumps. This static prototype calls provider APIs directly from the browser; shared production deployments should use a backend for credentials. Claude requests use the explicit direct-browser-access header; organization policies, including zero-data-retention restrictions, may prohibit browser calls even with a valid key. Unscoped Claude keys can use the optional workspace ID. See [Claude authentication and browser restrictions](https://platform.claude.com/docs/en/manage-claude/authentication). Provider outages, account permissions, model availability, CORS and network failures appear in response history; a browser-blocked request may provide no response body.

Run `node --test ai.test.cjs` for prompt ordering, dependencies, model filtering, options, raw response retention, and failure handling. Run `node ai-browser.test.cjs` using the Playwright setup above for mocked model loading, generation, options, draft editing, context selection, response-history downloads, malformed responses, network failures, and credential-storage isolation. No real API key is used by these tests. The browser test writes `ai-preview.png`.

`node navigation.test.cjs` checks pointer-centered zoom, drag/click separation, editor scrolling, Fit/reset, and keyboard focus. It uses the same Playwright setup and generates layout screenshots.

`node graph-browser.test.cjs` checks expanded schema/data summaries, escaped user text, tooltip placement, zoom-correct node dragging, stationary siblings/camera, and click-to-edit behavior. The navigation suite also checks live link updates, persisted manual positions, Auto layout reset, and document-content preservation. The PWA suite verifies Export followed by Ctrl+S writes to the same selected file without another picker.

`node file-sync-browser.test.cjs` checks disk freshness on repeated launches/recent opens, preservation of uncommitted source edits, keep/reload decisions, explicit reload commands, folder-granted recursive dependency loading, missing files, filename warnings, and migration to generic examples while retaining custom documents. It uses isolated real browser file handles and a temporary localhost server.

`node feedback.test.cjs` checks array/reference toggles, typed enum editing, schema/data node deletion, reference counts, cancellation, undo, and persistence with the same Playwright setup.

`node --test promotion.test.cjs` checks independent copies, recursive/internal/external schema references, sibling constraints, escaped pointers, aliases and loaded JSON targets. `node promotion-browser.test.cjs` checks schema and data promotion in browser and installed workspaces, source selection, independent child editing, validation warnings, Undo/Redo, and persistence.

`node --test root-promotion.test.cjs` checks extracted schema references, independence, approximate fit and the 80% boundary. `node root-promotion-browser.test.cjs` checks the graph/editor actions in browser and PWA workspaces, schema suggestions, unmatched JSON and arrays, filenames, native saving, source preservation, Undo/Redo, persistence and offline availability.

`node deletion-safety-browser.test.cjs` checks duplicate-file isolation, read-only reports, preserved identity/reference fields, cancellation, report Undo, Undo/Redo and reload persistence in browser and installed workspaces.

Schema fields use a **Nullable** modifier alongside the base type. For arrays, **Nullable items** allows null elements and **Nullable array** allows the entire field to be null; **Required** independently controls whether the field must exist. References, enums and constants use a null alternative when needed so their original constraints remain intact. Mixed non-null types are labeled **multiple types** and remain editable through Rules. Unconstrained fields display **any**; null-only fields retain the null type.

Each sidebar file/schema row has a close button, with confirmation for unsaved drafts. Closing a background document preserves the current selection. File reads and dependency lookups time out after 15 seconds; the Save button displays Opening… while imports are pending. A timed-out read cannot resume later and import stale content. Run file-menu-lock.test.cjs and sidebar-close.test.cjs for regression coverage.

Save progress now identifies permission, disk-read, destination-open, write, commit and local-history stages. Pre-write reads time out after 15 seconds; write stages after 60 seconds. A timed-out write has uncertain destination status: a late stream is aborted where possible and another save to the same destination is blocked until cleanup settles. Save As to a different file and **Download recovery copy** remain available. Recovery copies contain the current workspace JSON (or retained malformed source), are named `.recovery.json`, and use the browser download flow without waiting for the original file handle. They do not mark the original saved. Save As/installed Export suggests the original filename and folder using its remembered file handle, when available. The browser ultimately controls picker/download locations. Run save-recovery-browser.test.cjs for stalled-save regression coverage.

Dependency discovery compares resolved paths inside the granted dependency folder and filters unrelated filenames before native identity checks. File locations are cached only for the current open/save operation. This avoids unnecessary native isSameEntry calls for cyclic schema dependencies while keeping same-name files in separate folders distinct. Unverifiable optional dependencies are skipped with a warning; no filename-only identity merging is used. Run dependency-identity-browser.test.cjs for the hung-native-identity regression.

Read access is enforced by attempting getFile directly. If the browser rejects with NotAllowedError, the app requests permission during an active user gesture or asks you to reselect the file. Fresh and recent opens no longer wait for queryPermission preflights. File-operation failures log their operation and original exception with [Schema Dock files] in the developer console. WorkspaceFiles.diagnostics() returns a bounded in-memory history of operation timing/status/error messages without document contents. Run read-permission-browser.test.cjs for hung-preflight, denied-access and console-reporting coverage.

`node --test ai-providers.test.cjs` covers provider authentication, native options, model pagination/filtering, result parsing, refusals, truncation, errors and key redaction. `node ai-providers-browser.test.cjs` covers all providers in browser/PWA workspaces with mocked APIs, per-provider memory isolation, context/dependencies, local validation/draft editing, cancellation, response downloads and reload/key-storage isolation. No real keys or paid generation are used.


Embedded integration is opt-in with `embed=1`. See [EMBEDDING.md](EMBEDDING.md) for the versioned postMessage API, isolated/read-only sessions, host client, working demo, validation scope and pinned offline distribution. Stable property identifiers are deliberately excluded.
