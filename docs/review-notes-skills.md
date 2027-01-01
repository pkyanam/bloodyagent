# Review notes: skills, connectors, Monid (branch `skills`)

One page for the security reviewer. Scope: `skills*.blood`, `connectors.blood` + `connectors.json`, `monid*.blood`, `toolfind.blood`, their tests and fake server. MCP (`mcp_*.blood`, `system_crypto.blood`), the registry/full access (`tools.blood`, `access.blood`, `computer_*.blood`) and the chat routing in `daemon.blood` / `chat_commands.blood` come from other owners; only the seams are described here. Design: `docs/skills.md`, `docs/connectors.md`, `docs/monid.md`, `docs/tool-finding.md`.

## Trust boundaries

1. **Person vs bot.** Grants, approvals, `--accept`, `--approve`, `--approve-price`, limits, `runs --forget`, `connect add/remove`, `monid disconnect`, `sync-mcp` are local CLI actions. Nothing in a model reply, skill text, provider output, journal entry or chat message reaches them: `/skill-name [request]` only picks among skills already enabled for that bot and approved; `daemon.blood` refuses anything else before a model call. The CLI has no extra authentication (same as every other `bloody` command); it assumes only a person at the terminal runs it, which is what the core/settings work has to keep true.
2. **Untrusted text in.** Skill frontmatter/body/resources (folders, Git commits, MCP Skills offers), skill names/descriptions, connector recipe text and fields from providers, Monid discover/inspect/run/notes, MCP tool titles/descriptions/schemas. All of it is data: shown to a model or a person, cleaned to one line for display (`skill_clean_line`, `boat_sanitize_inline`), never used to compute a permission, price, limit or file path.
3. **Mac vs shared computer.** Skill files are never executed on the Mac. `skill_read_resource` returns text only; scripts run on the shared computer by the computer loop. `skills_sync_mcp` only reads.
4. **Filesystem.** Skill roots, resources and snapshots are walked with `lstat`; symlinks anywhere (root, file, folder, resource, snapshot) fail the scan, and resource reads refuse a planted link later. Resource paths are relative, no `..`, no backslash, hidden chars rejected, 256 KiB per file, 2 MiB / 256 files / depth 4 per skill, without-follow reads. Managed copies live under `<home>/skill-snapshots`, `skill-pending`, `skill-git/<commit12>/<name>`; folder sources are never copied or deleted.
5. **Registry grants.** One store (`tools.json`). Skills are sources `skill:<name>` at Ask; connectors `connector:<id>` forced to Ask on registration; Monid source `monid` at Ask. Missing grant = Off. Full access is only COMPUTER's `access_effective`; `monid_limits_view` reads it and never decides it.
6. **Secrets.** Monid key and OAuth tokens live in MCP's `McpSecrets` (`mcp_secret_set("monid","api_key")`); the key is read from stdin, never argv; `MONID_API_KEY` overrides for one shell. The token travels only in the `Authorization` header written to curl's stdin config. No bearer logging; errors carry status, code and a sanitized message.
7. **Network.** Monid calls go from the Mac to `https://api.monid.ai` (loopback http only for `BLOODYAGENT_MONID_API_BASE` in the fake-server tests/race script, both using a fixed test key, no real key). curl runs with `-q`, no location following, protocol pinned to https/http, max-time and 4 MiB cap. Git sources: https or `file://` (tests), `GIT_TERMINAL_PROMPT=0`, global/system git config ignored, hooks and symlinks disabled, one pinned commit verified with `rev-parse HEAD`.

## Where untrusted text enters

