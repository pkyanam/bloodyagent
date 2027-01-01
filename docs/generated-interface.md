# Generated interface (A2UI 1.0)

Status: pure core complete and wired to the journal, CLI and teammate prompt.
Visual drawing and styling are owned by the design lead; this document and
the data files in `examples/generated-interface/` give the catalog and the
eight showcase answers as input. Nothing here draws widgets.

## Files

| File | Role |
| --- | --- |
| `genui.blood` | Pure parser, strict validation, bindings, templates, updates, actions, limits, safety, replay, readable text version, render tree and catalog metadata. No UI framework. |
| `genui_bench.blood` | Developer-only live measurement (`bloody genui-bench OUTDIR compact 0 20`) through the existing OpenCode Go provider code, made-up requests only. |
| `genui_recorded.blood` | Recorded DeepSeek V4.1 Flash answers used by the tests (no user data). |
| `genui_tests.blood` | Schema fixtures, hostile input, updates, replay, action expiry, safety, text version and recorded-answer checks. |
| `examples/generated-interface/` | Catalog and the eight showcase answers as validated A2UI JSONL data files (`01-flights` … `08-callback-form`, plus `catalog.jsonl`). |
| `docs/generated-interface.md` | This contract, supported parts, structural mapping and gaps. |

## A2UI 1.0 supported

Catalog id: `https://bloodyagent.com/a2ui/v1/catalog.json`.
`gen_renderer_capabilities()` returns the 1.0 renderer capabilities object
with that one supported catalog.

**Messages**

- `createSurface` with `surfaceId`, optional `catalogId` (must be ours when
  present), optional `sendDataModel`, inline `components` and `dataModel`,
  optional `metadata.extensions`. Data model is applied before components.
- `updateComponents` — flat adjacency list; add or replace by `id`, in any
  order; missing child references render a placeholder while streaming.
  Updates reopen a closed surface if it is updated by a later reply.
- `updateDataModel` — JSON Pointer path, strict upsert, `value: null` deletes
  the key/value at the path, omitted path or `/` replaces the root. Root may
  become any JSON value after creation.
- `deleteSurface` — removes a surface; unknown ids are a no-op.
- Envelope validation is strict: `version` exactly `"1.0"`, exactly one
  message key, no unknown fields, no duplicate JSON keys (checked at parse
  time, unlike plain `JSON.parse`).
- Component ids follow an ASCII subset of UAX #31
  (`[A-Za-z_][A-Za-z0-9_]*`, at most 64 bytes). Unknown properties, wrong
  value kinds, unknown components and unknown catalogs are rejected.
- Component graph: cycles and depth over 12 are rejected; component count,
  child count and expanded template count are bounded.

**Bindings**

- `{"@path": "/pointer"}` with RFC 6901 escaping, normalized slashes and a
  root or relative collection scope; missing data resolves to null/empty.
- Child templates `{"componentId": "...", "path": "/items"}` with relative
  bindings and `@index` (optional `offset`). Nested templates are bounded.
- `formatString` with `${path}`, `${@index}`, `${@index(offset: n)}` and
  `\${` escaping. Values convert to text (numbers, booleans, JSON for
  containers).
- Two-way input binding: `gen_write_binding` validates type, binding, secret
  status, path, data depth/size and updates the surface data model. The
  local edits are view state until an action carries the declared context
  values back to the bot.

**Actions**

- `Button` `action.event` with `name`, optional `userMessage`, optional
  `context` map of dynamic values; `Button` local `functionCall` supports
  `openUrl` only. `Link` uses `href` and validates the scheme on open.
- Renderer-to-agent JSON matches the v1.0 `action` message shape. The pure
  API returns both the event JSON and a readable person message:
  `Interface · <userMessage or name> — key = value, ...`.
- `Book.ui_action` verifies the payload against the replayed journal surface
  (same bot, component, action name, exact declared context keys, active and
  unexpired surface), then journals a normal **user** event with `ui_action`
  holding the structured event. It triggers a normal model turn, is visible
  as the person's message and never touches approval/pending state.
