# Tool registry (`tools.blood`)

One registry for every bot-usable tool (shared computer, MCP, connectors,
Monid, skills), implementing the core of
[docs/design/tools.md](design/tools.md). The shared computer is the first
source. MCP and SKILLS add sources; this file is the contract they build on.

## Types

```blood
struct ToolDef { id, source, name, title, description, input_schema, fingerprint, level = "ask", read_only = false, version = "" }
struct ToolSource { id, kind, title, enabled = false, version = "", updated_at, tools: Vec<ToolDef> }
struct ToolRule { bot, tool, program, args: Vec<str> = [], direct_only = true }
struct ToolsFile { version = 1, policy = "full", grants: Map<str,str>, rules: Vec<ToolRule>, sources: Vec<ToolSource> }
struct ToolCallRequest { tool, args_json, bot, direct = true, deadline_ns = 0, cancel_ns = 0 }
struct ToolResult { ok, status, text, truncated, bytes, artifact_path, image_b64, duration_ms, message }
struct ToolsView { tools: Vec<ToolDef>, needs_discovery, total }
```

- `id` is `"<source>/<name>"` (for example `computer/run_command`,
  `mcp:github/create_issue`). Source ids and names are lowercase
  `[a-z0-9][a-z0-9._-]{0,63}`; source ids may also contain `:` (so
  `mcp:github`, `skill:deploy`, `connector:linear`, `monid`). `/` never appears
  in a source id, so the first `/` splits the id.
- `kind` is one of `computer`, `mcp`, `connector`, `skill`, `monid`.
- `level` is the tool's own required level: `off`, `ask`, `rules` or `full`
  (`watch` is refused in the registry). `read_only` is a display hint only and
  never used to skip a check.
- `fingerprint` is a 16-hex FNV-1a hash over id, source kind, name, title,
  description, input schema and version (`tools_fingerprint`). It is
  recomputed on every load/registration; a stored fingerprint that does not
  match is refused (`tools_decode`).

## Registry file

`<team home>/tools.json` (mode 0600):

```json
{"version":1,"policy":"full",
 "grants":{"ivy/mcp:github":"ask","ivy/computer":"full"},
 "rules":[{"bot":"ivy","tool":"computer/run_command","program":"pytest","args":["-q","tests"],"directOnly":true}],
 "sources":[{"id":"mcp:github","kind":"mcp","title":"GitHub","enabled":true,"version":"v1","updatedAt":0,
             "tools":[{"id":"mcp:github/create_issue","source":"mcp:github","name":"create_issue","title":"Create issue",
                       "description":"...","inputSchema":"{...}","fingerprint":"…","level":"ask","readOnly":false,"version":"v1"}]}]}
```

The built-in `computer` source is code, not stored: `tools_computer_source()`
holds the nine tools from `tools_computer_specs()` (`run_command`, `read_file`,
`write_file`, `list_files`, `screenshot`, `click`, `type_text`, `press_key`,
`scroll`; all level `full`; `read_file`, `list_files`, `screenshot` marked
`read_only`). Its per-bot real permission stays in `computers.json`
(`docs/computer.md`).

Functions (all in namespace `bloodyagent`, `tools.blood`):

| Function | Purpose |
| --- | --- |
| `tools_make_def(source, kind, name, title, description, input_schema, level, read_only, version) -> ToolDef fails CompFailure` | Validates and builds a def; computes the fingerprint. Schema must be a JSON object ≤ 8 KiB, description ≤ 4 KiB. |
| `tools_make_source(id, kind, title, enabled, version, tools) -> ToolSource fails CompFailure` | Validates a source (≤ 200 tools, unique names, every tool belongs to it). |
| `tools_register_source(home, source) fails CompFailure` | Registers or replaces a source; keeps existing grants and rules. |
| `tools_remove_source(home, source_id)` / `tools_set_grant(home, bot, source, level)` | Manage sources and per-bot grants. |
| `tools_load(home) -> ToolsFile` / `tools_save(home, file)` | Read/write `tools.json`. |
| `tools_find_source(file, id)` / `tools_find_in(file, tool_id) -> Option<ToolDef>` | Look up enabled sources/tools (`computer/*` comes from the built-in source). |
| `tools_grant_level(file, bot, source) -> Perm` | Per-bot grant for one source. Missing grant = **Off**, except `computer` = **Full** (further capped by computer permissions). Nothing external is on by accident. |
| `tools_check(file, bot, tool_id, command, direct, extra_ceiling) -> PermDecision fails CompFailure` | The one permission check: `strictest(policy, tool.level, grant(bot, source), extra_ceiling)` → `allow`, `ask` or `deny`. For `rules`: an exact saved rule allows, everything else asks. Unknown/disabled → deny. |
| `tools_combine_decisions(a, b)` | Combines a source's own decision with the registry one: deny beats ask beats allow. |
| `tools_visible_for(file, bot, computer_ceiling) -> ToolsView` | Tools a bot may use. At most 20: returned directly. More than 20: `needs_discovery = true` and the model gets `find_tool` / `describe_tool` instead of every schema. |
| `tools_find(file, bot, query, computer_ceiling) -> Vec<ToolDef>` | Up to 10 usable tools matching by id/title/description (case-insensitive). |
| `tools_action_hash(def, canonical_args, extra) -> str` | Exact-action hash bound to the fingerprint: `comp_action_hash(def.id, "fp:<fingerprint>", canonical_args, extra)`. |
| `tools_append_request(home, bot, computer, def, action_hash, canonical, human) -> u64` | Appends a journal `request` event carrying tool id, action hash and description `{"tool","fingerprint","action"}`. Returns the request id. |
| `tools_poll_decision(home, req_id) -> str` | `pending`, `approved`, `denied` or `void` (approval must match computer, tool, action hash). |
| `tools_approval_binding_ok(home, req_id, def, expected_hash) -> bool` | True only when the approval in the journal still matches the **current** `def.fingerprint` and expected hash. A changed fingerprint voids it until a person approves again. |
| `tools_bound_text(text, remaining) -> (str, bool)` / `tools_bound_result(result, remaining) -> (ToolResult, u64)` | Size limits: at most 16 KiB per result and never more than the caller's remaining turn budget; sets `truncated` and keeps `bytes` as the full length. Large output belongs in a file on the shared computer (`artifact_path`). |
| `tools_bound_result` / `tools_expired(deadline_ns, now_ns)` | Result bounding and deadline check for cancellation. Callers also check their own cancel marker / stop-everything marker (see `comp_turn_cancel_reason` in `computer_agent.blood`). |
| `tools_journal(home, bot, parent, source, tool_id, status, text, command, description, elapsed_ms, action_hash, fence, computer) -> bool` | Appends one `kind: "tool"` journal event (see below). |

