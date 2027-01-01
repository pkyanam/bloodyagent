# MCP security review notes

Status: implementation review notes for the MCP client in `mcp_*.blood`, `system_crypto.blood`
and the `bloody mcp` CLI. One page; gaps are in [mcp.md](mcp.md).

## Trust boundaries

- **Person/settings boundary.** Adding a server, granting a source to a bot, enabling an extension,
  approving a tool fingerprint, approving a stdio command, and signing in are person actions in the
  CLI or app. The model or a remote server cannot grant rights. `mcp_tools.blood` calls COMPUTER's
  `access_effective` on every call; Full access removes prompts for granted calls but not fingerprint,
  grant, sign-in or command-approval decisions. Tool fingerprints (SHA-256, versioned `mcp-tool-v1`) cover
  name/title/description/schemas/annotations/icons/`_meta`, so a changed tool is not approved until re-approved.
- **Network boundary.** Every HTTP hop (server, redirect, OAuth metadata, registration, device, token,
  SSE POST endpoint) goes through `mcp_http_request` → `mcp_validate_url` in `mcp_types.blood`/`mcp_transport.blood`
  and then `/usr/bin/curl` with `--noproxy *`, `--proto =http,https`, no automatic redirects, response size/time
  limits, manual redirects (max 5, auth headers dropped cross-origin), and `--resolve` pinning to one validated
  address. Private/loopback/link-local/CGNAT/metadata targets are refused unless the configured server URL is
  literally that exact host and port and was added with `--allow-private`; `allow_private` never permits a
  different host, port or a private target chosen by a redirect/metadata document. Tests cover IPv4, IPv6,
  IPv4-mapped IPv6, decimal/octal/hex, names resolving to loopback (localhost/broadcasthost), redirects,
  metadata redirects and token endpoints (`MCP SSRF: ...` in `mcp_tests.blood`).
- **Process boundary.** Local stdio servers are programs. On macOS exact command/args/cwd/env is approved and
  fingerprinted; all stdio children get only `PATH`, `LANG`, `LC_ALL`, `TMPDIR` plus explicitly configured
  secret env vars. Stdout must be UTF-8 JSON-RPC lines bounded to 4 MiB; stderr is discarded.
- **Session/protocol boundary.** The client validates JSON-RPC shape, bounds schemas/descriptions/results,
  sanitizes control characters for display, rejects external `$ref`, treats tool annotations/descriptions as
  data, and never advertises MCP Apps or unsupported capabilities. `subscriptions/listen` now actually sends
  the filter under `notifications` and rejects acknowledgments/notifications outside the offered filter.

## Where untrusted text enters

- Remote server: discovery/initialize metadata, tool/resource/prompt/skill/event descriptions, JSON-RPC errors,
  instructions, schemas, SSE events, OAuth metadata/challenge/error descriptions, redirect locations, and
  server-initiated input requests (elicitation, sampling, roots). All are parsed with bounds and sanitized for
  display; none are executed or used to widen permissions. OAuth `issuer`/PRM are checked against the expected
  values; `resource` is canonicalized and bound to token metadata.
- Model/CLI: tool arguments, args JSON, elicitation answers (supplied by person/CLI or from full-access defaults),
  sampling overrides, roots JSON. Full access only auto-answers elicitation when the form has non-sensitive
  boolean/number/enum defaults and the message/field names do not look personal/secret; otherwise it returns
  `needs_person`. Sampling requests that ask for secrets/personal details return `needs_person` unless a caller
  supplies an explicit answer. Limits stop and report (`limit_reached`/`status=limit`).
- Imports: `mcp_cli_import` reads another app's MCP file only when asked, prints every imported header/env value,
  enables and approves nothing.

## Tokens, secrets and where they live/travel

- Secrets are stored through `McpSecrets` (`McpSecrets.Live` → `SystemSecrets`): macOS Keychain via
  Security.framework; Linux owner-only files (`McpSecrets.File` is the explicit-root file layer used by tests
  and the Linux crypto boundary). Values never enter `servers.json`, cache files, URLs, argv, or logs; debug/test
  request logs in `mcp_fake_test.blood` are test-only and record only path/headers/body up to 700 bytes without
  Authorization. `mcp_cli` reads secret values from stdin or environment and writes only counts/status.
- OAuth access/refresh/client secrets, private keys and API keys are stored in `McpSecrets`; token metadata
  (issuer, resource, expiry, scopes, client id, assertion algorithm) is in an owner-only token file. The
  `Authorization` header is constructed only for the bound resource/issuer and sent only to that origin;
  redirects to another origin strip Authorization and custom headers. Metadata/registration calls never carry an
  MCP token. PKCE verifier/challenge and `state` use OS random; SHA-256 is used where the OAuth/MCP standards
  require it. Private key JWT signing uses OS APIs (Security.framework ES256 on macOS, OpenSSL EdDSA on Linux)
  and records the chosen algorithm; ML-DSA is selected when offered *and* supported by the OS library (currently
  not offered by the OS crypto boundary; documented gap).

## Five things I am least sure about

1. **Exact-address private policy vs. hostname DNS changes.** `--allow-private` allows only the server URL's
   exact canonical host and port, but a DNS name added by a person is re-resolved on every request (and pinned
   per hop). A same-host DNS change to another private IP would be allowed; no address allowlist is persisted.
2. **Platform variance of `std.url.parse`, DNS and curl `--resolve`.** Tests run on macOS with loopback/IPv6
   and local names; Linux Docker/CI behavior, IPv6 pin formatting, and every resolver quirk are only reasoned
   about, not exercised here. Old SSE and stdio fixtures are Blood scripts and may be slower on cold caches.
3. **Crypto policy alignment.** `system_crypto.blood` persists `ES256:`/`EdDSA:` prefixes and uses SHA-256 for
   non-standard fingerprints/cache keys because the shared OS wrapper exposes only ES256/EdDSA and SHA-256.
   The binding cryptography policy prefers ML-DSA/ML-KEM and SHA-384/512 with SHA-256 only where a standard
   demands it; ML-DSA/ML-KEM and SHA-384/512 are not implemented yet, and TLS is still curl (per the policy's
   "today" table, pending TRANSPORT's network/crypto file).
4. **Full-access elicitation/sampling classification is heuristic.** Sensitive-word checks are conservative and
   enum/number/boolean-only auto-answers are narrow, but unusual schema shapes or messages can still be
   miscategorized. I would want a human review of `mcp_sensitive_text`, `mcp_form_default_content` and the
   sampling prompt check against real servers.
5. **Legacy and long-lived paths.** Legacy Streamable HTTP server-initiated requests, GET resumption,
   `DELETE` shutdown, old-SSE `notifications/initialized`, background `subscriptions/listen`/push streams,
   Skills `directoryRead`, webhooks, and the live interactive IdP/device browser flows are implemented only
   partially or not at all; the test fake covers the happy paths and selected hostile paths, not every
   cross-version edge case. Resource subscribe/unsubscribe and URL-mode elicitation lack integration tests.
