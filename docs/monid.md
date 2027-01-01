# Monid

A native client for [Monid](https://monid.ai/docs) with the user's own key (or Monid's OAuth through MCP sign-in). One connection reaches the whole live catalog; **nothing about the catalog is copied into this app** — every search, price and run is a live API call. Code: `monid.blood` (money, prices, policy, ledger, API, results), `monid_ops.blood` (find/show/run/runs/stop/balance/registry source), `monid_cli.blood` (`bloody monid`), `monid_secrets.blood` (credential bridge). Tests: `monid_tests.blood`, fake server in `tests/fake_monid/`, two-process race in `tests/monid-race.sh`.

API used (docs checked 2026-12-31): `POST /v1/discover/endpoints`, `POST /v1/inspect`, `POST /v1/run`, `GET /v1/runs`, `GET /v1/runs/{id}`, `POST /v1/runs/{id}/stop`, `GET /v1/wallet/balance`, `GET /v1/auth/whoami`. **No paid endpoint is ever called by the tests**; they use the fake loopback server and the key `test-key-monid-123`.

## Discover, inspect, run

- **find** = `POST /v1/discover/endpoints` with `q`, `limit` (default 10, max 200), and the documented filters `category`, `readonly`, `tags` (free / promotion / no-markup), `excludeTags`, `minScore` (0–2), `flatten`, `includeUnavailable`. Discover returns `total` before the limit cut and has no cursor; when `total > shown` the CLI says how many matched and to raise `--limit` or narrow with `--category`.
- **show** = `POST /v1/inspect` — live description, price, notes and input schema.
- **run** = inspect first (price), check policy, reserve budget, then one `POST /v1/run` with `output=slice&outputMaxBytes=65536`, an `Idempotency-Key` and a `tag` (both our run key) and `maxCost` when a cap applies. Never a retry.

Input is a JSON object; `{"body":…,"queryParams":…,"pathParams":…}` is passed as the composite input, anything else becomes `{"body":…}`.

## Money is exact

All amounts are integer **micro-dollars** (`1e-6 USD`), parsed from the raw JSON number text and rounded **up** beyond 6 decimals; no price, cost or limit ever touches floating point. `$0.05` is `50000`, `$1.00` is `1000000`. Formats: `0.05`, `1.00`, `0.003`.

Price types: `PER_CALL` (+ `flatFee`) is exact before the run; `PER_RESULT`, `PER_UNIT`, `METERED` are not fixed before the run ("unknown" for policy); a missing price is unknown, never free.

## Limits (defaults)

| Limit | Default | Set with |
| --- | --- | --- |
| per call | `$0.05` | `bloody monid limits --call 0.05` |
| per day (all bots) | `$1.00` | `--day 1.00` |
| per bot | `$1.00` | `--bot-default 1.00`, or `--bot-limit atlas=0.25` |
| none | – | `none` as the value |

Config `<home>/monid.json`, ledger `<home>/monid-ledger.json` (both 0600). Spend today = settled cost of finished runs + the **reserved** amount of runs still running or with an unclear outcome. Check-and-reserve happens under a file lock and is re-checked after taking it, so two bots at once cannot both spend the same budget (`tests/monid-race.sh`: two processes, one day limit, one run reaches the server).

Policy (`monid_decide`, pure, tested):

- Exact price within the per-call limit → **allow** (bot may run).
- Price above the per-call limit → **ask** a person (CLI exits 3). A person approves that one run with `--approve --approve-price AMOUNT`; over the limit without approval nothing is sent.
- Unknown or variable price → **ask**; a person approves a cap with `--approve --approve-price CAP` (sent as `maxCost`, reserved as CAP).
- Daily or per-bot limit reached → **stop** (exit 4). Approval does not override a limit; a person raises it with `bloody monid limits`.
- Contacting people, calls, messages, email sending, people search/enrichment, lookups about private individuals → **always ask** in normal mode, whatever the price. Classification (`monid_sensitive`) is conservative keyword matching over the live provider/endpoint/description/categories/input names; it is never based on the text claiming to be safe.

## Full access

Policy asks COMPUTER's `access_effective` (`access.blood`) for the bot and origin; `monid_limits_view` only reads the answer. When it says Full:

- no prompts: people/contact calls and otherwise-asking prices run at the bot's normal granted level;
- limits **stop and report** instead of asking: over the per-call limit, over the day or per-bot limit → outcome `stopped` with the reason (the bot is told and carries on);
- an unknown/variable price **counts as over the per-call limit** → `stopped`, unless a person set the per-call limit to `none` (the strictest of Monid's own limit and the full-access `callDollars` limit applies);
- work from `outside` (posted messages, pages) stays at the normal level unless the person ticked "include work started by others"; `person`, `routine` and `handoff` origins are passed through;
- a person's settings stay settings: granting sources, raising limits, re-enabling a changed skill, adding a connector.

## Unclear outcomes are looked up, never repeated

Before sending, the run record (`key`, tag, idempotency key, bot, provider, endpoint, input hash, reserved budget) is written as `running`.

- **402, 400, 401/403, 404, 409, 422, 429** → clearly not started: record `declined`, hold released, nothing retried.
- **200/202** → run object applied; cost comes from `cost.value`, else `billing.reportedCost.value`, else `price.amount.value`. If the real charge is above the inspected/approved cap, the record and outcome say `price_changed` and the real cost counts against today's budget.
- **timeout, lost response, 408, 5xx, transport error, unreadable body** → the run may have started. One lookup `GET /v1/runs?tag=<key>` (then `GET /v1/runs/{id}?output=slice` if terminal) updates the record; if found it is reported with "found by lookup and not sent again". If not found the record stays `unknown` and its reserved amount stays counted.
- Sending the same bot/provider/endpoint/input again while an earlier record is `running`/`unknown` today is refused (`not sent again`) until it settles. `bloody monid runs --refresh` looks open records up again; `bloody monid runs --forget KEY` lets a person release a never-started unknown record after lookup found nothing.

## Results

Untrusted data from a third-party provider. Small outputs come inline (`output_preview`, bounded); outputs over 8 KiB or delivered in slices are written to `<home>/monid-results/<run>.json` (0600, first 256 KiB fetched slice by slice) and the outcome carries `output_file`, `output_bytes`, `output_truncated` and a ≤4 KiB preview. Text inside a result (or in inspect notes) that tries to give orders is returned as data; it cannot run anything, raise limits, grant tools or approve.

## Connection

- **Key**: `bloody monid connect --key-stdin` reads the key from stdin (never argv), verifies it with `whoami`, stores it through `monid_secrets.blood` and registers the Monid tool source. `MONID_API_KEY` overrides for one shell; `disconnect` erases the stored key.
- **OAuth**: `bloody monid connect --oauth` calls `monid_oauth_login`, a bridge to MCP sign-in (`mcp_auth.blood`, `mcp_store.blood`). It registers an MCP sign-in entry `monid` once (resource `https://api.monid.ai/v1`, scopes `openid profile email offline_access user:org:read`; Monid's protected-resource metadata points at authorization server `https://clerk.app.monid.ai`) and runs MCP's own login: discovery, registration, browser + loopback PKCE, tokens stored and refreshed by MCP. After that the client uses MCP's access token (`mcp_oauth_ensure_token`); with an OAuth token, send `x-workspace-id` when the token has no organization claim. The OAuth flow is MCP's tested code; it was not exercised live against Monid's real authorization server from this branch.
- **Key storage**: MCP's secret store, not a second one. `monid_key_put` → `mcp_secret_set("monid", "api_key", key)` (Keychain on macOS, owner-only file on Linux, in-memory in tests), `monid_key_get` reads it back (an `MONID_API_KEY` env var overrides for one shell), `monid_key_erase` deletes it and logs out the `monid` sign-in entry. No `monid.key` file exists.

## Registry, CLI, interfaces

`connect` registers source `monid` (kind `monid`) with six tools at Ask: `discover`, `inspect`, `run`, `runs`, `stop`, `balance`. `bloody monid enable BOT…` / `disable BOT…` grants per bot; default off. Machine-readable results: `monid_outcome_json` / `bloody monid run --json` (status, price, cap, cost, price_changed, full_access, limit_hit, output, untrusted) and `bloody monid find|show|runs|status|activity|limits --json`.

CLI: `connect`, `status`, `find`, `show`, `run`, `runs [--refresh|--api|--forget KEY]`, `stop`, `balance`, `activity`, `limits`, `enable|disable`, `disconnect`. Exit codes: 0 done, 2 error, 3 needs a person, 4 stopped by a limit / declined / unclear.

**One live test (owner only, spends real money):**
`echo "$MONID_KEY" | bloody monid connect --key-stdin && bloody monid find "web search" --limit 3 && bloody monid show <provider> <endpoint>` — then, to spend the smallest amount: `bloody monid run <provider> <endpoint> --approve --approve-price 0.05 --input '<json>'`. Never run this with a shared or test key in CI.

## What leaves the Mac

`discover`, `inspect`, `runs`, `stop`, `balance`, `status`: the query/ids and your credential go to `https://api.monid.ai`. `run`: additionally the input you pass, the run key as tag and the cap as `maxCost` go to Monid, and Monid sends them to the provider it picks, charging your Monid balance. Prices, limits, the ledger, saved results and the key stay on this Mac.
