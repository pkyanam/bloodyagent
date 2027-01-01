# Node protocol v1

Status: implemented by `bloody node` and `bloody computer add-node`. This is the
contract between a **node** (a Mac or Linux machine running `bloody node run`)
and a **workspace** (the app or CLI acting for the owner). The design goals are
in [docs/design/computers.md](design/computers.md).

Everything here is versioned. `version` is `1`; a peer that sees another
version closes the connection with `unsupported_version`. Unknown message
types and unknown fields are errors, never ignored.

## 1. Transport

The node is the TCP server; the workspace is the TCP client. One connection
carries one handshake and then one logical session. All integers on the wire
are big-endian.

| mode | listens on | who may connect | second factor |
| --- | --- | --- | --- |
| `loopback` (default) | `127.0.0.1:<port>` | local user or an SSH tunnel the owner opened | SSH login / local account |
| `serve` | `127.0.0.1:<port>` | tailscaled forwarding a Tailscale Serve TCP port | Tailscale identity from PROXY v2 |
| `tailnet` | one explicit tailnet address of this machine | tailnet peers only | Tailscale identity from source IP |

Rules enforced before the listener opens and while it runs:

- `0.0.0.0`, `::`, link-local, LAN, carrier-grade or public addresses are
  **refused**. `tailnet` accepts only an address reported for this machine by
  `tailscale status --json` inside `100.64.0.0/10` or `fd7a:115c:a1e0::/48`.
- `serve` and `tailnet` shell out read-only to `tailscale serve status --json`
  and `tailscale funnel status --json`. The node refuses to serve when Funnel
  is enabled for its port (`AllowFunnel["<host>:<port>"] == true`, or a funnel
  status entry names the port). In `serve` mode the serve status must show a
  `TCP` forwarder on the chosen public port pointing at this node's loopback
  port, and no HTTPS/Funnel handler on it.
- The node never runs `tailscale up`, `serve`, `funnel`, `reset` or any other
  mutating Tailscale command. The owner turns Serve on (see section 9).
- With `serve`, every connection must begin with a HAProxy **PROXY protocol
  v2** header (`--proxy-protocol=2`). The node takes the source address from
  that header, requires a tailnet address, and resolves it with
  `tailscale whois --json <ip>`. A connection without the header is dropped.
- `tailnet` takes the peer address from `accept()` and resolves it the same
  way. Loopback and non-tailnet sources are dropped.
- `whois` must return a node (`Node`), a user (`User`) and the same user ID as
  the node owner (`tailscale status --json` `.Self.UserID`). The peer node's
  `StableID` and the user's login are kept with the device: a paired device
  that later connects from another tailnet node or another login is refused
  with `identity_mismatch`, even with the right device key. The tailnet check
  is a second factor; it never replaces pairing or the device key.
- `loopback` mode adds no tailnet check: its boundary is the loopback
  interface, the SSH tunnel or the local machine account. Pairing still needs
  the one-time code and local device approval.

`bloody node run --mode loopback|serve|tailnet --port N --bind 127.0.0.1`
selects the mode. Defaults: `loopback`, port `48765`.

## 2. Framing and cryptography

### 2.1 Records

```
record = "BND1" | kind u8 | len u32 | payload[len]
```

`len` is at most `1_048_576 + 65536` bytes (a frame or read chunk plus tags).
A larger record, a bad magic, or a short read is a protocol error and the
connection closes. `kind` is `0` for handshake records (payload at most 4096
bytes) and `1` for sealed records.

### 2.2 Device keys

Each side makes an Ed25519 key on the device the first time it needs one
(`std.crypto.ed25519_keygen`, the system random source) and keeps the 32-byte
seed in a `0600` file inside a `0700` directory. The public key is the device
ID: 64 lowercase hex characters. The workspace pins the node's device ID on
first pairing; the node stores the workspace's device ID in its registry.
Nothing is shared between devices beforehand.

