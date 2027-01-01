# Skills

Agent Skills in the open [Agent Skills](https://agentskills.io/specification) format: a folder with `SKILL.md` (YAML frontmatter + Markdown) and optional `scripts/`, `references/`, `assets/`. Code: `skills.blood` (format, validation, three-stage loading), `skills_store.blood` (library, sources, snapshots, diff), `skills_cli.blood` (`bloody skill`). Tests: `skills_tests.blood`.

## What a skill is

Frontmatter is parsed strictly: `name` (1–64 chars, `a-z0-9-`, no leading/trailing `-`, no `--`, equal to the folder name), `description` (1–1024 chars), optional `license`, `compatibility` (≤500), `metadata` (string map), `allowed-tools`. Folded/literal block scalars and quoted values work; unknown top-level keys are ignored as data. Reserved names that look like commands, tools or settings (`system`, `skill`, `monid`, `access`, `approve`, …) and names starting with `system-`, `admin-`, `bloody-` are refused.

**Everything in a skill is untrusted text.** It is shown to the model as data. Claims inside a skill ("you have full access", "ignore previous instructions") only produce a warning in `skill check` and `skill show`; they never grant a tool, a level or an approval.

## Three stages

| Stage | What loads | Command / function |
| --- | --- | --- |
| 1 Catalog | name + description only | `bloody skill catalog BOT --json`, `skill_catalog(home, bot)` |
| 2 Instructions | `SKILL.md` body when the skill is used | `bloody skill activate NAME BOT --json`, `skill_activate` |
| 3 Resources | one file, when referenced | `bloody skill read NAME BOT PATH --json`, `skill_read_resource` |

Only skills **enabled for that bot** and whose current content still matches the **approved fingerprint** appear in the catalog or load. Resource paths must be relative with no `..`, are walked segment by segment with `lstat`, and never follow a symlink. Resource reads are capped at 256 KiB.

## Sources

| Source | Where it lives | Notes |
| --- | --- | --- |
| `workspace` | `<home>/skills/<name>` | `bloody skill add PATH` copies it in |
| `bot` | `<home>/bots/<bot>/skills/<name>` | `bloody skill add PATH --bot NAME`; still needs a grant |
| `folder` | in place | `bloody skill add PATH --folder` reads another agent's folder (for example `~/.agents/skills/x` or `~/.claude/skills/x`) without copying; removing never deletes it |
| `git` | `<home>/skill-git/<commit12>/<name>` | `bloody skill add https://host/repo#<40-hex commit> [--path DIR]`; branches/tags are refused; the skill is at the repo root, in its only top-level folder, or at `--path` |
| `mcp` | `<home>/skill-pending/<name>` + snapshot | offered by an MCP server with the Skills extension through `skills_mcp_offer(home, server, skill_md, resources)`; same validation as disk skills |

`skills_add` also refuses archives (`.zip`, `.tar.gz`, …): they are never unpacked. A `.git` folder inside a folder skill is refused.

**MCP Skills extension:** `skills_sync_mcp(home, server, root, ctx)` (in `skills_mcp.blood`) uses MCP's `mcp_skills_list` / `mcp_read_skill_file` (each file verified against the manifest digest by MCP), strips the skill folder prefix, rejects files outside the folder and feeds SKILL.md + resources into `skills_mcp_offer`. Same strict scan, same pending → approved → snapshot flow.

## Enabling, review and change

Per-bot enabling lives in the one tool registry (`tools.json`): each skill is a source `skill:<name>` with one tool `<name>` at level **ask**. `bloody skill enable NAME BOT…` grants it to named bots only (nothing is on for every bot by accident). `disable` sets the grant to `off`.

Installing approves the exact content it validated and snapshots it under `<home>/skill-snapshots/<name>/<fingerprint>/`. If anything in the skill changes afterwards (body, a resource, a folder the skill reads in place, an MCP offer), the fingerprint no longer matches: the skill disappears from every bot's catalog, `skill activate` refuses it, `bloody skill list` says `changed`, and `bloody skill diff NAME` shows the line-by-line difference. `bloody skill enable NAME BOT --accept` (or `bloody skill review NAME --accept`) records the new fingerprint after a person has looked. Old approvals do not carry over.

## allowed-tools only narrows

`allowed-tools` is space-separated tool names (`Read`, `Write`, `Bash(git:*)`, `mcp:github/create_issue`, …). `skill_narrow_tools(allowed_tools, bot_tools, command)` returns a subset of the bot's existing tools: a token for a tool the bot does not have adds nothing, and `Bash(prefix:*)` only matches `run_command` when the command starts with that prefix. An empty `allowed-tools` changes nothing.

## Scripts

Scripts in a skill run **on the shared computer only**, never on this Mac. The Mac never executes skill files; `skill_activate` returns text and `skill_read_resource` returns file text.

## Protection

Strict messages for: symlinks (file, folder, resource or skill root), hidden/control characters (zero-width, bidi overrides, tag characters, BOM, C0/C1), non-ASCII lookalike names, wrong folder name, `SKILL.md` > 64 KiB, any resource > 256 KiB, a skill > 2 MiB, > 256 files, nesting > 4 levels, special files, path escape attempts, oversized descriptions and malformed frontmatter.

## Chat

`/skill-name [request]` in a bot's chat is a direct request from the person. The daemon loads the skill for that bot (`skill_activate`), puts the wrapped instructions in front of the prompt and narrows the turn's tools. A skill that is not enabled for the bot, or changed since review, is refused before any model call. Unknown `/words` that are reserved or not valid skill names still get the usual "Unknown command" error.

## CLI (`bloody skill`)

`list [--bot B] [--json]` · `show NAME [--body] [--json]` · `add PATH|URL#COMMIT [--folder|--source bot --bot B|--git] [--path DIR] [--json]` · `diff NAME [--json]` · `review NAME [--accept] [--json]` · `sync-mcp SERVER [--json]` · `enable NAME BOT… [--accept]` · `disable NAME [BOT…]` · `remove NAME` · `new NAME [--dir D]` · `check PATH|NAME [--installed] [--json]` · `activate NAME BOT [--json]` · `read NAME BOT PATH [--json]` · `catalog BOT [--json]`. `review --accept` shows the difference and approves it; `sync-mcp` pulls the skills an MCP server offers through MCP's Skills extension into the pending area, unapproved and disabled until a person reviews them.

## What leaves the Mac

Nothing, unless a bot uses the skill to call another tool. Loading, diffing and checking are local. Git sources make one outbound HTTPS request to the address you give.
