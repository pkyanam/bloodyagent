# Tool finding (`find_tool`, `describe_tool`)

When a bot has more tools than fit in one prompt (more than 20 in `tools.blood`), it sees two meta-tools instead of every schema: `find_tool` (search by what you want to do) and `describe_tool` (read one tool's full description and input schema). Code: `toolfind.blood` (ranking, the two tool specs `tools_discovery_specs()`, token estimates, `bloody tools find|describe`). The registry's `tools_find` now calls `toolfind_rank`. Tests and measurement: `toolfind_tests.blood` (`blood test -k "tool-finding" --show-output`).

Ranking is local text matching — no model, no network. Words are lowercased and split on punctuation and camelCase, singulars are folded, stopwords dropped. Each query word scores against the tool's name (exact 36, prefix 16), title (14 / 7), description (6 / 3) and id (4); synonyms from a small built-in table score at half weight when the word itself misses; whole-phrase matches get a bonus and an exact name match +60. Every meaningful word must match somewhere, except words that match nothing in the whole catalog (filler such as "for" or a project name), which are ignored.

## Measurement (40 fixed requests, 56-tool catalog)

The catalog is built in the test from the connector recipes, skill tools, Monid tools, a few MCP tools and the nine computer tools, with realistic schemas. Tokens are estimated as JSON bytes / 4.

| | Result |
| --- | --- |
| Tools in catalog | 56 |
| Sending every schema | ≈ 5,308 tokens |
| `find_tool` + `describe_tool` specs + 5 result cards + 1 described schema | ≈ 331 tokens per request |
| Saved | **93%** |
| Right tool in top 3 | **40 / 40** (old whole-query substring rule: 6 / 40) |
| Right tool first | **38 / 40** (old rule: 6 / 40) |

The two top-1 misses were still in the top 3: "send a message to a slack channel" ranked `search_messages` above `post_message`, and "fetch the web page contents of a url" ranked Notion's `fetch_page` above Exa's `get_contents` (both share the words fetch/page/contents).

CLI: `bloody tools find QUERY [--bot BOT] [--limit N] [--json]`, `bloody tools describe TOOL_ID [--bot BOT] [--json]`. JSON output is marked `untrusted_text: true`: titles, descriptions and schemas are written by whoever owns the tool.
