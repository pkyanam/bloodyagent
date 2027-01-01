# Tools, connectors and skills: design

Status: design for the next release. Nothing here is a claim about shipped behaviour. See also [computers](computers.md).

## One registry

Everything a bot can use is a tool in one registry: shared computer, MCP servers, connectors, Monid, skills. One shape, one permission check, one journal.

- A tool has a stable id (`source/name`), a source, a title, a description, an input schema, a fingerprint of all of that, and a level: Off, Ask, Rules or Full.
- **Names and descriptions come from strangers.** They are shown and sent to the model as data. They cannot grant rights. Claims such as "read only" are hints for display, never a reason to skip a check.
- If a tool's fingerprint changes after approval, its approval is void until a person looks at the difference.
- Bots see few tools at a time. Each bot has a list of what it may use. Beyond about 20, the model gets `find_tool` and `describe_tool` instead of every schema. Results are bounded and large ones go to a file on the shared computer.
- [Full access](computers.md#full-access) removes every prompt here too. Granting a source, and changed fingerprints of things that run as code, stay a person's decision made in settings.
- Each bot is granted sources one by one. Nothing is on for every bot by accident.

## MCP

Client for spec **2026-07-28**, and for 2025-11-25, 2025-06-18, 2025-03-26 and 2024-11-05.

| | 2026-07-28 | Before |
| --- | --- | --- |
| Start | No handshake. Version and capabilities on every request. `server/discover` | `initialize` |
| State | None. Handles are ordinary arguments | `Mcp-Session-Id` |
| Changes | `subscriptions/listen` | GET stream, `resources/subscribe` |
| Server asks the user | `input_required` result, then retry | Server sends a request |
| Cancel | Close the stream | `notifications/cancelled` |
| Long work | Tasks extension, polled | Experimental tasks |

One internal model with an adapter per era. Probe the newest first, as the spec describes, remember the answer per server, and fall back. Transports: stdio, Streamable HTTP, and the old HTTP with SSE from 2024-11-05.

Features: tools, resources and templates, prompts, completion, elicitation (form and link), sampling and roots for servers that still use them, progress, logging, icons, structured output, caching hints, tracing fields. Extensions: Tasks, Skills, Events, MCP Apps, client credentials, enterprise-managed authorization. An app's interface is a later step and needs its own locked-down view.

Sampling lets a server spend the user's model money, so it is off until allowed per server, with a limit.

### Where servers run

- **Remote servers** are called from the Mac. Their tokens never enter the sandbox.
- **Local stdio servers are programs.** By default they run on the shared computer. Running one on the Mac needs approval of the exact command, folder and environment, and gets a minimal environment.
- Settings import from other apps' MCP files is offered, shown in full, and enabled one by one.

## Signing in

All of these, tried in the order the spec gives:

1. None, for open servers.
2. OAuth 2.1 with PKCE: protected resource metadata, authorization server discovery, step-up scopes, refresh.
3. Client identity: pre-registered, then a client metadata document at `https://bloodyagent.com/oauth/client.json`, then dynamic registration.
4. Client credentials, with a secret or a signed assertion.
5. Enterprise-managed authorization.
6. API key or bearer token, custom headers, basic, environment variables for stdio.
7. Device code, where a provider offers it.

Rules: loopback redirect on a random port with state, `iss` checked, tokens bound to the issuer and to the intended resource, never forwarded to another server. Secrets live in the system keychain on a Mac, and in an owner-only file on Linux. They are entered in a secure form or a browser, never in chat. Fetching a server's metadata may not reach private or loopback addresses unless the user added that address.

## Connectors

A connector is a named, checked recipe: which server or API, which sign-in, which scopes, which tools start on Ask. The list is data in the repository. Each entry names its source and the date it was checked. There is a "custom" entry for any MCP server.

## Monid

Optional, with the user's own key or Monid's own OAuth. One connection gives the whole catalog: `discover`, `inspect`, `run`. Bots search the live catalog, so nothing is copied into the app and nothing goes stale.

- Price is read from `inspect` before every run and shown. Limits per call, per day and per bot. Over the limit, or an unknown price, asks a person.
- A run that may have started is looked up, never blindly repeated.
- Results are untrusted data. Searches about people, phone calls, messages and anything that contacts someone always ask.
- The app says what leaves the Mac: the query and inputs go to Monid and the provider it picks.

## Skills

The open [Agent Skills](https://agentskills.io/specification) format: a folder with `SKILL.md`.

- Only names and descriptions are loaded at first, the body when used, other files when needed.
- From the workspace, a bot, a folder, a Git address pinned to a commit, or an MCP server with the Skills extension. Existing folders from other agents can be read without copying.
- A skill is instructions from someone else. Installing shows every file. `allowed-tools` can narrow a bot's rights and never widen them. Scripts run on the shared computer, never on the Mac.
- A changed skill is off until a person looks at the difference.

## bloodyagent as a server

`bloody mcp` offers the workspace to other agents over stdio: list bots, ask a bot, read its answer. Read and ask only. It cannot approve, change policy or reach secrets.