- `Button` in generated interface can never approve, deny, grant access or
  call a tool directly.
- Surfaces are live for 24 hours after the last bot update
  (`UI_ACTION_TTL_SECS`). A new reply, plain answer or user/action message
  closes older surfaces; an expired or closed surface rejects actions and
  the renderer marks controls inactive ("old controls go quiet").

**0.9 mapping (cheap path)**

`v0.9`, `v0.9.1`, `0.9` and `0.9.1` messages are mapped before validation:
version becomes `"1.0"`, `createSurface.theme` is dropped, `updateDataModel`
with no `value` becomes `value: null`, and the recursive `path`/`call`/
`checks` keys map to `@path`/`@call`/`@checks`. Since checks are unsupported,
0.9 components using checks still fail cleanly. v0.8 and older are rejected.

## Not supported / gaps

- `callRendererFunction` and `agentFunctionResponse` are rejected with
  `UNSUPPORTED`; there is no renderer-side RPC or agent function runtime.
- `sendDataModel` is parsed and stored, but there is no transport metadata
  layer yet to attach the full model to outgoing messages.
- `@checks` and validation functions (`required`, `regex`, `length`,
  `numeric`, `email`, `and`/`or`/`not`) are rejected. Only `@index`,
  `formatString` and local `openUrl` are implemented.
- `formatString` does not support nested function expressions, parentheses,
  positional arguments, `formatNumber`, `formatCurrency`, `formatDate`,
  `pluralize` or locale formatting.
- `@metadata` is validated for shape only and ignored.
- Basic Catalog components (`Icon`, `Tabs`, `Modal`, `CheckBox`,
  `TextField`, `ChoicePicker`, `DateTimeInput`, `Video`, `AudioPlayer`) are
  not in our catalog; messages using them fail with an unknown component or
  catalog error and show the readable fallback.
- `updateComponents` replaces by id, but component property-level merge is
  whole-component replacement.
- The pure module has a resolved `GNode` tree and a text renderer, not pixel
  measurement or visual styling; drawing and styling are the design lead's part.
- Images are always off until the checked image loader exists in the core.
- Secret fields produce a `SecretPlan` for `request_secret`; the real secure
  form and Keychain are owned by SECRETS and not wired here.
- There is no tool registration yet; COMPUTER owns `tools.blood`. The stable
  pure interface is `genui_system_instruction()`, `genui_split_reply`,
  `gen_action_for`, `Book.ui_action`, `gen_stream_text`
  and `gen_history_text`.

## Catalog (25 components)

Every component has a strict schema in `catalog_props`. `options` accepts
either text items or `{label, value}` objects. Charts, tables and steps
values may be literal or bound to the data model. Labels should stay short;
literal text fields are limited to 8 KiB, ids to 64 bytes, strings to
2048 bytes, lists to 48 items (Tables up to 96 rows, Steps up to 12, Charts
up to 48 points).

### Structural mapping (layout only)

Each catalog item maps to one structural part. Visual styling, tokens and
widget drawing are the design lead's decision; this table fixes only what
each item contains and how it is laid out.

