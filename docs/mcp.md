# MCP client: implementation, coverage and interfaces

Status: implementation in `mcp_*.blood` (see also [tools design](design/tools.md),
[cryptography policy](design/cryptography.md)). This file is kept truthful as the code
changes; a **gap** below means the client does not do it yet.

## Versions and transports

One internal model (`McpServer`, `McpNegotiated`, `McpCallOutcome`, `McpTool`,
`McpResource`, `McpPrompt`, `McpRpcResult`) is adapted for every revision:

| Version | Era | Transport |
| --- | --- | --- |
| 2026-07-28 | Modern, stateless, per-request `_meta`, `resultType` | stdio, Streamable HTTP |
| 2025-11-25 | Legacy `initialize` | stdio, Streamable HTTP |
| 2025-06-18 | Legacy `initialize` | stdio, Streamable HTTP |
| 2025-03-26 | Legacy `initialize` | stdio, Streamable HTTP |
| 2024-11-05 | Legacy `initialize` | stdio, HTTP+SSE (deprecated) |

Newest is probed first. stdio sends `server/discover`; Streamable HTTP sends a modern
`server/discover` request with the 2026 metadata and standard headers, inspects a
`400`/`404`/`405` body for a recognized modern JSON-RPC error before falling back to
`initialize`, then to HTTP+SSE on `400`/`404`/`405`. The negotiated version/era is
remembered in `servers.json` (`cachedVersion`, `cachedEra`); a remembered legacy server
skips the modern probe, and a failed remembered assumption re-probes modern once.
`Mcp-Protocol-Version` is sent for 2025-06-18 and later (and modern requests);
legacy Streamable HTTP sends `Mcp-Session-Id` on subsequent requests and re-initializes
once on `404`; old SSE opens the GET stream, reads `endpoint`, POSTs to it, and reads
the response on the stream.

## Coverage: 2026-07-28 client requirements

Labels: **yes** implemented; **yes-test** implemented and covered by a test in this
repository (see `mcp_tests.blood`); **partial** described in the note; **gap** not
implemented; **n/a** server-only requirement the client cannot own (recorded so the
table is complete); **no-UI** needs an app surface this package deliberately does not
provide.

### Base protocol, JSON-RPC, versions, patterns

| Requirement | Level | Status | Note |
| --- | --- | --- | --- |
| UTF-8 JSON-RPC 2.0 requests/responses/notifications, string or integer non-null IDs | MUST | yes-test | IDs are positive integers; batching is not used |
| Results carry `resultType`; `input_required` handled; absent treated as `complete`; unknown rejected | MUST | yes-test | also rejects unknown `resultType` after negotiation |
| Missing/malformed result or error rejected | MUST | yes-test | |
| Per-request `_meta`: protocolVersion + clientCapabilities required; clientInfo SHOULD | MUST/SHOULD | yes-test | sent on every modern request |
| Unknown/unsupported requested version returns -32022; select mutual version and retry | MUST/SHOULD | yes-test | `supported` list parsed |
| `server/discover` before first request / probe | MAY/SHOULD | yes-test | modern negotiation uses it |
| `id` differs between MRTR retry and original | MUST | yes-test | |
| `requestState` echoed exactly; not parsed/modified; absent when not sent | MUST | yes-test | |
| `inputRequests` fulfilled before retry; retry limit | MUST | yes-test | 4 rounds default; form/link/sampling/roots |
| Unknown resultType rejected | MUST | yes-test | |
| Stateless requests; no reliance on connection/session | MUST | yes | each request self-contained |
| `_meta` trace keys `traceparent`/`tracestate`/`baggage` propagated when present | SHOULD | yes | CLI copies from environment into `_meta` |
| Progress: `progressToken` (string/int), token unique, progress increases, stop after completion | MUST/SHOULD/MAY | partial | tokens sent; notifications collected and bounded; monotonic check not enforced; no rate limit |
| Cancellation on stdio: `notifications/cancelled`; on HTTP close response stream | MUST/SHOULD | yes | HTTP abort closes curl stream; stdio timeout/close stops process; explicit cancel mid-request API not exposed (gap for callers) |
| Timeouts for all sent requests; max timeout despite progress | SHOULD | yes | `timeoutMs` bounded 120 s |
| Extension negotiation through capabilities `extensions`; disabled by default | MUST | yes-test | Tasks, Skills, Events, client credentials, enterprise; **MCP Apps never advertised** |
| Graceful degradation when extension unsupported | MUST | yes | feature helpers fail clearly; core paths ignore |
| Deprecated Roots/Sampling/Logging still functional (new use discouraged) | deprecated | yes | off by default: roots/sampling opt-in with limits; logging level opt-in |
| `$ref`: never auto-dereference network URIs; reject unresolved external refs | MUST | yes-test | local `#...` allowed, network/relative rejected |
| JSON Schema 2020-12 default; explicit `$schema` recognized; bounds on composition/depth/nodes | MUST/SHOULD | partial | schema syntax, dialect string, depth 32, 4096 nodes, 64 refs, 256 composition keywords checked; full JSON Schema validation is a gap |
| Schema dialects: validate per declared dialect, error on unsupported dialect | MUST | gap | only syntax/bounds; no validator |
| Icons: reject unsafe schemes/redirects, no credentials, same origin, limits | MUST/SHOULD | gap | icons parsed as bounded raw metadata only; no renderer/fetch |