### 2.3 Handshake

`ClientHello` (payload type `0x01`):

```
u16 version = 1 | [32] client_pub | [32] client_nonce | [32] client_eph |
str client_name (u16 len + UTF-8, <= 64 bytes) | [64] sig
```

`client_nonce` and `client_eph` are fresh random values for every connection.
`sig` is Ed25519 over `"bloody-node/1 client-hello" || body before sig`.

`ServerHello` (payload type `0x02`):

```
u16 version = 1 | [32] server_pub | [32] server_nonce | [32] server_eph |
str server_name | [64] sig
```

`sig` is Ed25519 over `"bloody-node/1 server-hello" || SHA256(client_hello
body) || body before sig`. The client requires `server_pub` to equal the
pinned node ID, except in the pairing flow where it checks the pairing proof
in section 5. The server looks up `client_pub` in its registry after the
handshake; an unknown key can only pair.

Both sides then derive:

```
transcript = SHA256(client_hello body) || SHA256(server_hello body)
shared     = X25519(own eph private, peer eph public)        (all-zero fails)
prk        = HKDF-SHA256-Extract(salt = client_nonce || server_nonce, ikm = shared)
okm        = HKDF-SHA256-Expand(prk, "bloody-node/1 keys" || client_pub || server_pub || transcript, 64)
c2s_key    = okm[0..32]     s2c_key = okm[32..64]
session_id = HKDF-SHA256-Expand(prk, "bloody-node/1 session" || transcript, 16)
```

Every later record is one ChaCha20-Poly1305 sealed message under the
direction's key:

```
nonce = 0x00000000 || u64_be(wire_seq)          wire_seq starts at 1, +1 per record
aad   = session_id[16] || dir u8 (0 c2s, 1 s2c) || u64_be(wire_seq)
plain = u8 type || u64 app_seq || body
```

The receiver requires `wire_seq` to equal its next expected value and the tag
to verify. A duplicated, reordered, skipped or altered record closes the
connection; it is never processed. Fresh ephemeral keys and nonces give
forward secrecy and make records from an old connection useless on a new one.
The handshake has a 10 second deadline.

## 3. Application layer

`app_seq` is 0 for out-of-band messages (`PairRequest`, `PairResult`,
`SessionOpen`, `SessionReady`, `Ping`, `Pong`). Otherwise it is the client's
`req` number for client records and the server's `sseq` number for server
records.

- `req` starts at 1 for each logical session and strictly increases by 1 for
  every request (ping included). Requests are processed in order.
- `sseq` starts at 1 for each logical session and increases by 1 for every
  server record that is not out-of-band. `SessionReady` and `Pong` carry 0.

### 3.1 Capabilities

A 32-bit mask: `exec=1`, `files=2`, `screen=4`, `input=8`. A node offers only
what it can really do here: Linux headless offers `exec|files`; macOS adds
`screen` and `input` when the native helpers are usable. A workspace may ask
for a subset in `SessionOpen`.

### 3.2 Policy levels

Levels are ordered and combined with `min` (strictest wins):
`Off=0 < Watch=1 < Ask=2 < Rules=3 < Full=4`.

The node has a local `policy.json` whose `default` (default `ask`) and per
capability levels set the ceiling. `SessionOpen.workspace_policy` carries four
levels chosen by the workspace; they can only lower the ceiling. A capability
that is not in `granted_caps` (section 5) is `Off`. The effective levels are
returned in `SessionReady`.

| level | screen | files | exec | input |
| --- | --- | --- | --- | --- |
| Off | none | none | none | none |
| Watch | frames and screenshots | read, list, stat | none | none |
| Ask | frames and screenshots | reads; writes and deletes need one approval each | each exact command needs an approval | each event needs an approval and a valid lease |
| Rules | as Ask | reads; writes matching an exact rule run, the rest ask | exact rules run, the rest ask | valid lease |
| Full | allowed | allowed inside `roots` | allowed | valid lease |