| Catalog item | Structure and layout role |
| --- | --- |
| `Text` | One text block. `variant` names the semantic role (`body`, `caption`, `strong`, `mono`, `muted`). |
| `Heading` | One heading text block; `level` 1–3 is the outline depth. |
| `Image` | An image area with `alt` text and optional `caption`. While the checked loader is absent it is a blocked image area showing the reason. |
| `Divider` | A horizontal separator between neighbouring parts. |
| `Card` | A single-child container that groups its child as one unit. |
| `Row` | A horizontal container of children, with cross-axis `align` (`start`, `center`, `end`, `stretch`). |
| `Column` | A vertical container of children, with `align`. |
| `List` | A vertical collection of children, in a list role. |
| `Table` | Columns (header labels, keys, optional right alignment) over body rows; optional `sortable` header controls; optional caption. |
| `Badge` | A compact inline label with a semantic tone (`neutral`, `success`, `danger`). |
| `Button` | A button with a label and an action; inactive when the surface is closed or expired. |
| `Link` | An inline link showing its label and host; the link opens only after scheme validation. |
| `Choice` | A label and single-selection option set (segmented or list layout), bound to one value. |
| `MultiChoice` | A label and multi-selection option rows, bound to a value list. |
| `TextInput` | A label and single- or multi-line text field bound to a value; `placeholder` when empty. Secret-like fields become a secure request instead of a field. |
| `Number` | A label, numeric field bound to a value, optional min/max/step, and unit suffix. |
| `Date` | A label and date field bound to a string value, optional min/max. |
| `Slider` | A label and current value over a range control (min, max, step, unit) bound to a number. |
| `Switch` | A label, optional description and a boolean toggle bound to checked. |
| `Progress` | A label, value readout and progress bar filled to `value` of `max` (default 100). |
| `Chart` | A title, plot region, labels/legend and optional caption. Kinds: `bar`, `line`, `area`, `donut`, `inline`. Values are exposed as a text summary for assistive technology. |
| `Code` | A language label, a monospaced code block and optional caption. |
| `Diff` | A title/path and line rows marked added, removed or context. |
| `File` | A non-interactive file row with name and optional metadata. |
| `Steps` | A title and an ordered list of step rows with label, optional detail and status (`done`, `current`, `pending`, `error`). |

### Structural requirements across variants

The same structure must work in light and dark appearance, increased
contrast, reduced transparency and reduced motion, in a parent column from
420 to 720 points wide, and in both window modes. Every interactive part is
keyboard reachable with a visible focus state and an accessible name
(`@accessibility.label`, otherwise inferred from its label/text/title);
charts expose their values; tables expose headers and cells; closed or
expired surfaces expose inactive controls and a readable state. Styling
values come from `ui/tokens.blood`; no coloured left bar on cards and no
imitating system approval, secure-form or full-access framing.

## Bot format and reliability

Bots answer with normal prose plus **one** fenced block tagged `a2ui`
containing JSON Lines. The chosen compact format is a single
`createSurface` carrying `components` and `dataModel` inline; later
`updateDataModel`/`updateComponents`/`deleteSurface` lines update or remove
it. The short instruction and example live in
`genui_system_instruction()`; `genui_streaming_instruction()` is the
three-message comparison format. `bagvision.teammate` appends the instruction
to the system prompt. `genui_split_reply` strips the block from the prose;
a missing/invalid block leaves the prose and adds a small readable
`Interface unavailable · …` fallback (never breaks the chat).

The eight showcase answers and the full catalog live in
`examples/generated-interface/` (`01-flights.jsonl` … `08-callback-form.jsonl`,
`catalog.jsonl`); `genui_tests.blood` validates them and checks their text
versions.

### Measurement (DeepSeek V4.1 Flash via OpenCode Go)

Run on 2026-12-31 with `bloody genui-bench`, existing provider code, 20
fixed made-up requests in `genui_bench.blood`, one live answer per request,
**28 total calls** (20 compact + 8 canonical pilot; ≤30 limit). No user data.
Token counts are byte-based estimates (`ceil(bytes/4)`), not a tokenizer.

| Format | Calls | Valid | Valid rate | Avg interface size | Avg reply | Instruction |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Compact one-shot `createSurface` (chosen) | 20 | 19 | 95% | 932 B ≈ 233 tok | 1033 B ≈ 258 tok | 2431 B ≈ 608 tok |
| Canonical 3-message stream (pilot) | 8 | 8 | 100% | 1065 B ≈ 266 tok | 1198 B ≈ 300 tok | 2414 B ≈ 604 tok |