### Transports

| Requirement | Level | Status | Note |
| --- | --- | --- | --- |
| stdio newline framing, no embedded newlines, stdout only JSON-RPC, stderr ignored | MUST | yes-test | bounded lines 4 MiB |
| stdio minimal environment, no extra inherited vars | design | yes-test | `PATH`, `LANG`, `LC_ALL`, `TMPDIR` plus configured secrets |
| stdio shutdown: close stdin, wait, terminate | SHOULD | yes | 500 ms then abort |
| stdio unexpected exit: client SHOULD restart | SHOULD | partial | each call starts a session; no automatic retry inside one call |
| Streamable HTTP POST with Accept both JSON and SSE, body single message | MUST | yes-test | |
| Streamable HTTP response JSON or request-scoped SSE; final response ends stream | MUST | yes-test | |
| Streamable HTTP notifications on request stream; no server requests on modern stream | MUST | yes-test | legacy HTTP server requests rejected with clear error (gap) |
| Streamable HTTP headers: `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`, Base64 sentinel | MUST | yes-test | sent and encoded |
| Streamable HTTP `x-mcp-header`: validate constraints, reject invalid tool, mirror `Mcp-Param-*`, retry on HeaderMismatch | MUST | yes-test | |
| HTTP notification returns 202 | MUST | yes-test | initialized notification |
| `404`/`400` meanings; unknown method 404; version mismatch 400 | MUST | partial | statuses parsed; method errors surfaced |
| Closing SSE stream = cancel | MUST | yes | child aborted |
| No `Mcp-Session-Id` sent modern | MUST | yes | |
| No GET/Last-Event-ID modern (405/ignored) | MUST | yes | not used on modern path |
| Legacy Streamable HTTP: session id on subsequent requests, 404 re-init, DELETE shutdown | MUST/SHOULD | partial | session and re-init implemented; DELETE not sent on disconnect |
| Legacy Streamable HTTP: GET stream, resumption `Last-Event-ID`, server requests on SSE | SHOULD/MUST | gap/partial | old HTTP+SSE handles GET; legacy Streamable GET/resumption and inline server requests are gaps |
| HTTP+SSE (2024-11-05): GET endpoint event, POST endpoint, message events | MUST (deprecated) | yes-test | no `initialized` notification over old SSE (gap) |
| Origin header validation server-side | MUST (server) | n/a | fake/server side not product |
| Custom headers from parameters extraction by exact property path | MUST | yes-test | |
| `Mcp-Param-*` omitted for missing/null; type conversion and Base64 | MUST | yes-test | integer safe range checked |
| Legacy HTTP+SSE old sessions and fallback | SHOULD | yes-test | |

### Authorization (2026-07-28 + 2025-11-25)