An approval is one-time and names the exact action (argv/cwd, path/content
hash/base, or event/fencing). It expires after 120 seconds. Approvals are
granted only by the local operator through `bloody node approve <id>`; the
protocol can show `ApprovalRequest` (`0x3E`) but can never grant one. Text
from a model, file or web page cannot become an approval.

`roots` in the policy confine file operations and the default `cwd` of exec.
Exec itself runs as the logged-in user, never root, and is not a sandbox.

## 4. Messages

Encoded with `u8 type | fields`; `str` is `u32 len + UTF-8` (max 4096 unless
noted), `bytes` is `u32 len + bytes`. Results carry the request's `req`.

Out-of-band: `Ping{nonce u64}` `0x10` -> `Pong{nonce}` `0x11`;
`PairRequest{code, device_name, requested_caps u32}` `0x12` ->
`PairResult{status u8, detail, node_pub [32], proof [32]}` `0x13`;
`SessionOpen{resume_token, have_sseq u64, workspace_name, requested_caps u32,
workspace_policy [4]u8}` `0x14` -> `SessionReady{state u8, resumed bool,
resume_token, node_name, granted_caps u32, offered_caps u32, approval_needed
u32, effective [4]u8, last_req u64, fencing u64, lease_active bool}` `0x15`.

`SessionReady.state`: `0 ready`, `1 needs_pair`, `2 pending_device`,
`3 pending_caps`, `4 revoked`. In states 1-4 only `Ping`, `PairRequest` (state
1) and a fresh `SessionOpen` are accepted. `approval_needed` lists offered
capabilities that are not in `granted_caps` yet.

Requests (client `req` >= 1, except Ping):

| type | request | reply |
| --- | --- | --- |
| `0x10/0x11` | `Ping{nonce}` (req 0) | `Pong{nonce}` (sseq 0) |
| `0x20` | `ExecStart{req, req_id [16], argv str[], cwd, timeout_ms u32, max_output u32}` | `ExecStarted{req, req_id}` `0x21`, then `ExecOutput{req_id, stream u8, offset u64, data bytes}` `0x22` repeated, then `ExecExit{req_id, code i32, cancelled bool, truncated bool}` `0x23` |
| `0x24` | `ExecCancel{req, req_id}` | `ExecCancelAck{req, req_id, found bool}` `0x25` |
| `0x26` | `FileList{req, path}` | `FileListResult{req, entries [{name, kind u8, size u64}]}` `0x27` |
| `0x28` | `FileRead{req, path, offset u64, max u32}` | `FileChunk{req, offset u64, total u64, eof bool, data}` `0x29` |
| `0x2A` | `FileWrite{req, path, mode u8 (0 replace, 1 append), data, sha256 [32]}` | `FileWritten{req, path, size u64}` `0x2B` |
| `0x2C` | `FileDelete{req, path}` | `FileDeleted{req}` `0x2D` |
| `0x30` | `Screenshot{req, quality u8 (1..90), max_bytes u32}` | `Frame{req, seq u64, captured_ms u64, width u32, height u32, format u8=1, data}` `0x31` |
| `0x32` | `WatchStart{req, fps u8 (1..15), quality u8}` | `WatchStarted{req, fps u8}` `0x33`, then `WatchFrame{seq u64, captured_ms u64, width u32, height u32, data}` `0x34` (sseq counted, not cached), `WatchStopped{reason u8}` `0x35` |
| `0x36` | `WatchStop{req}` | `WatchStopAck{req}` `0x37` |
| `0x38` | `InputEvent{req, lease_id [16], fencing u64, kind u8, a i64, b i64, text}` | `InputResult{req, accepted bool, code u8, fencing u64, text}` `0x39` |
| `0x3A` | `LeaseGrant{req, lease_id [16], bot, screen, reason, fencing u64, expires_ms u64}` | `LeaseState{req, state u8, lease_id [16], fencing u64, bot, reason, expires_ms u64}` `0x3B` |
| `0x3C` | `LeaseRelease{req, lease_id [16], fencing u64}` | `LeaseState` `0x3B` |
| `0x3D` | `LeaseRevoke{req, lease_id [16], new_fencing u64, reason}` | `LeaseState` `0x3B` |

