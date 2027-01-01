# Boat.dev read-only client

`boat.blood` (with `boat_http.blood` and `boat_session.blood`) implements a
small, documented subset of the [Boat.dev](https://docs.boat.dev/) HTTP API v1.
All network access goes through `network.blood` (the system network stack on
macOS; curl with OpenSSL 3.5+ on Linux); there is no shell, no argv credential,
and no credential in local logs. See [network](network.md).

Root contract:

```blood
pub fn boat_cli(args: Vec<str>)
    needs { std.sys.Process, std.sys.Stdio, std.sys.Clock, std.sys.Env, std.sys.Fs }
    fails { std.sys.IoError }
```

`args[0]` must be `"boat"`; the root dispatcher passes the remaining words after
it. Errors are reported as `std.sys.IoError` with a `boat: ...` message.

## Commands

```text
bloody boat [--api-url URL] [--org ORG] [--json] <command>
```

| Command | Documented API call | Notes |
| --- | --- | --- |
| `bloody boat status` | `GET /api/v1/me` | Shows sign-in source and account. Without a credential it prints `signedIn:false` without calling the API. |
| `bloody boat list [--all] [--filter rsp...]` | `GET /api/v1/sandboxes[?cursor=...]` | Default filter is `r` (up/running), matching the official CLI. Paginates through `pageInfo.nextCursor`. |
| `bloody boat info <bx_...>` | `GET /api/v1/sandboxes/{sandboxId}` | Requires one explicit, validated sandbox id. Never guesses a target. |
| `bloody boat proxy` | `GET /api/v1/ai-proxy` | Read-only AI credentials proxy switch, URL, scope and pricing. Alias: `bloody boat ai proxy`. Needs `account.admin` on the key. |
| `bloody boat login --key-stdin` | `GET /api/v1/me` | Reads a key from stdin (not argv), validates its shape and verifies it with `/me`, then stores it locally. |
| `bloody boat login --email ADDRESS [--new]` | OAuth agent registration (below) | Starts the documented Boat `service_auth` agent sign-in and prints the verification link and 6-digit code. |
| `bloody boat login --wait` | OAuth token endpoint | Polls a pending sign-in, saves the access token, and removes the pending file. |
| `bloody boat logout` | none | Clears the local session and pending login only. |
| `bloody boat help` | none | Prints usage. |

`--json` emits one JSON object per command (except `--email --wait`, which
prints the pending object and then the signed-in object). `--json`, `--api-url`,
and `--org` are accepted before or after the subcommand.

Global environment:

- `BOAT_API_KEY`: existing `boat_...` (or legacy `box_...`) API key. Takes
  precedence over the saved session.
- `BOAT_API_URL`: API base. Defaults to `https://boat.dev/api/v1`. The URL must
  be HTTPS, or HTTP only for loopback (`127.0.0.1`, `localhost`, `[::1]`).
  A bare origin is normalized to `/api/v1`; query strings, fragments and
  userinfo are refused.
- `BOAT_ORG`: organization name or id used as the `org` query parameter for
  `list` and `proxy`.

`list --filter` maps documented CLI state groups to documented API states:
`r` = `ready,cloning,idle,running`, `s` = `archived`, `p` =
`init,provisioning,provisioned`, `t` = `archiving`, `e` = `error`; `--all`
returns every state. Filtering happens after reading pages so the client does
not depend on undocumented API filter aliases.

### Output safety

JSON and text output include only selected safe sandbox fields: `id`, `name`,
`state`, `type`, `ip`, `sshEndpoint`, `archiveAfter`, `createdAt`, `stoppedAt`,
`error`, `health`, `healthReason`, `desktopAvailable`, `snapshotAvailable`.
`desktopUrl` (a secret-bearing URL) is never printed. API error messages are
sanitized and known tokens are redacted. Text fields are control-character
sanitized.

## Documented authentication and OAuth flow

Boat documents two relevant mechanisms, and this client implements only those:

1. **Bearer API key.** Send `Authorization: Bearer $BOAT_API_KEY` to
   `https://boat.dev/api/v1`. Scope rules are enforced by Boat; read-only status
   and sandbox listing need `sandbox.read` / `account.read` as documented.
2. **Agent OAuth registration** (https://boat.dev/auth.md). The client:
   - fetches `{origin}/.well-known/oauth-authorization-server`;
   - requires `agent_auth.identity_types_supported` to include `service_auth`;
   - requires `agent_auth.identity_endpoint` and `token_endpoint` to be on the
     same API origin, then `POST`s `{"type":"service_auth","login_hint":EMAIL}`
     to the identity endpoint;
   - prints `claim.user_code` and `claim.verification_uri` for the human to
     open and approve; the `claim_token` is never printed;
   - with `--wait`, polls `token_endpoint` with
     `grant_type=urn:workos:agent-auth:grant-type:claim&claim_token=...`,
     honoring `authorization_pending`, `slow_down`, `expired_token` and bounded
     polling, then saves only the returned access token.

The flow does **not** call the billing/checkout endpoint, create a sandbox, or
start a trial. A pending login is stored in a `0600` file and can be discarded
with `bloody boat logout` or replaced with `--new`.

Local state lives at:

- `$HOME/.config/bloodyagent/boat/session.json`
- `$HOME/.config/bloodyagent/boat/pending-login.json`

Both are created with mode `0600` (via `Fs.open_mode_os(..., 0o600)`), replaced
exclusively, and only the access token is stored; `identity_assertion` is
discarded. A saved session is bound to the API URL that issued it and is
refused if another `--api-url` is requested. The provider CLI's own
`~/.config/ascii/boat/config.json` is never read or modified.

## Transport and security rules

- `boat_network_transport` uses `network.blood`: TLS 1.3 minimum, system certificate
  checks, no cookies, no cache, no proxies, a 20 s timeout, a 4 MiB response
  cap, and no automatic redirects (`follow_redirects = 0`).
- Headers and body stay in memory on macOS; on Linux they are written to curl
  through stdin config in a private `0700` temp folder. Credentials never
  appear in argv or errors.
- Header names/values and URLs are validated; CR/LF/NUL and control characters
  are refused. Request bodies are JSON-encoded.
- OAuth endpoints discovered from metadata must be same-origin with the API
  origin. The verification link must be HTTP(S), and HTTP is allowed only for
  loopback.
- Tokens are validated as `boat_`/`box_` tokens before use or storage. API and
  transport errors are redacted against the active token.
- HTTP responses are checked for status and `ok:false` envelopes; documented
  error codes/messages are surfaced with a short hint for 401/403.

## Documented limitations

- **No lifecycle writes.** There are no create, stop, resume, fork, snapshot,
  delete, command/exec, file, desktop, host, or environment commands. This is
  deliberate: the client is read-only for Boat resources.
- **No credential or proxy writes.** `bloody boat proxy` only calls `GET /ai-proxy`
  (no on/off toggle), and no credential-profile, API-key, usage, or secret
  endpoints are exposed. `GET /ai-proxy` requires an API key with
  `account.admin`; read-only/CI keys receive a documented `403` and the client
  reports that limitation rather than falling back.
- **OAuth coverage.** Only the documented agent `service_auth` flow is
  implemented. The official CLI's browser/GitHub/Google/email-code/AgentID
  login endpoints and the MCP OAuth (PKCE/CIMD) flow are not documented as a
  third-party CLI client protocol, so they are not implemented. There is no
  token refresh (`identity_assertion` is not stored), no revocation call on
  logout, and access tokens expire after one hour per Boat docs; sign in again
  after expiry.
- **Target selection is explicit.** `info` requires a `bx_...` id matching the
  documented OpenAPI pattern; the `current` and `self` aliases are not
  implemented. `list` never selects a sandbox for later commands.
- **No automatic retries.** 429/5xx responses are reported; the client does not
  retry or wait for `Retry-After`.
- **No custom CA setting.** The official CLI's `BOAT_CA_CERTIFICATE` knob is
  not implemented; the system trust store is used on macOS and libcrypto's
  default trust store on Linux.
- **Transport host.** macOS uses `NSURLSession`; Linux uses curl with OpenSSL;
  3.5 or newer gives a post-quantum exchange, an older one is reported as not ready.

All endpoints and fields above were checked against the live Boat docs
(`docs.boat.dev`, including `api/v1.md`, `agent-auth.md`, `ai-credentials.md`,
`cli-reference.md`, and the OpenAPI document) on 2026-12-31. No live
authentication, credential use, paid request, or resource creation was
performed during development. Tests use only synthetic fixtures and a local
mock server in ignored `.build/boatqa`.