| Requirement | Level | Status | Note |
| --- | --- | --- | --- |
| OAuth 2.1 with PKCE S256; verify `code_challenge_methods_supported` includes S256 | MUST | yes-test | SHA-256 from OS crypto |
| Protected resource metadata discovery from `WWW-Authenticate resource_metadata` or well-known fallback | MUST | yes-test | resource/issuer checked |
| Authorization server discovery: RFC 8414 path insertion, OIDC discovery fallback, exact `issuer` match | MUST | yes-test | |
| Client ID Metadata Document support (client_id HTTPS URL, metadata file) | SHOULD | yes-test | hosted at `https://bloodyagent.com/oauth/client.json`, file in `site/oauth/client.json` |
| DCR with `application_type: "native"` fallback; deprecated but supported | MAY | yes-test | |
| Pre-registered client; issuer-bound; refuse/re-register on issuer change | MUST/SHOULD | yes-test | `registration_issuer` |
| Dynamic client credentials bound to AS issuer, not reused across issuers | MUST | yes-test | |
| Authorization request: `resource`, state, PKCE, scope policy (challenge scope else scopes_supported), optional `offline_access` | MUST/SHOULD/MAY | yes-test | |
| Loopback redirect on random port with state | design | yes-test | 127.0.0.1 random port; browser open CLI |
| `iss` response validation on success and error; RFC 9207 exact compare; reject absent when advertised | MUST | yes-test | |
| Token request includes `resource` and `code_verifier`; Basic/Post/private_key_jwt/none client auth | MUST | yes-test | |
| Refresh tokens: rotate, store securely, keep old if server omits new, confidential storage | MUST/SHOULD | yes-test | rotation test; lock path used by refresh |
| Lock so two bots never refresh at once; after lock reuse already refreshed token | design | yes-test | cross-process file lock + stale-`failed_access` double-check tested sequentially; no concurrent-process race test |
| Token endpoint errors sanitized, no token/verifier in messages | MUST | yes-test | |
| 401 refresh + one retry; invalid/expired tokens -> 401 -> sign-in | MUST | yes-test | 401 during negotiate now refreshes and retries; normal exchange retries once |
| 403 `insufficient_scope`: step-up union of prior + challenge scopes; retry limited; settings-only sign-in | SHOULD | yes-test (partial) | union persisted and tokens cleared; person signs in again; no automatic browser prompt from a bot tool call |
| Access token only `Authorization: Bearer`, never query; only to intended resource/origin | MUST | yes-test | resource + issuer binding; cross-origin redirect drops auth headers |
| Wrong issuer metadata rejected | MUST | yes-test | |
| Token audience/resource mismatch refused | MUST | yes-test | stolen-audience test |
| Client credentials extension (secret and signed JWT assertion, resource, issuer-bound) | MUST (extension) | yes-test | basic, post and private_key_jwt tested; EdDSA on Linux, ES256 on macOS; algorithm recorded in token metadata |
| Client credentials: ML-DSA preferred when server lists it | policy | partial | `mcp_pick_assertion_alg` prefers ML-DSA-87/65 when the system can sign it and records the chosen alg; current OS crypto exposes ES256 (macOS Security) / EdDSA (Linux libcrypto), so ML-DSA is a gap until the shared crypto boundary provides it |
| Enterprise-managed authorization (IdP SSO -> ID-JAG -> MAS token exchange) | MUST (extension) | partial | exchange and ID-JAG flow implemented; interactive IdP browser flow implemented; no live IdP tested |
| Device code (RFC 8628): request, poll, slow_down, pending, expiry | design | yes-test | request, pending poll, ready poll, saved tokens, expired-code error tested; CLI loop |
| API key, bearer, basic, custom headers, stdio env secrets | design | yes-test | values in secret store never config/argv/logs |
| Secrets in macOS Keychain through Security.framework; owner-only file Linux | MUST/design | yes-test | `system_crypto.blood`; tests use file/memory layers |
| Credentials never printed; `iss`, tokens bound; no token passthrough | MUST | yes-test | no outbound token reuse; metadata never uses MCP token |
| Private/loopback metadata and endpoint SSRF protection, re-check after redirects and DNS | design/MUST | yes-test | exact-address policy: `--allow-private` permits only the added server's canonical host + port; every hop re-validates (IPv4, IPv6, IPv4-mapped, decimal/octal/hex, names resolving private), curl pinned with `--resolve`, manual redirects max 5; tests cover server address, redirects, metadata document and token endpoint |
| Dynamic registration retry with adjusted application_type on OIDC rejection | MAY | gap | failure surfaces error |
| Discovery caching / client metadata caching | MAY | gap | re-fetched per login/exchange |