`0x2E Error{req, code u8, text}`; `0x3E ApprovalRequest{approval_id [16], req,
kind u8, summary, expires_ms u64}` (server to client, sseq counted).

Input kinds: `1 click` (`a`=x, `b`=y, `text`="" normalized 0..1000 like
`bagdesktop click`), `2 key` (`text` = named key/chord), `3 type` (`text` =
literal text), `4 scroll` (`a` = signed units). The node only posts input
through its input sink (`bagdesktop` by default); tests use a recording sink.

`LeaseState.state`: `0 none`, `1 active`, `2 taken_over`, `3 expired`,
`4 released`, `5 revoked`. `req=0` marks an unsolicited state (local human
activity, expiry). The node keeps `high_water` = highest fencing number it
has seen. A grant needs `fencing >= high_water` and strictly greater than any
previous grant; a revoke needs `new_fencing > high_water`; input is accepted
only with the active lease ID, `fencing == high_water`, a matching `lease_id`,
and `now < expires_ms`. A lower fencing number is answered with
`InputResult{accepted:false, code:7 (stale_fencing)}`; an expired lease with
code 9. A real local mouse or keyboard event while controlling (the node
watches for it) takes over: the lease is cleared, `high_water` rises by one,
and `LeaseState{taken_over}` is sent. After a takeover the workspace can only
recover by granting with the new higher fencing number; the person is never
overridden silently.

Error codes: `1 bad_request`, `2 denied_policy`, `3 not_found`, `4
outside_roots`, `5 too_large`, `6 busy`, `7 stale_fencing`, `8 no_lease`, `9
lease_expired`, `10 unsupported`, `11 approval_denied`, `12 approval_timeout`,
`13 cancelled`, `14 internal`, `15 io`, `16 not_approved`.

### 4.1 Bounds and backpressure

| item | limit |
| --- | --- |
| record | 1,114,112 bytes |
| handshake record | 4096 bytes |
| argv | 64 items, 4096 bytes each, 32768 total |
| exec cwd | 1024 bytes |
| exec timeout | 1..600000 ms (default 120000) |
| exec output | 4 MiB max (default 1 MiB); chunk 16384 bytes; overflow kills and truncates |
| file path | 1024 bytes, inside a policy root, no symlink escape |
| file list | 2048 entries |
| file read | chunk 262144 bytes, file bounded to 8 MiB |
| file write | data 524288 bytes per request |
| frame | 1048576 bytes JPEG; larger is dropped |
| watch | 1..15 fps, default 10 |
| type text / key | 4096 / 64 bytes |
| unknown text fields | 4096 bytes |

The server writes records synchronously. A slow reader fills the socket
buffer, the write blocks, and the node stops reading the child's pipe or
capturing frames: memory stays bounded and the child stalls. Each request is
answered before the next is read, except that while an exec runs the node
also reads `ExecCancel` and `Ping`, and while watching it reads `WatchStop`
and input. `ExecOutput` is only produced when it can be sent or buffered in
the outbox; the outbox holds at most 8 MiB per session, after which an exec is
paused (not read) rather than buffered without bound.

## 5. Pairing, device approval, capability approval, revoke

1. On the node, the owner runs `bloody node pair`. It writes
   `pairing.json` with `SHA256(normalized code)`, `expires_at = now + 600`,
   `attempts = 0` and prints the code once (`XXXX-XXXX`, 8 Crockford base32
   symbols = 40 bits). A new code replaces the old one.
