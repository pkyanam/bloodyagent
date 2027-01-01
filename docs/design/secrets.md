# Secrets: implementation notes

Status: first implementation on branch `secrets`. Covers the "Secrets" part of
[architecture.md](architecture.md) and the cryptography policy in
[cryptography.md](cryptography.md). Nothing here claims more than the code and
tests show.

## What a bot gets

A bot calls `request_secret` with a label, a reason, a lifetime (60 s to 24 h,
default 24 h), an optional `single_use` (default: true for one field, false for
several) and 1-8 fields. Each field declares **where it may be used**:

Bots are offered `command_env` and `command_stdin` today. The other kinds are
checked by the vault but no tool uses them yet, so requests for them are refused
before the person is asked.

| `dest` | Fields | Meaning |
| --- | --- | --- |
| `http_header` | `host`, `header`, `prefix` (e.g. `Bearer `) | one exact host, one header, a literal prefix before the reference |
| `http_body` | `host`, `body` | one exact host, one JSON/form field |
| `http_basic` | `host`, `user` | HTTP Basic password for one user on one exact host |
| `page_field` | `site` (`https://host[:port]`), `selector` | one field on one exact origin, checked against the page address |
| `command_env` | `computer`, `env`, `program` | one env variable of one command on one computer |
| `command_stdin` | `computer`, `program` | standard input of one command on one computer |

The tool creates a pending request and waits (up to five minutes) for a person
to fill the secure form. It returns **references only**, one per field:

```
secret:<id>#<tag>                    single-field request
secret:<id>.<field>#<tag>            multi-field request
secret:github-token#k3f9 · in Keychain on this Mac · for header Authorization to api.github.com · gone by 9:14 PM
```

