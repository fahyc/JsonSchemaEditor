# Embedding Schema Dock

Editor distribution **1.0.0-embed.1**, messaging protocol **1**. Serve the static files together, with no build step or backend. The editor and host may have different origins. Open `embed-demo.html` through a local HTTP server for a working host example. No stable property identifiers or other metadata are inserted into schemas.

## Host client

Include `embed-client.js` in the host, and give the container a defined height:

```html
<div id="schema-editor" style="height:80vh"></div>
<script src="/schema-dock/embed-client.js"></script>
<script>
const editor = new SchemaDockEmbed(document.querySelector('#schema-editor'), {
  url: '/schema-dock/index.html'
});
editor.on('saveSchemas', result => {
  // Persist result.schemas in your application. No download occurs.
  console.log(result.activeSchema, result.schemas, result.validation);
  editor.dispose();
});
editor.on('cancel', () => editor.dispose());
editor.on('changed', result => console.log(result.revision, result.schemas));
editor.on('selectionChanged', result => console.log(result.schema, result.pointer));
editor.on('validationChanged', result => console.log(result.validation));
editor.loadSchemas({
  'Project.schema.json': {
    type: 'object',
    properties: { owner: { $ref: 'Person.schema.json' } },
    additionalProperties: false
  },
  'Person.schema.json': {
    type: 'object', properties: { name: { type: 'string' } }
  }
}, 'Project.schema.json', { readOnly: false }).catch(console.error);
// Other host actions (after load):
// await editor.selectProperty('Person.schema.json', '/properties/name');
// await editor.selectProperty('Person.schema.json', '', { openEditor: true });
// await editor.setReadOnly(true);
// const state = await editor.getState();
// await editor.save({ expectedRevision: state.revision });
// await editor.cancel();
</script>
```

Listen for `saveSchemas`/`cancel` for both host-triggered and editor UI actions. Do not persist once from the event and again from the command Promise. Client methods reject errors with `message` and `code`; events without a command have no request ID. `on()` returns an unsubscribe function. `dispose()` removes the iframe, listener and pending requests. Each client creates its own random channel and session IDs.

## Session and persistence

Each iframe accepts **one** `loadSchemas` call, with one to 256 named schemas. Object and boolean schema roots are accepted; unknown keywords are preserved. All required external schemas must be supplied in the registry. References are resolved locally by document name or `$id`; nothing is fetched automatically. Canonical references, including productive cycles, are retained.

Save returns the complete working schema registry, active schema, revision, dirty flag, selection, read-only flag and diagnostics, then closes the editing session. Cancel discards the working workspace and emits `{discarded:true, revision}` without returning working schemas. Neither action downloads, saves to disk or modifies the standalone workspace. Dispose the iframe after either action; create another for a new session. There is no automatic close confirmation: the host controls its dialog and can request state before closing it.

Embedded sessions do not load startup examples, read/write workspace localStorage, open file-history IndexedDB, register a service worker, or load native file-management modules. Changes and graph positions live only in the iframe. A previously installed service worker on that editor origin may still serve the shell; host a pinned bundle at its own versioned path/origin to control upgrades.

Text fields commit on blur. Save blurs the focused field. Edited Rules JSON must be applied, and secondary dialogs must be applied or closed, before saving; otherwise `UNCOMMITTED_EDITS` is returned and the session stays open. Ctrl/Cmd-S invokes the host-save flow. Read-only mode blocks mutations and Undo/Redo in the application mutation layer as well as disabling form controls, while allowing navigation, selection and JSON inspection. Set read-only before offering an uneditable shared schema. A host changing to read-only must first resolve pending edits.

AI is disabled by default. Pass `{ai:true}` to the client (or `ai=1` in the iframe URL) to enable the existing provider UI. Keys remain inside that iframe's memory and are never included in integration messages; the user supplies them there. Save/state/changed payloads then also contain `dataFiles`, the generated working data documents. The host decides whether to persist them. Cancel discards generated drafts. Dispose the iframe to release in-memory provider credentials. Provider calls require network access; the editor itself has no CDN dependencies.

## Raw postMessage protocol

Create an iframe with these query parameters:

```text
index.html?embed=1&parentOrigin=https%3A%2F%2Fhost.example&channel=YOUR_RANDOM_CHANNEL
```

`parentOrigin` must be an exact HTTP(S) origin, with no trailing slash, path or wildcard. Opaque/file origins are rejected. The iframe only accepts messages from its direct parent window at that origin, on the configured channel, using the supported protocol version. The host must equally verify the exact editor origin, iframe window, channel, protocol and session. Configure your host's CSP `frame-src` and editor deployment's `frame-ancestors` for the intended origins. If using a sandbox, permit scripts and a real origin; an opaque sandbox origin is unsupported. The parent and editor are trusted application code; same-origin frames are not a security boundary against a compromised parent.