2. The workspace runs `bloody computer add-node --addr <host:port> --code
   <code> --name <name> [--capabilities exec,files,...] [--node-id <id>]`.
   It generates its device key, connects, handshakes, and sends `PairRequest`
   inside the sealed channel. The code is never sent in clear.
3. The node normalizes the code (upper case, drop `-` and spaces), compares
   `SHA256` with `ct_eq`/constant-time MAC check, requires `now <= expires_at`
   and `attempts < 5`. Wrong or expired code: `PairResult.status = 1
   (bad_code)` or `2 (expired)`; a wrong attempt increments `attempts`, five
   wrong attempts delete the code. Success consumes the code (deleted), stores
   the device as `pending` with `granted_caps = 0`, its tailnet identity when
   known, and returns `status = 0 (pending_device)` plus
   `proof = HMAC-SHA256(code, "bloody-node/1 pair-ok" || session_id ||
   node_pub || client_pub)`. The workspace verifies the proof, pins
   `node_pub` (must equal `--node-id` when given) and saves its own
   `device.key`.
4. Device approval happens only on the node: `bloody node approve <device>`
   moves `pending` to `approved` with no capabilities. `bloody node approve
   <device> --caps exec,files` records the capability approval. Both are
   local CLI actions on `devices.json`; the running node reloads the file, so
   the next `SessionOpen` (or a reconnect) sees the new state. A pending
   device gets `SessionReady.state = pending_device`.
5. A device approved for `exec,files` that meets a node offering
   `exec,files,screen,input` gets `pending_caps`: `granted_caps = exec|files`,
   `approval_needed = screen|input`. The extra capabilities stay `Off` until
   the owner runs `bloody node approve <device> --caps exec,files,screen,input`
   (or `--caps all`). Nothing is ever auto-granted because the node grew.
6. `bloody node revoke <device>` marks it revoked. On the next check
   (every request, every `SessionOpen`, every resume) the node answers
   `SessionReady.state = revoked` or `Error{code: not_approved}` and closes
   the session; running execs are killed.

Device IDs are the 64-hex public keys; every command also accepts an
unambiguous prefix of at least 8 hex characters.

## 6. Sessions and resume

A logical session survives one dropped TCP connection.

- `SessionOpen` with an empty `resume_token` starts a new logical session.
  The server generates a 16-byte random token (hex), `last_req = 0`,
  `sseq = 1`, and returns `SessionReady{resumed:false}`.
- The server remembers, per live logical session: device ID, token, granted
  and effective policy inputs, `expected_req` (last processed `req` + 1), an
  outbox of every server record with its `sseq` (at most 8 MiB), the last
  cached error/result record for recent requests, and running or recently
  finished execs keyed by `req_id` with their output log. Frames from a live
  watch are not stored in the outbox and a watch ends when the connection
  drops; the workspace re-subscribes.
- A second connection with a `SessionOpen{resume_token}` from the same device
  ID gets `SessionReady{resumed:true, last_req = expected_req - 1}`, then the
  server replays every outbox record with `sseq > have_sseq` in order, then
  continues with new records. Records are never re-encrypted with old keys:
  replay uses the new connection's keys.
- The workspace discards replayed **unsolicited** `WatchFrame`s (none are in
  the outbox) and applies everything else in `sseq` order. Any request with
  `req <= last_req` was already executed; the workspace does not resend it
  and the server would ignore a duplicate (answering nothing new). Only
  requests with `req > last_req` are sent, with their original numbers. A
  running exec (`req <= last_req` without a final `ExecExit`) continues on the
  new connection: buffered output is replayed and further `ExecOutput`
  records follow. This is how nothing runs twice after a drop.
- The outbox is bounded at 8 MiB. If the replay point has fallen out of the
  outbox, or the token is unknown, expired (300 seconds after disconnect), or
  belongs to another device, the server answers `resumed:false` with a fresh
  token, kills the old execs, and the workspace treats pending requests as
  failed (`Error{code: cancelled}` is synthesized locally) and starts at
  `req = 1` again only for new work. It never silently retries old requests.