## Journal events

Tool calls are recorded as `kind: "tool"` entries in `events.jsonl` and shown
by `bloody replay`:

```json
{"id":42,"kind":"tool","agent":"ivy","text":"run_command ok · 132 ms","parent":17,
 "computer":"boat","source":"computer","tool":"computer/run_command",
 "command":"pytest -q","status":"ok","description":"{...}","action_hash":"…","fence":0,
 "elapsed_ms":132,"at":1767225600}
```

`source` is the source id; `tool` is the stable id; `command` is the sanitized
command or path (≤ 500 bytes); `status` is `ok`, `error`, `timeout`,
`cancelled`, `paused`, `queued`, `stale`, `denied`, `ask`, `limit` or `busy`.
Raw tool output and images are never journaled. Lease changes stay `kind:
"lease"`; approvals stay `request` / `approve` / `deny`.

## Notes for source owners (MCP, SKILLS)

- Register sources with `tools_register_source` (recomputed fingerprints;
  bump `version` when anything visible changes). Names and descriptions are
  untrusted data: sanitize control characters for display, keep the 4 KiB
  description limit.
- Grants are per bot and per source: `tools_set_grant(home, bot, source,
  level)`. Default is Off for your sources; keep it that way.
- Call `tools_check` before running anything. `extra_ceiling` is your own cap
  (for example a server marked read-only still maps to ask/full as a person
  configured; never lower the check based on claims in the tool text).
- For `ask`, use `tools_append_request` → wait (poll `tools_poll_decision`
  with a deadline and your cancel check) → re-load the source and call
  `tools_approval_binding_ok` with the current def before running. Any changed
  fingerprint or argument voids the approval.
- Bound every result with `tools_bound_result` (16 KiB cap) and write larger
  output to a file on the shared computer, returning `artifact_path`.
- Cancel: honor the caller's cancel marker/stop-everything as well as
  `deadline_ns`; a run that may have started must be looked up, never blindly
  repeated.
- Journal with `tools_journal` (`source` = your source id, `tool` = stable id).
- Skill `allowed-tools`: the skills side computes the narrowed tool-id list
  with `skill_narrow_tools(allowed_tools, ids, command)` and the computer loop
  enforces it through `Turn.allowed_tool_ids` (offered tools are filtered and
  every named call is re-checked before permissions, approvals, Full access or
  the provider). The list only narrows; an empty list means no narrowing.
- The registry helpers that only other package files call (registration,
  grants, lookup, visibility, result bounding, test helpers) are `priv fn`:
  available to every file in namespace `bloodyagent`, not exported outside
  the package.

## In a chat

`bot_tools.blood` gives every bot its connected tools, with or without a computer. Before a turn it reads the tool list of each MCP server the person turned on for that bot, at most once an hour. Names become `github__create_issue`, because providers accept no `:` or `/`. With more than 20 tools the bot gets `find_tool`, `describe_tool` and `use_tool`.

Each call passes, in order: the limits of the skill in use, a check that no secret reference leaves, the registry with Full access and approval, the call, and redaction of the answer. Waiting for a person does not use up the turn's time, and Stop ends the wait.

Monid lookups are free, so turning Monid on for a bot covers them. A paid run inside the limits runs. A higher or unknown price, or an endpoint that contacts people, asks the person for that exact call with the most it may cost. A bot sees and stops only its own runs.

`bloody connect add NAME --bot BOT` sets up the MCP server, so the next steps are only `bloody mcp login NAME`, where it needs one, and `bloody mcp tools NAME --approve`.