### Server features

| Feature | Requirement | Status | Note |
| --- | --- | --- | --- |
| Tools list/call, pagination, deterministic order | MUST/SHOULD | yes-test | loops pages; cursor empty string not treated as end; page cap 100 |
| Tool schemas: inputSchema required valid object; outputSchema optional; structuredContent any JSON; text fallback | MUST/SHOULD | yes-test | schema bounds; structuredContent returned; full JSON Schema dialect validation remains a gap |
| Unknown tool / malformed input errors | MUST | yes-test | JSON-RPC tool error surfaced |
| Tool annotations untrusted; `isError` execution errors returned | MUST/SHOULD | yes-test | annotations stored as raw data only |
| `nextCursor` absent ends; empty string valid; opaque | MUST | yes-test | |
| Caching: `ttlMs`, `cacheScope`; cache key includes method/params/auth; no cache for MRTR retries; invalidate on list_changed | MUST/SHOULD | partial | tools/resources/templates/prompts/read cached; discover not persisted; notification auto-invalidation is manual (`mcp_cache_clear`) |
| Resources list/read, templates list, text/blob, annotations, icons | MUST/SHOULD/MAY | yes-test | read text/blob; annotations raw |
| Resource not found: accept -32602 and legacy -32002 | MUST/SHOULD | yes-test | error passed through; helper accepts both |
| Prompts list/get, pagination, message content types | MUST | yes-test | text extracted; other content raw |
| Completion/complete refs prompt/resource, context arguments, max 100 values | MUST/SHOULD | yes-test | values capped 100 |
| Logging: per-request `io.modelcontextprotocol/logLevel`; messages only on request stream with level; no level -> no messages | MUST | partial | level sent and log notifications collected; no setLevel UI; legacy `logging/setLevel` not sent (gap) |
| Tools/resources/prompts `listChanged` notifications | SHOULD | partial | collected from request streams; subscriptions/listen implementer can observe; stdio persistent subscriptions no |
| 2026 `subscriptions/listen`: filter, ack first with subscriptionId, notification filter subset enforced, demultiplex, graceful close | MUST/MUST NOT | yes-test | filter is sent under `notifications`; ack subset and each notification checked against the acknowledged filter (negative tests); HTTP collects up to N events then closes stream; no long-lived background loop API |
| 2026 resource subscriptions via listen `resourceSubscriptions` | MUST | yes-test | |
| Legacy `resources/subscribe`/`unsubscribe` | SHOULD | yes | calls available; notifications require legacy GET stream (gap); no integration test |
| Pagination cursor opaque, empty string valid, invalid cursor error surfaced | MUST/SHOULD | yes-test | |
| 2026 no ping/logging/setLevel/roots/list_changed/old subscribe | MUST | yes | not sent on modern path; stdio client legacy ping response not needed |
| 2026 schema accepts outputSchema any JSON Schema, structuredContent any JSON | MUST | yes-test | |
| Legacy structuredContent/title/annotations/icons/audio/resource links | compatibility | yes | raw content preserved; extraction text only |

### Client features

