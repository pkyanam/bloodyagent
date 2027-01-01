# Connectors

A connector is a checked recipe: the provider's official MCP endpoint, how you sign in, which scopes, the page it was checked on and the date, and that its tools start on **Ask**. The list is data in `connectors.json` (repository root; the app bundle copies it to `Contents/Resources/connectors.json`). Code: `connectors.blood` (`bloody connect`). Tests: `connectors_tests.blood`.

The MCP client (branch `mcp`) owns the connection, sign-in and secret storage. This file only keeps the list and the connectors a person adds; signatures stay small on purpose:

- `connectors_load()` → validated recipes; `connector_find(list, id)`.
- `connectors_added_load(home)` / `connectors_added_save(home, file)` → `<home>/connectors.json` (0600): what this workspace added.
- `connectors_register_source(home, instance, title, version, tools)` → MCP calls this after connecting; the tools are stored as source `connector:<instance>` kind `connector`, **always at level ask** whatever the server claims.
- `connectors_register_source` / `tools_set_grant(home, bot, "connector:<id>", "ask")` → per-bot grants, default off.

## Recipes (checked 2026-12-31)

| id | Endpoint | Sign-in | Checked on (provider docs) |
| --- | --- | --- | --- |
| github | `https://api.githubcopilot.com/mcp/` | OAuth or PAT bearer | docs.github.com … set-up-the-github-mcp-server |
| linear | `https://mcp.linear.app/mcp` | OAuth 2.1 (DCR) or API key; read-only at `/mcp/readonly` | linear.app/docs/mcp |
| notion | `https://mcp.notion.com/mcp` | OAuth | developers.notion.com/guides/mcp/get-started-with-mcp |
| slack | `https://mcp.slack.com/mcp` | OAuth with your own Slack app (no DCR), admin approval | docs.slack.dev/ai/slack-mcp-server/connect-to-harnesses |
| figma | `https://mcp.figma.com/mcp` | OAuth | developers.figma.com/docs/figma-mcp-server/ |
| sentry | `https://mcp.sentry.dev/mcp` | OAuth; `/mcp/{org}/{project}` narrows | docs.sentry.io/product/sentry-mcp/ |
| vercel | `https://mcp.vercel.com` | OAuth | vercel.com/docs/mcp/vercel-mcp |
| cloudflare | `https://mcp.cloudflare.com/mcp` | OAuth or API token | developers.cloudflare.com/agents/model-context-protocol/mcp-servers-for-cloudflare/ |
| stripe | `https://mcp.stripe.com` | OAuth or agent API key (full secret keys stop 2027-01-11) | docs.stripe.com/mcp |
| posthog | `https://mcp.posthog.com/mcp` | OAuth (US/EU routed by account) | posthog.com/docs/model-context-protocol |
| huggingface | `https://huggingface.co/mcp` | OAuth or HF token | huggingface.co/docs/hub/agents-mcp |
| exa | `https://mcp.exa.ai/mcp` | keyless (rate limited), OAuth or `x-api-key` | docs.exa.ai/reference/exa-mcp |
| context7 | `https://mcp.context7.com/mcp` | no key; free API key as Bearer raises limits | github.com/upstash/context7 |
| monid | `https://mcp.monid.ai/v1` | Monid OAuth through MCP sign-in | monid.ai/docs/guide/quickstart-mcp |
| supabase | `https://mcp.supabase.com/mcp` | OAuth (DCR) or PAT; `read_only=true`, `project_ref=`, `features=` | supabase.com/docs/guides/getting-started/mcp |
| custom | (you name it) | no sign-in, OAuth, API key or headers | – |

Exact scopes and notes for each are in `connectors.json` (`sign_in`, `scopes`, `leaves`). **Left out on purpose:** Google Workspace — no official MCP endpoint could be confirmed in Google's own Workspace documentation on 2026-12-31, so no recipe is listed. Directories and third-party lists were not used as sources.

`custom` takes `--endpoint https://…` or `--endpoint stdio:COMMAND`. Remote servers are reached from the Mac; local stdio servers run on the shared computer by default (MCP's rule).

## CLI (`bloody connect`)

- `list [--json]` — recipes and what you added.
- `show NAME [--json]` — endpoint, sign-in, scopes, tools start on Ask, source page and date checked, and what leaves the Mac.
- `add NAME [--bot BOT …] [--as ID] [--json]` — add a recipe for this workspace; `--bot` grants it at Ask.
- `add custom --name NAME --endpoint URL|stdio:CMD [--auth oauth|apikey|none|headers] [--bot BOT …] [--source DOCURL] [--as ID] [--json]`.
- `remove NAME [--json]` — remove an added connector and revoke its grants.

Enabling for a bot writes the per-bot grant `connector:<id>` = `ask` in `tools.json`; nothing is granted by default. Removing calls `tools_remove_source` too.

## What leaves the Mac

Only when a bot calls one of the connector's tools. Then the tool name, its arguments and, for remote servers, the request go directly from this Mac to the provider's official endpoint with the access you granted (tokens never enter a shared computer). Nothing is sent when you list, show or add a recipe. A local `stdio:` server runs as a program on the shared computer by default; running one on the Mac needs approval of the exact command, folder and environment.

## Tests

`connectors_tests.blood` checks that the data file has all 15 official hosts + `custom`, every recipe starts on Ask, has a source page and date, rejects non-https endpoints, non-Ask levels, missing fields, duplicates and a `custom` with a fixed endpoint; and that registered connector tools are stored at Ask even when a server claims `full`.