`<id>` is a slug (from the bot's `name`, or the label), unique across the
journal; `<tag>` is 4 random hex characters per field. `list_secrets` and
`delete_secret` are scoped to the requesting bot. A person deletes any secret
with `bloody secret delete`.

## Storage

One shared low-level file, `system_crypto.blood` (also used by MCP sign-ins
through `SystemSecrets`), contains the OS cryptography. `keychain.blood` is the
vault view (`VaultCfg`, `vault_put/get/delete/ready`).

- **macOS:** Keychain through Security.framework (`SecItemAdd`,
  `SecItemUpdate`, `SecItemCopyMatching`, `SecItemDelete`). Service
  `bloodyagent-secrets` (shared with MCP sign-ins; accounts are prefixed by
  their owner, e.g. `s1/<id>/<random>` for secrets). Items are added with
  `kSecAttrSynchronizable = false` and
  `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`, and lookups ask only for
  non-synchronised items. The test suite creates one item under a fresh
  service name per run and deletes it; it never touches existing items and
  produced no Keychain prompt.
- **Linux:** an owner-only (0600) file encrypted with libcrypto AES-256-GCM
  (versioned header `BGVAULT1`, 12-byte nonce, 16-byte tag, payload
  `{"v":1,"items":{...}}`). The 32-byte key is a second owner-only file made
  from `RAND_bytes`. Tampering, truncation or a missing key fails closed (the
  vault refuses to open; it never silently wipes). No Blood `std.crypto` is
  used anywhere. On macOS the same file vault is exercised by tests through
  the system's libcrypto.
- **Vault payload:** each stored value is `{"v":1,"exp":<unix seconds>,
  "values":{field:value}}`. The expiry travels with the value: resolution
  refuses and wipes a payload whose own `exp` has passed even if metadata were
  stale or rolled back, and `keep` rewrites `exp` to 0. Flat older payloads
  are still read.
- **Metadata** (id, label, bot, reason, field names, tags, destinations,
  lifetime, uses, status) lives in the journal as `kind: "secret"` events; the
  value never does. `secrets.vault`/`secrets.key` on Linux and the Keychain
  items are the only places a value is stored.

## Resolution at the last moment

`secrets_resolve` checks, in order: reference shape, record exists, the asking
bot owns it, field tag, status, expiry, remaining uses, and the **exact**
declared destination. On success it returns the value to the caller, counts
the use and destroys the record's usability when it was the last use. Every
mismatch is refused, the value is not read, and a `secret`/`refused` journal
event is written and shown to the person (`bloody secret list`, `status`, the
app interface).

- Own-process HTTP: `secrets_resolve_http_header`, `_body`, `_basic`. The URL
  must be `https` (or loopback `http`); the host must equal the declaration,
  so a redirect to another host is refused on the second lookup. This is the
  preferred path. Requests that carry a secret must go through the shared
  network/transport layer when it lands, so they use its post-quantum
  exchange; until then these helpers are the only HTTP insertion point and
  they refuse anything without TLS.
- Page field: `secrets_resolve_page` compares the page URL's origin
  (`scheme://host[:port]`, default ports dropped) with the declared `site` and
  the field/selector name with the declared one.
- Command: only `env` or `stdin` of `run_command`. A reference in command text
  or argv is refused before approval or execution. An env value or stdin may
  be exactly one reference and nothing else. The program is the first word of
  the command (basename), the computer must match. Values are handed to the
  Boat command API's per-command `env`/`stdin` fields, never in `command`;
  they are not written to the approval description. `run_command` env/stdin
  values that are not references pass through as before.
- Anything else — another host, another placement, another bot, a wrong tag,
  after expiry, after deletion, a second use of a single-use secret — is
  refused and recorded.

## Lifetime

24 hours at most; shorter when asked. Expiry is checked at every use, at CLI
and tool start, by the broker's half-second timer, and by the sweep
(`secrets_expire`). A record expires when **any** of these holds: wall time
reaches `expires_at`; monotonic elapsed time reaches the TTL (simulated sleep
cannot extend it); monotonic time went backwards (reboot/different boot);
wall time is behind creation by more than 60 s (clock moved back). Wall time
jumping ahead also expires it. Pending and used records expire too: a used
record still holds its value so output redaction keeps working, and the sweep
or `delete` wipes it at expiry.

**Starts and the timer.** Every `bloody ...` command runs `secrets_expire`
first (`secrets_startup_sweep` in `main.blood`), and the app does the same on
start by spawning `bagcore secret expire` once (`ui/startup_sweep.blood`,
called from `ui/chat.blood` and `ui/main.blood`). The broker's timer does not
depend on the listener being idle: the listener and every accepted connection
are non-blocking, reads have a 3 s deadline, and every wait tick (50 ms) runs
the sweep when 500 ms have passed. A client that connects and stays silent is
dropped at the deadline and cannot pause expiry (tested). Failing to make the
listener non-blocking is fatal and reported, because serving without the
timer could let a value outlive 24 hours.

**If nothing runs.** No process means no timer. An expired value then stays
stored — in the Keychain or the encrypted file — until the next `bloody`
command or app start sweeps it. It is already unusable in the meantime:
resolution checks wall and monotonic time and the payload's own `exp`, and
the sweep removes it on the next start. On macOS Keychain items have no
expiry attribute of their own, so a journal deleted out from under a running
vault leaves orphaned items that the sweep can no longer find; they are
unreachable (no metadata, no reference) but remain stored until removed by
hand.

`bloody secret keep <id>` (or the form's "Keep as a saved sign-in" checkbox)
turns an active record into a saved sign-in: no expiry, reusable until
deleted. Only the person's form, CLI or the app socket expose `keep`;
no tool does, and approvals/full access cannot answer a form.

## Redaction

`secrets_redact.blood` loads every active, kept or used value from the vault
and removes, longest first: the raw value; base64 standard and URL-safe, padded
and unpadded; hex lower and upper; percent-encoded (upper and lower hex);
JSON-escaped content. Replacement is `[secret redacted]`.

- Raw values of 6+ bytes: replaced everywhere. 3-5 bytes: only as a standalone
  token (neighbours are not letters, digits or `_`), so ordinary words are not
  corrupted. 1-2 bytes: only when the whole text equals the value. Encoded
  forms follow the same length rule, so a 3-byte value's hex/base64 still goes.
- `secrets_redact_chunk` streams output holding back `max pattern length - 1`
  bytes and never lets a match cross the emitted boundary, so a value split
  across chunks is still removed. It is implemented and tested; the current
  tool loop captures output in one piece and calls `secrets_redact`.
- Redaction runs on tool results before they reach the model or journal
  (`tools_journal`, `tools_append_request`, `computer_agent`), on model
  context and final replies (`daemon.blood`), on secret tool output, and on
  approval requests. Existing journal entries are not rewritten; redaction
  happens before writing.

## Person's side

- **Native panel:** `secureform/` is its own small AppKit process
  (`secureform.main`, built as `secureform` next to `bloody`). It is a
  separate window any host can present via `bloody secret form`. It has real
  `NSSecureTextField` inputs; shows who asks, why (quoted as the bot's words),
  where each value goes, the lifetime and single-use state, and a plain warning
  for command env/stdin ("enters a shared computer that other bots can read");
  offers Save / Cancel and "Keep as a saved sign-in". Its window is
  `NSWindowSharingNone` (excluded from screen capture and sharing);
  `EnableSecureEventInput` is on while the panel is key; it accepts only
  hardware key events (CGEvent source pid 0, no `BAGDESK1` driver tag) and
  drops Cmd/Ctrl shortcuts, so nothing can be pasted, undone or sent by
  software; fields and the editor's undo history are cleared on submit, cancel
  and close; bot-written strings are flattened (no control characters, bidi
  overrides or newlines) and shown in quotes.
- **Private socket:** `<team home>/secret.sock`, mode 0600, peer uid must be
  ours. JSON lines: `ping`, `status`, `next` (oldest pending request = request
  event), `submit` (values → vault, reply carries references only), `cancel`,
  `delete`, `keep`, `quit`. `bloody secret form` is the broker and also runs
  the expiry timer. Before listening, the broker pings an existing socket: if a
  live server answers it refuses to take over (reported to the caller, exit
  1); only a socket nobody answers on is removed as stale. A missing journal
  folder or a failed listen is reported the same way, never silent. Clients
  bound every call with a deadline.
- **CLI:** `bloody secret request --bot B --label L --reason R --field
  'name=...;dest=...' ... [--ttl 24h] [--name ID] [--single-use|--reuse]
  [--no-prompt]`, `list`, `status`, `fill <id>` (echo-off terminal form via
  `std.sys.Tty.prompt_no_echo`), `form`, `cancel`, `delete`, `keep`, `expire`.
  No command prints a value, and there is no read-value command.

## Guaranteed and not

Guaranteed (tested):

- A value is never in the journal, request metadata, tool results, model
  messages built by the tool loop, approval text, or any file other than the
  encrypted vault / Keychain item. Canary tests search the journal and every
  file under the workspace home.
- A reference works only for its bot, its exact declared place, within its
  lifetime, within its use count, over TLS for HTTP placements.
- Expiry holds under a frozen wall clock with advancing monotonic time, a
  wall clock moved back, and a wall clock moved forward.
- The Keychain item is non-synchronised and device-only; the Linux file is
  AES-256-GCM with a key from the OS random source and fails closed on
  tampering.

Not guaranteed:

- **Memory.** Blood strings and buffers are immutable values; "overwriting" a
  value replaces the binding and lets the allocator reuse the memory
  eventually. Copies may exist in freed heap pages, swap, core dumps, the
  Keychain/libcrypto internals, the terminal driver's buffer for echo-off
  input, or in the AppKit field editor until it is released. A crash dump
  taken while a form is open could contain what was typed. Nothing here is
  `mlock`ed or zeroized with guarantees.
- **Same-user processes.** A program running as you can talk to the socket,
  read the Linux key file next to the vault, or ask the Keychain (the OS may
  prompt for another program; our own binary does not). On Linux the key sits
  beside the ciphertext, which protects against other users, backups and
  accidental disclosure, not against code running as you. Bots on the Boat
  sandbox never have the vault, key or socket.
- **What a sandboxed program does after it gets a value.** Redaction catches
  the value and common encodings; a program told to base32 it, split it, hash
  it or send it somewhere can evade redaction. This is why the own-process
  HTTP path is preferred and command env/stdin is last.
- **Forms against a person's own actions.** A person can always type into the
  form; the panel rejects software-injected key events and Cmd/Ctrl
  shortcuts, but a program that can run code as you and control the screen
  and Accessibility APIs is outside what this design can stop (the Mac driver
  itself refuses to target bloodyagent, and the Touch ID step covers the
  settings that matter).
- **Kept secrets** live until a person deletes them; the 24-hour cap no longer
  applies by design.
- **Linux** is covered by `blood check`/tests on macOS through the same file
  vault code and libcrypto; it has not been run on a Linux host in this
  session (no Docker daemon was available).

## Files

- `system_crypto.blood` — shared OS crypto boundary: SHA-256/random/signing
  (MCP) plus SecItem Keychain, AES-256-GCM file vault and `SystemSecrets`.
- `keychain.blood` — `VaultCfg` and byte-oriented `vault_*` API + vault tests.
- `secrets.blood` — records, validation, journal metadata, references,
  expiry, resolution, submit/cancel/delete/keep, HTTP/page helpers.
- `secrets_redact.blood` — patterns, streaming redaction, redaction tests.
- `secrets_link.blood` — private socket protocol, broker loop, terminal form.
- `secrets_cli.blood` — `bloody secret`.
- `secrets_tools.blood` — `request_secret`, `delete_secret`, `list_secrets`.
- `secrets_tests.blood` — lifecycle, refusal, expiry, hostile labels, two
  requests, protocol, tools, journal redaction, child env, HTTP helpers.
- `secureform/` — native NSSecureTextField panel (own package, macOS only).
- Hooks: `tools.blood` (secret source, run_command env/stdin, redaction in
  journal writes), `computer_agent.blood` (secret tools, last-moment
  resolution, refusal of references in command text, redaction), `daemon.blood`
  (redacted model context and replies), `main.blood` (`bloody secret` and the
  start-up sweep), `ui/startup_sweep.blood` (app start sweep, called once
  from `ui/chat.blood` and `ui/main.blood`).
- `docs/review-notes-secrets.md` — one page for the security reviewer.