| Feature | Requirement | Status | Note |
| --- | --- | --- | --- |
| Elicitation capability form + url declared; not declare if unsupported | MUST | yes-test | declared form+url when enabled; empty capability treated as form only |
| Form mode schema subset validation (flat strings/numbers/bools/enums/multi-select, defaults) | MUST/SHOULD | yes-test | validates flat shape/basic types/defaults; does not validate minLength/format/enum membership fully (gap) |
| Form response `accept`/`decline`/`cancel` with content | MUST | partial | `accept` with answers/defaults; `decline`/`cancel` available only by caller-supplied answers/needs person (no UI) |
| URL mode: no pre-fetch, show full URL and consent, no auto-open | MUST/SHOULD | yes-test | returns needs-person with URL; accept only with explicit `url_consent` |
| Elicitation form must not be used for secrets | MUST (server) | n/a | server requirement; client does not log content; Full access auto-answers only non-sensitive enum/number/boolean defaults and otherwise returns `needs_person` |
| Sampling off until allowed per server with limit; respect maxTokens | design/MUST | partial | off by default; limit enforced and reports limit stop; maxTokens presence checked but not enforced on provider output; prompts asking for secrets/personal details return `needs_person`; model call via configured provider or explicit test override |
| Sampling messages/content/tools/toolChoice/modelPreferences/stopSequences/metadata | compatibility | partial | prompt text extracted; images/tool blocks not sent to provider; no tool loop |
| Roots off by default; opt-in roots with file:// validation | design/MUST | yes-test | |
| Roots list response in MRTR and legacy roots/list | MUST/SHOULD | yes-test | |
| Legacy server requests over stdio: ping, roots/list, elicitation/create, sampling/createMessage | compatibility | yes (tested handshake only) | handled inline; needs-person aborts safely; stdio integration test covers modern + legacy initialize, tools/call, minimal env and approval |
| Legacy server requests over HTTP SSE | compatibility | gap | rejected; cannot answer inline on the current reader |
| Sampling/roots/elicitation returned to bot as needs-person without blocking when not auto-answerable | design | yes-test | outcome flags `needs_person`/`limit_reached`; no blocking UI |

### Extensions

| Extension | Requirements | Status | Note |
| --- | --- | --- | --- |
| Tasks `io.modelcontextprotocol/tasks` | declare, handle CreateTaskResult, tasks/get polling, input_required -> tasks/update, completed result / failed error / cancelled, cancel, pollIntervalMs, durable taskId | MUST/SHOULD | yes-test | tested input_required auto-update vs needs-person, failed task, cancel, unknown task, extension gating; no `notifications/tasks` push (gap); task IDs not persisted across restarts (gap); poll waits capped 5 s, 200 polls |
| Skills `io.modelcontextprotocol/skills` | capabilities check, skills/list, skills/get, manifest 512 files/16 MiB, SHA-256 + size check, frontmatter check, no prefetch, origin+fingerprint, dynamic | MUST/SHOULD/MAY | yes-test | extension enablement + server-advertised extension check; matching frontmatter checks name/description; arbitrary nested YAML fields not compared (gap); `directoryRead` not implemented |
| Events `io.modelcontextprotocol/events` | events/list, events/poll, cursor resume + truncated, dedupe eventId, webhook/push | MUST/SHOULD | partial | list + poll + cursor persistence + truncation + dedupe tested with extension gating; push stream and webhook gaps |
| OAuth Client Credentials extension | capability, secret and signed assertion, refresh/new token, issuer binding | MUST | yes-test | see auth table; ML-DSA gap |
| Enterprise-Managed Authorization extension | capability, IdP SSO ID token, ID-JAG token exchange, JWT bearer grant, record | MUST | partial | exchange tested; interactive live flow only read/implemented |
| MCP Apps `io.modelcontextprotocol/ui` | declare only if supported | MUST | gap/not-supported | **not declared**; content is returned as raw data only; no UI from this package |
| Server Cards | optional discovery | MAY | gap | not implemented |

## Older versions: differences

| Version | Changes handled |
| --- | --- |
| 2025-11-25 | OIDC discovery, icons, step-up scopes, tool names, title, elicitation URL mode + enum changes, sampling tools, CIMD, experimental tasks (not core tasks shape), default JSON Schema 2020-12, `params` schemas, no batching. Client supports legacy handshake, GET/session Streamable HTTP shape, `MCP-Protocol-Version` header, URL elicitation and legacy tasks not parsed separately (the 2025-11-25 experimental tasks methods are a gap). |
| 2025-06-18 | No batching, structured output, protected resource metadata + resource indicators, elicitation (form), resource links, protocol version header required after init, title fields, `_meta` on more types, completion `context`. Client does not send JSON-RPC batches (none needed). |
| 2025-03-26 | Streamable HTTP replaces HTTP+SSE, auth framework added, batch allowed (client sends single messages only), tool annotations, audio, progress message, completions capability. Client speaks single requests. |
| 2024-11-05 | `initialize` + `notifications/initialized`, HTTP+SSE transport with endpoint event, roots/sampling, stdio or SSE only. Client has legacy handshake and old SSE transport; `initialized` not sent on old SSE path (gap). |