Every command envelope has:

```json
{
  "protocol": "schema-dock",
  "version": 1,
  "channel": "YOUR_RANDOM_CHANNEL",
  "sessionId": "YOUR_SESSION_ID",
  "requestId": "UNIQUE_REQUEST_ID",
  "type": "loadSchemas",
  "schemas": { "Example.schema.json": { "type": "object" } },
  "activeSchema": "Example.schema.json",
  "readOnly": false
}
```

The iframe emits `ready` with `sessionId:null` and capabilities after initialization. Wait for it before sending `loadSchemas`. IDs are nonempty strings of at most 200 characters. Commands and their replies:

| Command | Additional fields | Reply |
| --- | --- | --- |
| `loadSchemas` | `schemas`, `activeSchema`, `readOnly` (required boolean) | `loaded`, working snapshot |
| `getState` | none | `state`, working snapshot |
| `saveSchemas` | optional `expectedRevision` | `saveSchemas`, final working snapshot |
| `cancel` | none | `cancel`, discarded flag |
| `setReadOnly` | `readOnly` | `readOnlyChanged` |
| `selectProperty` | `schema`, `pointer`, optional `openEditor:true` | `selected`; also emits `selectionChanged` |
| `validateData` | `schema`, JSON `value` | `validationResult` |

Every reply repeats the command request ID. Unsolicited `changed`, `validationChanged`, `selectionChanged`, UI `saveSchemas`, UI `cancel` and UI `error` events have no request ID. `changed` includes a full snapshot after a committed schema/data mutation or Undo/Redo. Revisions begin at zero and increment for committed content changes, not navigation. `dirty` compares content with the original load. Any post-load command may include `expectedRevision` to detect a stale host state.

Selections contain `schema`, an RFC 6901 JSON `pointer`, and a cloned `fragment`. The empty pointer selects the root; `~1` and `~0` escape slash and tilde. Any existing JSON fragment may be selected programmatically; the editor opens a form only for object fragments. UI field selection returns its property schema rather than dereferencing it. Node selection returns the canonical node. Property renames change paths; there are deliberately no stable IDs. If a selected path disappears, selection returns to the active root. Do not use paths as persistent connection identifiers across renames.

Errors use `type:"error", error:{code,message}` and leave the session open unless already ended. Codes include `INVALID_PAYLOAD`, `UNSUPPORTED_VERSION`, `NO_SESSION`, `SESSION_ALREADY_LOADED`, `SESSION_ENDED`, `INVALID_SELECTION`, `REVISION_MISMATCH`, `UNCOMMITTED_EDITS`, and `UNKNOWN_COMMAND`. Malformed envelopes and messages from other windows/origins/channels/sessions are silently ignored. Invalid load payloads receive an error with `sessionId:null`; they may be retried. JSON payload limits: 10 MiB of serialized text, depth 100, 200,000 values, 256 schema documents. Limits are safeguards for a local editor, not a sandbox for hostile schemas or complex regexes.

## Validation and compatibility

`validationChanged` and snapshot `validation` contain `{scope:"schema-structure-and-references", complete:false, issues:[{path,message}]}`. These are structural/reference diagnostics, **not full JSON Schema metaschema validation**. `validateData` uses the existing subset validator, with `scope:"data", complete:false`. Use the host's full validator for authoritative acceptance, dialect handling or unsupported keywords. Saving schemas with unresolved references is allowed and returns diagnostics.

Omitted `additionalProperties` now permits extra fields, as the JSON Schema standard requires. `additionalProperties:false` remains closed, and a schema value constrains dictionary entries. New objects created by Schema Dock still explicitly use `false`. Existing game/example fixtures explicitly close objects or declare dictionaries, so this change retains their validation rules. `patternProperties` now applies all matching patterns, including to declared properties. Other unsupported validation keywords remain preserved in source; this is not a claim of general JSON Schema conformance.

## Pinned, offline distribution

Run `node build-distribution.cjs DESTINATION` to copy an allowlisted static distribution, including icons, generic examples, the host client/demo and this guide. The destination must not exist. `distribution.json` records the release/protocol versions and SHA-256 checksums. No test fixtures, user workspace JSON, provider keys or node_modules are included. Bundle that folder with the host and serve it from a versioned local HTTP(S) endpoint; no internet access is needed unless using optional AI. `file://` embedding is unsupported because it lacks a verifiable origin. Native hosts should expose a suitable local web origin.

Run `node --test embed-core.test.cjs` and `node embed-browser.test.cjs` for standards-default and cross-origin integration regressions. The latter uses Playwright and an installed Edge browser, with local ephemeral test servers only.