- A dropped connection never cancels an exec. `ExecCancel` does. Sessions
  with no live connection are reaped after 300 seconds.
- Duplicate `ExecStart` for a `req_id` that still exists in the session gets
  `ExecStarted` again and reattaches to the same run; it never spawns twice.

## 7. Exec, files, frames, input

- `ExecStart` validates bounds and policy, asks for approval if needed
  (`ApprovalRequest`), spawns `argv` with inherited environment, `cwd`
  (inside a root), stdin `/dev/null`, stdout and stderr merged, in its own
  process group. `offset` in `ExecOutput` is the byte offset in the merged
  stream; the workspace orders by it and drops offsets it already has.
  Cancellation kills the process group with `SIGKILL` and reports `code=-1,
  cancelled=true`. Timeout and output overflow also kill the group and set
  `truncated` if output was cut.
- Files are resolved with `realpath`-style normalization under the policy
  roots; `..` and symlinks may not escape. Replace writes go to a sibling
  temporary file and `rename`; append opens for append. Both hash the data
  with SHA-256.
- `Screenshot` and `WatchStart` require `screen` above `Off`. The capture
  source is created only on demand and stopped when the watch ends or the
  connection drops. The node sends a frame only when its pixels changed
  (the synthetic test source sends each frame once). macOS uses the native
  `bagdesktop` capture; Linux reports `screen` unsupported unless a real X11
  source exists.
- `InputEvent` goes through the lease/fencing check and policy, then to the
  input sink. No input is posted without an active fenced lease.

## 8. Workspace side

`bloody computer add-node` pairs and stores a computer entry under the
workspace home (`BLOODYAGENT_HOME` or the app data directory) in
`computers.json`: name, node device ID, node address, transport mode, pinned
node ID, workspace device key path and the workspace policy for that node.
`bloody computer list` prints them. The workspace asks the node for no more
than its own policy level; the node enforces the minimum.

## 9. Operator setup

```sh
# On the node (normal user, never sudo):
bloody node run                         # loopback 127.0.0.1:48765
bloody node pair                        # prints a code, valid 10 minutes
# after the workspace runs `bloody computer add-node --addr 127.0.0.1:48765 --code ...`:
bloody node approve <device>            # device approval
bloody node approve <device> --caps exec,files,screen,input
```

Tailscale Serve (owner runs this once; the node never does):

```sh
tailscale serve --bg --proxy-protocol=2 --tcp=48765 tcp://127.0.0.1:48765
bloody node run --mode serve --port 48765
```

The workspace then uses `--addr <node-magicdns-name>:48765`. The node checks
`tailscale serve status --json` shows that forwarder and that Funnel is off.
For direct tailnet binding: `bloody node run --mode tailnet --bind
<this-node-tailnet-ip> --port 48765` (the same port must not have Funnel on).
Without Tailscale, use an SSH tunnel to loopback: `ssh -L
48765:127.0.0.1:48765 <node>` and `bloody node run --mode loopback`.

Test-only environment overrides (never used in normal operation):
`BLOODYAGENT_NODE_HOME` relocates the node store and `BLOODYAGENT_HOME`
relocates the workspace store; `BLOODYAGENT_NODE_TAILSCALE` names a fake
`tailscale` executable; `BLOODYAGENT_NODE_TEST_FRAMES` reads frames from a
directory of recorded JPEGs; `BLOODYAGENT_NODE_TEST_INPUT` appends recorded
input to a file instead of posting it; `BLOODYAGENT_NODE_TEST_NO_TAKEOVER`
disables the local human-takeover watcher; `BLOODYAGENT_NODE_TEST_WATCH`
names a file the node appends takeover/stop events to.

## 10. Out of scope for v1

Audio, clipboard, multiple screens per node, file transfer larger than one
request via streaming upload, Windows nodes, remote wake, and any Tailscale
configuration change by the node itself.