## Safety implementation

- Tool fingerprint = SHA-256 of canonical name/title/description/input/output schema/annotations/icons/`_meta`.
  Tool approval in `servers.json` is settings-only and void when fingerprint changes; `bloody mcp tools ID --approve`
  is the person action. Registry `mcp_tools.blood` calls COMPUTER's `access_effective` for every call. In Full access a
  granted MCP tool call never prompts; limits stop and report (`limit_reached`/`status=limit`); requests needing a secret
  or human fact return `needs_person` without blocking. Adding/granting a server, signing in and re-enabling a changed
  tool remain settings-only person actions.
- Descriptions/titles/annotations/schema text are treated as untrusted data: sanitized/bounded, never used to grant rights.
- Tokens never leave `system_crypto.blood` except into the Authorization header for the exact bound resource/issuer;
  metadata/registration requests carry no MCP token; cross-origin redirects drop all auth/custom headers; tokens never in
  URLs, argv, logs or config files.
- Private/loopback protection on every metadata/HTTP hop: host validation, DNS resolution of all addresses, private IPv4/IPv6
  ranges (loopback, RFC1918, link-local/cloud metadata, CGNAT, ULA/link-local/site-local/multicast/IPv4-mapped/special IPv6,
  decimal/octal/hex URL forms normalised by WHATWG parsing) refused unless the server was explicitly added with `--allow-private`
  for that exact canonical host and port; curl pinned with `--resolve`, no proxy (`--noproxy *`), manual redirects max 5 with
  re-validation on every hop (redirects to a different private host/port are refused before connecting).
- Size/time limits: 4 MiB HTTP response, 4 MiB stdio line, 32 KiB schema? (256 KiB schema bytes, 32 depth, 4096 nodes, 64 refs,
  256 composition keywords), 1 MiB collected text, timeouts max 120 s.
- stdio on macOS requires exact-command approval (command + args + cwd + env names/values) before spawning; children get a minimal
  environment (`PATH`, `LANG`, `LC_ALL`, `TMPDIR`) plus configured secret env values.
- `bloody mcp serve` exposes only `list_bots`, `ask_bot` (queues work) and `read_answer`; no approval/policy/secret tool.

## Cryptography boundary

All OS cryptography is in `system_crypto.blood` (shared with SECRETS/NODE): macOS uses Security.framework (SecRandomCopyBytes,
SecKeyCreateRandomKey/SecKeyCreateSignature P-256 ECDSA, Keychain) and CommonCrypto `CC_SHA256`; Linux uses OpenSSL libcrypto
(`SHA256`, `RAND_bytes`, Ed25519 via EVP). No `std.crypto` or hand-written primitive is used. Key material is tagged (`ES256:` /
`EdDSA:`) and algorithms are selected in one boundary; `private_key_jwt` selects from algorithms the server lists using
`mcp_pick_assertion_alg` (preference ML-DSA-87, ML-DSA-65, ES256, EdDSA, …), fails rather than silently falling back when the
stored key algorithm is not accepted, and records `clientAssertionAlg` in token metadata/server settings. Hash usage: SHA-256
for PKCE (required by OAuth), tool fingerprints and cache keys; `system_crypto.blood` is the single OS wrapper. Current OS
libraries expose ES256 on macOS and EdDSA on Linux; ML-DSA/ML-KEM and SHA-384/512 are gaps against the binding cryptography
policy pending the shared crypto/network file (TRANSPORT branch was not available on the remote when checked). TLS is system
curl per the policy's "today" row (no `std.crypto`, no custom TLS).

## Interfaces

### For SKILLS / connectors / Monid / app

All in `mcp_client.blood`, `mcp_auth.blood`, `mcp_ext.blood` (namespace `bloodyagent`):
- Servers: `McpServer`, `mcp_load_servers(root)`, `mcp_upsert_server(root, server)`, `mcp_find_server`,
  `mcp_cli_load_server`, `mcp_approve_tool`, `mcp_tool_approved`, `mcp_approve_command`, `mcp_bot_enabled`,
  `mcp_set_bot_enabled`, `mcp_remember_protocol`.