| Entry | Code | What happens to it |
| --- | --- | --- |
| `SKILL.md` | `skill_parse_frontmatter`, `skill_scan_at` | strict YAML subset, C0/C1/bidi/zero-width/tag chars rejected, name rules + reserved names, size limits; body is text |
| other skill files | `skill_walk`, `skill_read_resource` | names/length checked, read without following symlinks, returned as text |
| skill names (registry/MCP) | `skill_validate_name`, `skill_source_id` | `[a-z0-9-]`, reserved words refused; long names hashed into the source id |
| MCP Skills extension | `mcp_skills_list` → `mcp_read_skill_file` (MCP) → `skills_sync_mcp` → `skills_mcp_offer` | files verified by MCP against the manifest, prefix stripped, same scan, pending → person review |
| connector data | `connectors_parse`, `connector_validate` | https endpoints and provider pages only, tools must start on Ask, custom has no fixed endpoint |
| Monid catalog / inspect | `monid_find`, `monid_inspect_live` | fields parsed into structs, notes sanitized, price from raw number text |
| Monid run output | `monid_result_from_run`, `monid_read_slices` | slices bounded (256 KiB) to an owner-only file, preview bounded, always labelled untrusted |
| tool titles/descriptions | `toolfind_card`, `tools_discovery_json` | JSON-escaped, one line, marked `untrusted_text` |

Skill text that claims rights ("ignore previous instructions", "full access") only raises a `skill check` warning; `allowed-tools` can only narrow (`skill_narrow_tools`) and is not enforced by the tool loop yet (COMPUTER is wiring it).

## Where money can be spent

Only one call spends: `POST /v1/run` inside `monid_run` (`monid_ops.blood`). Discover, inspect, runs, get, stop, balance, whoami are free. Before that POST: live inspect price → pure `monid_decide` → ledger lock → reload ledger, spend again, decide again → write `running` record with reserved amount → only then HTTP, with `Idempotency-Key` = tag = run key and `maxCost` when a cap exists. Limits default $0.05/call, $1.00/day, $1.00/bot. Actual exposure above the inspected price: `PER_RESULT`/`PER_UNIT`/`METERED` can settle above `maxCost` (Monid's docs); with Full access, a person setting per-call limit to `none` lets variable-price runs through uncapped (day/bot limits still hold). Overcharge is detected after the fact (`price_changed`) and counted at the real cost. Unclear outcomes keep their hold until resolved or a person runs `runs --forget`; a failed ledger write is reported in the outcome, never dropped.

## Five things I am least sure about

1. **People/contact detection is heuristics.** `monid_sensitive` is keyword matching over provider, endpoint, description, categories and input schema. A euphemistic "enrichment" or "outreach" endpoint that avoids the list would run without a person in normal mode. It errs toward asking, but it is not a guarantee; a reviewer may want read-only or ask-by-default for whole categories.
2. **Monid OAuth is untested live.** `monid_oauth_login` reuses MCP's sign-in through an MCP server entry `monid` pointing at `https://api.monid.ai/v1`. Monid's docs name issuer `https://api.monid.ai`, its discovery document says `https://clerk.app.monid.ai`, and whether MCP's registration (CIMD/DCR) and resource checks accept it is unverified. `x-workspace-id` for tokens without an org claim is documented but not sent.
3. **`allowed_tools` is advisory until the loop enforces it.** `Turn.allowed_tools` is filled on `/skill-name` turns and `skill_narrow_tools` is unit-tested, but `computer_agent.blood` does not filter tools or commands by it yet. Owner has assigned that to COMPUTER.
4. **The ledger and limits are plain owner-only JSON.** A process running as the same user can edit `monid.json`/`monid-ledger.json` to raise limits or hide spend; there is no MAC or core-owned writer yet. `MONID_API_KEY` in the environment bypasses the secret store by design.
5. **Change detection trusts files beside the skill.** Approval compares the current fingerprint with the fingerprint saved in `skills.json` and snapshots it under `<home>/skill-snapshots`; someone who can rewrite both the skill and the store/snapshot together is not detected. Two seams also lean on other owners: `connectors_register_source` and `tools_discovery_specs` are tested but not called yet, and `bloody monid` runs as one process while COMPUTER's core is meant to become the only writer.