On the overlapping first 8 requests both formats were 8/8 valid after the
catalog accepted `{label, value}` option objects; compact is ~13% smaller
per interface and avoids three envelopes per answer, so compact is chosen.
The two first-pass failures in compact were the same `Choice` options
ambiguity (now accepted); the remaining failure omitted the `a2ui` fence and
is shown as a readable fallback. Recorded answers are in
`genui_recorded.blood`; `genui_tests.blood` asserts 19/20 compact and 8/8
canonical valid under the final parser.

## Journal, CLI and replay

`Entry`/`Row` carry `ui` (the validated A2UI JSONL block),
`ui_error` (readable fallback) and `ui_action` (structured action event).
Older journal lines without them decode with empty defaults.
`Book.finish` splits the reply and stores prose in `text`; `genui_split_reply`
validates before storing. `Book.prepare` handles `bloody ui-action NAME JSON`
and journals the verified action as a `user` event. `gen_replay_rows` over
journal rows rebuilds surfaces deterministically, closing old surfaces on
new user/reply rows; the same replay feeds action verification.

CLI:

- `bloody history NAME --text` prints the readable transcript including
  interfaces (JSON rows stay on `history NAME` for the app).
- `bloody ui-text FILE` parses a stream and prints the readable version or
  fallback.
- `bloody genui-bench OUTDIR compact 0 20` measures the provider.

Text version covers headings, wrapped text, tables with aligned columns,
charts with bar/values/percentages and summaries, diffs, steps, code,
inputs with values or `[Secure field — opens secure form]`, links with
hosts, progress and inactive notes—never raw JSON.

## Safety and limits

- **Limits:** stream ≤ 65,536 B, single message ≤ 32,768 B, ≤128 messages
  per block, ≤200 components, depth ≤12, ≤8 active surfaces, update rate
  ≤40 messages/second per surface (recovers next second), data depth ≤10,
  data JSON ≤32,768 B, expanded tree ≤600 nodes, strings ≤2 KiB, text
  ≤8 KiB, labels/options ≤160 B.
- **Text:** C0 controls (except newline/tab), DEL/C1, bidi controls and
  isolates (U+061C, U+200E/F, U+202A–E, U+2066–9), zero-width/invisible
  characters, BOM and tag characters are rejected. Reserved system-card
  wording (`Approval needed`, `Full access`, `Secure form`, `Approve/Deny
  request`, `Turn on Full access`, `Request is closed or expired`) and
  shield/lock glyphs are rejected in literal component text; bound data that
  imitates them is neutralised to `[text hidden]` when displayed. Approval,
  secure-form and full-access components do not exist in the catalog, so
  unknown lookalike component names are rejected.
- **Secrets:** labels/placeholders/paths mentioning password, passcode,
  PIN, verification/one-time code, OTP/2FA/MFA, card number/CVV/CVC/security
  code, API key/token/private key/seed phrase produce a `SecretPlan`; the
  input is never shown and writes are refused (`SECRET_REQUIRED`). Wiring
  `SecretPlan` to the SECRETS `request_secret` flow is still needed.
- **Links:** only http, https and mailto pass `link_plan`; userinfo and
  control characters are refused; UI shows the host, not a misleading URL.
  `openUrl` local action rechecks the same rules.
- **Images:** `image_plan` refuses every address until the core's checked
  image loader (size/type checks, no cookies) exists; remote URLs are off.
- **Isolation:** the catalog has no file, path, shell, command, network or
  other-bot components. Actions are scoped to a surface in one bot's
  journal; surface data paths resolve only inside that surface's data model.

## Still needed from other owners

- **Design lead:** draw and style the catalog and the eight showcase data
  files in `examples/generated-interface/`; all visual decisions belong
  there.
- **SECRETS:** accept the `SecretPlan`/`request_secret` descriptor from a
  secret-like field and return a reference; replace the placeholder with
  the system secure form.
- **Core:** expose a checked image loader and a place to append streaming
  `updateDataModel` rows from long-running work. Optionally let the tool
  registry expose `show_ui` with the same catalog (COMPUTER owns
  `tools.blood`).