- Sessions: `mcp_client_exchange(server, root, method, base_params, ctx) -> McpCallOutcome`;
  `McpRequestContext` (bot, full_access from COMPUTER, origin, answers_json, url_consent, sampling_limit/used/override,
  extra_headers, trace fields, progress_token, allow_input_rounds). `McpCallOutcome` carries rpc result/error,
  notifications, version/era, `needs_person`, `limit_reached`, message.
- Features: `mcp_list_tools`, `mcp_call_tool`, `mcp_list_resources`, `mcp_list_resource_templates`, `mcp_read_resource`,
  `mcp_list_prompts`, `mcp_get_prompt`, `mcp_complete`, `mcp_subscriptions_listen`, `mcp_resources_subscribe`,
  `mcp_cache_clear`, `mcp_tasks_get/wait/update/cancel`, `mcp_skills_list/get`, `mcp_read_skill_file`,
  `mcp_events_list/poll`.
- Sign-in: `mcp_http_auth_headers`, `mcp_oauth_login`, `mcp_oauth_refresh_token`, `mcp_oauth_ensure_token`,
  `mcp_client_credentials_token`, `mcp_device_request_code`, `mcp_device_poll_once`, `mcp_enterprise_login`,
  `mcp_enterprise_exchange`, `mcp_jwt_assertion`, `mcp_keygen_checked`, `mcp_pick_assertion_alg`.
- Pure helpers: `mcp_validate_url`, `mcp_canonical_resource`, `mcp_tool_fingerprint`, `mcp_check_schema`,
  `mcp_tool_header_params`, `mcp_parse_www_authenticate`, `mcp_validate_authorization_response`,
  `mcp_build_authorization_url`, `mcp_auth_metadata_parse`.
- SKILLS should call `mcp_skills_list/get` and `mcp_read_skill_file(server, root, entry, file_uri, ctx)`; approval binds to
  `entry.fingerprint`; `read_skill_file` verifies size, SHA-256 digest and frontmatter before returning content.
- App/CLI input: `McpInputResolution` from `mcp_input_resolve`; `needs_person` and `limit_reached` are returned without
  blocking. Full access (`ctx.full_access`) is set only from COMPUTER's `access_effective`.

### For COMPUTER registry (`mcp_tools.blood`)

- Source id `mcp:<server-id>`, kind `mcp`, registered with `mcp_tools_source(home, root, server, ctx)`, all tools level
  `ask`, read_only from annotation only as display hint.
- `mcp_tools_call(home, root, bot, origin, ToolCallRequest, ctx) -> ToolResult` calls `tools_check`, then
  `access_effective(...)`, skips prompts when effective level is Full or decision is allow, otherwise uses
  `tools_append_request`/`tools_poll_decision`/`tools_approval_binding_ok`, bounds output with `tools_bound_result`
  (using the effective output limit), and journals via `tools_journal_access` with `fullAccess`. Status values include
  `ok`, `error`, `denied`, `needs_person`, `limit`, `timeout`, `cancelled`, `void`. The CLI reaches this adapter with
  `bloody mcp call ID TOOL --bot BOT ...` after the server is enabled for that bot (`mcp enable ID --bot BOT`).
- `mcp_tool_specs` equivalent: use `tools_visible_for`/registry ToolDefs; `mcp_tools_source` returns a `ToolSource`.

### CLI (all accept `--json`)

`bloody mcp add ID URL|--stdio CMD... [options]`, `list`, `show ID`, `login ID [--scopes S] [--client-secret-stdin]
[--api-key-stdin] [--password-stdin] [--private-key-file PATH] [--generate-key] [--check?]`, `logout ID`, `test ID`,
`tools ID [--approve]`, `call ID TOOL [--args JSON|--args-stdin] [--answers JSON|--answers-stdin] [--full-access]
[--url-consent] [--sampling-limit N] [--bot BOT]`, `resources ID [--read URI|--templates]`, `prompts ID [--get NAME --args JSON]`,
`complete ID --ref JSON --arg NAME --value VALUE [--args JSON]`, `task ID TASK_ID [--cancel|--update JSON]`, `skills ID [--skill URI [--file URI]]`,
`events ID [--poll NAME --args JSON --cursor C --max-age MS --saved]`, `listen ID --filter JSON [--events N] [--timeout-ms N]`,
`enable ID --bot BOT`, `disable ID --bot BOT`, `import PATH` (reads only when asked, shows everything including imported
env/header values, enables and approves nothing), `remove ID`, `keygen ID [--alg ALG]`, `serve`.

`add` supports `--auth none|oauth|client_credentials|device_code|enterprise|api_key|bearer|basic|custom_headers|env`,
`--client-id`, `--issuer`, `--idp-issuer`, `--scopes`, `--api-key-header`, `--api-key-scheme`, `--basic-user`,
`--client-secret-stdin`, `--api-key-stdin`, `--password-stdin`, `--private-key-file`, `--generate-key`,
`--env NAME` / `--header NAME` (values from piped stdin lines in order, or current environment for env/`MCP_HEADER_NAME`),
`--approve-command`, `--pre-registered`, `--allow-private`, `--protocol`, `--timeout-ms`, `--extension`,
`--sampling-limit`, `--roots-enabled`, `--roots-json`, `--log-level`, `--cwd`, `--name`, `--source`.

## Known gaps (summary)

- Full JSON Schema 2020-12/dialect validation beyond syntax and resource bounds; icons rendering/fetching.
- Legacy HTTP server-initiated requests / resumption / legacy GET stream subscription delivery; old SSE `initialized` notification;
  legacy Streamable HTTP `DELETE` session shutdown and `Last-Event-ID` resumption.
- Long-lived background `subscriptions/listen`/push streams; stdio subscription stream; notification-driven cache invalidation is manual.
- 2025-11-25 experimental tasks methods (core 2026 Tasks extension is implemented); Tasks push notifications; durable task IDs across restarts.
- Elicitation decline/cancel UI, full elicitation schema constraints, sampling maxTokens enforcement and multimodal/tool sampling.
- MCP Apps is not supported or declared. Server Cards are not implemented.
- Evolution extensions push/webhook delivery and Skills `directoryRead`; Skills nested frontmatter fields comparison.
- Step-up re-authorization is settings-only (sign in again); no automatic browser prompt from a bot call.
- Enterprise interactive SSO and device-code login loops are implemented; tests cover exchange, device request/pending/ready/expiry,
  and token requests, not a live browser login.
- ML-DSA private_key_jwt selection is ready but current OS libraries provide ES256 (macOS) / EdDSA (Linux); the shared crypto
  boundary does not yet expose ML-DSA or P-384/RS256/ES384. SHA-256 is used for PKCE (standard), tool fingerprints and cache keys;
  the binding cryptography policy prefers SHA-384/512 outside standards (crypto-boundary gap).
- Resource subscribe/unsubscribe and URL-mode elicitation lack integration tests; stdio legacy server-request handling is not
  integration-tested (handshake + tools/call are).
- Capability/extension helper checks are now connected: extension APIs require the configured extension and, once known, the
  server-advertised extension; CLI `show` reports parsed capabilities. Secret helpers are private and used by the test layers.
- Concurrent refresh locking across two live processes is not stress-tested; sequential double-check and locking are.

## Tests

`mcp_fake_test.blood` (in this package) is a Blood fake MCP/OAuth/idP server used by `mcp_tests.blood`; it speaks
2026-07-28, 2025-11-25, 2025-06-18, 2025-03-26 and 2024-11-05 HTTP+SSE, supports OAuth/DCR/CIMD/device/enterprise endpoints,
redirect/SSRF/task/subscription failure modes, and is driven by `tests/mcp_stdio_fake.blood.txt` for stdio (copied to a temp
`.blood` script at test time). Run `blood test -k "MCP"` (33 tests at this commit; root suite 180 passed). The SSRF suite covers server
addresses, redirects, metadata documents and token endpoints for IPv4, IPv6, IPv4-mapped IPv6, decimal/octal/hex forms, and
names that resolve to loopback/link-local/private targets, plus the exact-address allow rule.
