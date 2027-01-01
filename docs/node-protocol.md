# Node protocol v1 (OpenSSH transport)

Status: implemented by `bloody node` and `bloody computer add-node`. This is the
contract between a **node** (a Mac or Linux machine running `bloody node run`)
and a **workspace** (the app or CLI acting for the owner). The design goals are
in [docs/design/computers.md](design/computers.md) and the cryptography rules
in [docs/design/cryptography.md](design/cryptography.md).

The whole protocol runs inside OpenSSH. We ship no encryption, key exchange or
signature scheme of our own. `version` is `1`; a peer that sees another version
closes the connection or answers `unsupported_version`. Unknown message types
and unknown fields are errors, never ignored.

## 1. Transport: our own OpenSSH

`bloody node run` starts **our own user-mode `/usr/sbin/sshd`** as the normal
logged-in user (never root, never the system sshd, never Remote Login). The
node owns:

| what | where |
| --- | --- |
| host key | `<node home>/ssh/ssh_host_<type>_key` |
| sshd config, log, pid | `<node home>/ssh/sshd_config`, `sshd.log`, `sshd.pid` |
| registered device keys | `<node home>/ssh/authorized_keys` |
| pairing window flag | `<node home>/ssh/pairing.open` |
| daemon socket | `/tmp/bloody-node-<sha256(home)[0..12]>/n.sock` (dir `0700`) |

The workspace owns `<ws home>/ssh/id_bloody` (its device key),
`<ws home>/ssh/known_hosts` (pinned node host key) and `<ws home>/ssh/ssh.log`.
Nothing is read from or written to `~/.ssh`; the workspace runs
`/usr/bin/ssh -F /dev/null` with our own files, `IdentityAgent=none`,
`IdentitiesOnly=yes`, no TTY, no forwarding, no ControlMaster, and
`GlobalKnownHostsFile=/dev/null`.

| mode | listens on | boundary |
| --- | --- | --- |
| `loopback` (default) | `127.0.0.1:<port>` | loopback interface + local account + device key |
| `tailnet` | `127.0.0.1` and one explicit tailnet address of this machine | tailnet address + owner identity (`tailscale whois`) + device key |

`0.0.0.0`, `::`, LAN, link-local and public addresses are refused. `tailnet`
requires `--bind <ip>` that `tailscale status --json` reports for this machine
in `100.64.0.0/10` or `fd7a:115c:a1e0::/48`, refuses when Funnel is enabled for
the port (`tailscale serve status --json` / `funnel status --json`), and never
runs a mutating Tailscale command. There is no `serve`/PROXY-protocol mode
any more; that code and its tests were removed. Tailscale WireGuard is only a
route, never the protection of the protocol.

### 1.1 sshd configuration

The generated config (checked with `sshd -t` before start) sets:

- `KexAlgorithms mlkem768x25519-sha256` (only)
- `Ciphers aes256-gcm@openssh.com,chacha20-poly1305@openssh.com` (only)
- `MACs hmac-sha2-512-etm@openssh.com` or `…256-etm…` (inert: neither allowed
  cipher uses a MAC)
- `HostKeyAlgorithms` and `PubkeyAcceptedAlgorithms`: the ML-DSA+Ed25519
  hybrid is primary when `ssh -Q sig` and `ssh -Q key` offer it. During the
  upgrade window the old `ssh-ed25519` host key and algorithm stay available
  for existing Ed25519 devices and pairing; once no Ed25519 device remains the
  node removes the Ed25519 host key and configures ML-DSA only. Without
  ML-DSA support the only type is `ssh-ed25519`.
- `PubkeyAuthentication yes`, password, keyboard-interactive and PAM off,
  `AuthenticationMethods publickey`
- `PermitTTY no`, `PermitUserEnvironment no`, `PermitUserRC no`,
  `DisableForwarding yes`, `PermitOpen none`, `PermitListen none`,
  `PermitTunnel no`, `AllowAgentForwarding no`, `X11Forwarding no`,
  `Compression no`, `ExposeAuthInfo yes`
- `AllowUsers` is not needed because any login reaches only the forced command
- one `ForceCommand <cli> node bridge --home <home> --mode <mode>`

**Authorization.** `AuthorizedKeysFile none`; keys come only from
`AuthorizedKeysCommand`. OpenSSH refuses a user-owned command binary, so the
config uses `/bin/sh -c '<inline script>' sh %t %k` (the `/bin/sh` is
root-owned; the script lives only in our config). The script prints the lines
of `<home>/ssh/authorized_keys` (every paired device that is not revoked, each
with `restrict`) and, while `<home>/ssh/pairing.open` exists and the presented
key type is `ssh-ed25519` or `ssh-mldsa44-ed25519*`, one `restrict <key>
bloody-pairing` line. `pairing.open` is created by `bloody node pair` and
removed when the code is consumed, expires, or reaches five wrong attempts (the
daemon also sweeps it). A registered device can always reach the bridge; the
forced command serves it the normal protocol, where unknown or pending devices
get `SessionReady.state = pending_device`.

**Bridge.** Every SSH session runs `bloody node bridge`. It connects to the
daemon's Unix socket (same user, `0700` directory), reads `SSH_USER_AUTH`
(written by sshd because of `ExposeAuthInfo yes`) to get the public key sshd
authenticated, computes its device ID (SHA-256 of the key blob), and sends one
preamble line `BLOODY-BRIDGE 1 <mode> <cip> <cport> <sip> <sport> <peer_id_hex>`.
The daemon refuses a missing key, a mode mismatch, and in `tailnet` mode a
non-tailnet peer or a peer whose `tailscale whois --json <ip>` is not the node
owner. It then pumps stdin/stdout of the forced command to/from the socket; the
protocol records are identical on both sides.

## 2. Cryptography

### 2.1 What OpenSSH provides

- **Key exchange:** `mlkem768x25519-sha256` only — a hybrid of ML-KEM-768 and
  X25519 hashed with SHA-256. A classical-only client is refused at the KEX
  step (tested with `ssh -o KexAlgorithms=curve25519-sha256`). Both sides
  require the same single algorithm, so no downgrade is selectable. An
  OpenSSH too old to list this KEX (`ssh -Q kex`) is refused before a socket
  is opened, with the instruction to upgrade OpenSSH (9.9 or newer).
- **Bulk encryption and integrity:** only `aes256-gcm@openssh.com` (AES-256-GCM)
  and `chacha20-poly1305@openssh.com` (ChaCha20-Poly1305), both AEAD; there is
  no non-AEAD cipher and no separate MAC to strip or downgrade.
- **Signatures:** host and device keys are `ssh-mldsa44-ed25519@openssh.com`
  (ML-DSA-44 + Ed25519 hybrid) when `ssh -Q sig` and `ssh -Q key` list it. When
  they do not, the process is **not silently called post-quantum**: keys fall
  back to Ed25519, and `node run`, `node status`, `computer add-node` and
  `computer list` all state “sign-in is NOT YET READY for post-quantum
  policy”. This Mac's OpenSSH 10.3p1 has ML-KEM KEX but no ML-DSA signature,
  so this is the current state. The ML-DSA path is implemented (`ssh_algos`,
  `ensure_node_host_key`, `ws_ssh_ensure_key`, `authorized_keys` pattern) but
  has not been exercised on a machine that offers it.

No custom handshake exists any more: the earlier X25519/Ed25519/ChaCha20
handshake, its proof and its sealed records were deleted. Blood's `std.crypto`
is not used anywhere in node code (owner correction: unaudited); code that
needs a hash calls the operating system's SHA-256 through `node_os_crypto.blood`
— CommonCrypto `CC_SHA256` on macOS, OpenSSL `libcrypto` `SHA256` on Linux
(loaded with `dlopen`), with `timingsafe_bcmp`/`CRYPTO_memcmp` for constant-time
comparison. OS hashing is used only for device IDs (SHA-256 of the public key
blob), the stored pairing-code hash and the pairing phrase; it protects no
channel.

### 2.2 Pairing code and pairing phrase

1. `bloody node pair` makes 8 Crockford base32 symbols (40 bits), prints it
   once, stores only `SHA256("bloody-node/1 pair-code" || code)` in
   `pairing.json` with a 10 minute expiry and an attempt counter, and opens the
   SSH pairing window.
2. The workspace sends `PairRequest` inside an SSH session authenticated with
   its own key (accepted during the window). The code travels only inside
   SSH. It authenticates **only this first key exchange**: the first successful
   `PairRequest` with the right code consumes it.
3. The node requires that `PairRequest.client_pub` is the exact key sshd
   authenticated on that connection, registers the device as `pending`, checks
   the code against the hash in constant time, refuses expired codes and
   deletes the code after five wrong attempts.
4. Both sides derive the same **pairing phrase**: six words from a fixed
   2048-word list (the BIP-39 English list, MIT; lowercase ASCII), giving
   6 x 11 = **66 bits**, from
   `SHA256("bloody-node/1 phrase" || SHA256(client_key_blob) || SHA256(host_key_blob))`
   read as a big-endian bit stream, 11 bits per word. The workspace prints it
   after `add-node`; the node logs it and shows it in `bloody node pending`.
   A person compares the six words. A mismatch means the connection was
   intercepted or the code went to another machine; the device is not
   approved. The earlier phrase was 8 hex characters (32 bits); someone in
   the middle could generate keys for a few minutes until their phrase
   matched. We chose the six-word phrase rather than a commitment scheme
   because it keeps comparison on both screens simple and pushes an offline
   search for a colliding key from 2^32 to 2^66; a commitment would still
   require the person to compare something, with more protocol.
5. **Host key pinning.** The workspace's first `ssh` uses
   `StrictHostKeyChecking=accept-new`, then (after the session closes and ssh
   has written `known_hosts`) it requires that the key SSH verified equals the
   `node_host_pub` the node reported and the node ID/phrase match. If not, it
   refuses and deletes its `known_hosts` entry. Later connections use
   `StrictHostKeyChecking=yes` against that pin; a changed node host key is a
   hard failure.

The phrase is a human verification code, not an authenticator: entering it
grants nothing. Its strength is 66 displayed bits, which makes searching for
a key whose phrase matches infeasible; the 40-bit code, single use, 10-minute
window and 5-attempt limit are what gate the pairing window. During the window any allowed-type key can
complete SSH authentication and reach the forced command; without the code it
can only obtain a failed `PairResult`.

## 3. Records and application layer

```
record = "BND1" | kind u8 (=1) | len u32 | payload[len]
payload = type u8 | app_seq u64 | body
```

`len` is at most `1_114_112` bytes. A bad magic, a kind other than 1, an
oversized or truncated record is a protocol error and the connection closes.
SSH already authenticates and encrypts every byte; records add no cryptography.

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

### 3.2 Policy levels and the node's Full-access switch

Levels are ordered and combined with `min` (strictest wins):
`Off=0 < Watch=1 < Ask=2 < Rules=3 < Full=4`.

The node has a local `policy.json` whose `default` (default `ask`) and per
capability levels set the ceiling, plus `allowFullAccess` (default `false`),
changed only on the node itself with `bloody node policy full-access on|off`.
`SessionOpen.workspace_policy` carries four levels chosen by the workspace; they
can only lower the ceiling unless the node's switch allows otherwise:

- `allowFullAccess` **off**: every capability uses `min(node level, workspace
  level)`. A workspace asking for Full gets only the node's level.
- `allowFullAccess` **on** and the workspace has `Full` for that capability:
  the effective level is `Full`; nothing prompts on the node for it.
- `allowFullAccess` **on** and the workspace has anything lower: `min()` still
  applies. The switch never raises a workspace's own level.

In all cases a capability that is not in `granted_caps` (section 5) or not
requested is `Off`. Effective levels and the node's switch
(`SessionReady.allow_full_access`) are returned in `SessionReady`. The
workspace asks the node for its switch before promoting a bot to Full under
the workspace's own Full-access state, and sends `workspace_policy = Full`
only for calls running under Full; when the node's switch is off its local
levels still prompt there. Input still needs a live fenced lease, and local
human takeover still applies.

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
`PairRequest{version u16, code str, client_pub str, device_name str,
requested_caps u32}` `0x12` -> `PairResult{status u8, detail str, node_host_pub
str, node_id str, phrase str}` `0x13`; `SessionOpen{version u16, resume_token,
have_sseq u64, workspace_name, requested_caps u32, workspace_policy [4]u8}`
`0x14` -> `SessionReady{state u8, resumed bool, resume_token, node_name,
granted_caps u32, offered_caps u32, approval_needed u32, effective [4]u8,
last_req u64, fencing u64, lease_active bool, allow_full_access bool,
node_pq_signatures bool}` `0x15`; `UpgradeRequest{version u16, new_pub str,
requested_caps u32}` `0x16` -> `UpgradeResult{status u8, detail str, new_id str,
old_id str}` `0x17` (section 2.1). `UpgradeResult.status`: `0 pending`,
`1 refused`, `10 unsupported`.

`SessionReady.state`: `0 ready`, `1 needs_pair`, `2 pending_device`,
`3 pending_caps`, `4 revoked`. In states 1-4 only `Ping`, `PairRequest` (state
1) and a fresh `SessionOpen` are accepted. `approval_needed` lists offered
capabilities that are not in `granted_caps` yet.

Requests (client `req` >= 1, except Ping):

| type | request | reply |
| --- | --- | --- |
| `0x10/0x11` | `Ping{nonce}` (req 0) | `Pong{nonce}` (sseq 0) |
| `0x20` | `ExecStart{req, req_id [16], argv str[], cwd, timeout_ms u32, max_output u32, env str[] ("NAME=VALUE"), has_stdin bool, stdin str}` | `ExecStarted{req, req_id}` `0x21`, then `ExecOutput{req_id, stream u8, offset u64, data bytes}` `0x22` repeated, then `ExecExit{req_id, code i32, cancelled bool, truncated bool}` `0x23` |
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
| argv | 64 items, 4096 bytes each, 32768 total |
| exec cwd | 1024 bytes |
| exec timeout | 1..600000 ms (default 120000) |
| exec env | 32 entries, name 1..128 `[A-Za-z_][A-Za-z0-9_]*`, value <= 8192 bytes, no NUL, 64 KiB total |
| exec stdin | 65536 bytes, no NUL; delivered through a pipe, never argv |
| exec output | 4 MiB max (default 1 MiB); chunk 16384 bytes; overflow kills and truncates |
| file path | 1024 bytes, inside a policy root, no symlink escape |
| file list | 2048 entries |
| file read | chunk 262144 bytes, file bounded to 8 MiB |
| file write | data 524288 bytes per request |
| frame | 1048576 bytes JPEG; larger is dropped |
| watch | 1..15 fps, default 10 |
| type text / key | 4096 / 64 bytes |
| unknown text fields | 4096 bytes |

The server writes records synchronously. A slow reader fills the SSH channel
and socket buffers, the write blocks, and the node stops reading the child's
pipe or capturing frames: memory stays bounded and the child stalls. Each
request is answered before the next is read, except that while an exec runs
the node also reads `ExecCancel` and `Ping`, and while watching it reads
`WatchStop` and input. `ExecOutput` is only produced when it can be sent or
buffered in the outbox; the outbox holds at most 8 MiB per session, after
which an exec is paused (not read) rather than buffered without bound.

## 5. Pairing, device approval, capability approval, revoke

1. On the node, the owner runs `bloody node pair`. It writes `pairing.json`
   with `SHA256(normalized code)`, `expires_at = now + 600`, `attempts = 0`,
   opens `ssh/pairing.open` and prints the code once (`XXXX-XXXX`, 8 Crockford
   base32 symbols = 40 bits). A new code replaces the old one.
2. The workspace runs `bloody computer add-node --name <name> --addr <host>
   --port <port> --user <user> --code <code> [--caps exec,files,...]
   [--policy ...|--full-access]`. It creates `<ws>/ssh/id_bloody` if needed,
   runs `ssh` with accept-new on first contact, and sends `PairRequest` with
   its public key line.
3. The node checks expiry, attempt count and the constant-time code hash
   (wrong: `bad_code`; expired: `expired`; five wrong attempts delete the
   code), consumes the code, closes the pairing window, registers the device
   as `pending` with `granted_caps = 0` and its tailnet identity in tailnet
   mode, adds its key to `authorized_keys`, and returns `pending_device` with
   the node host public key, node ID and the six-word phrase. Nothing is
   approved yet.
4. The workspace closes SSH politely, verifies `known_hosts` against the
   reported host key, computes the six-word phrase locally from the two key
   blobs, and saves the computer entry with the pin. Bad key/ID/phrase:
   pairing refused and the pin removed.
5. Device approval happens only on the node: `bloody node pending` shows the
   phrase and device ID; `bloody node approve <device>` moves `pending` to
   `approved` (no capabilities); `bloody node approve <device> --caps
   exec,files` records the capability approval. Both are local CLI edits of
   `devices.json`; the running node reloads the file and rewrites
   `authorized_keys`, so the next session sees the change. A pending device
   gets `SessionReady.state = pending_device`.
6. **Secrets in commands.** `ExecStart` carries the extra environment as
   validated `NAME=VALUE` entries and optional stdin inside the SSH-protected
   record. The node builds the child's environment from its inherited
   environment plus those entries (replacing same-named variables), passes
   the entries to `posix_spawn` (never through a shell command string or
   `argv`), and feeds stdin through a non-blocking pipe pumped by the exec
   loop so a child that never reads cannot stall the daemon. Neither values
   nor stdin are logged, stored in the node's files, or written to argv; the
   node's exec approval shows only `argv`. Output returns over SSH and the
   workspace passes every tool result through `secrets_redact` before the
   journal or model sees it. A secure-form field bound to a command on a node
   additionally says “This value goes to <machine>, a paired node on another
   machine, over SSH.” (section 8).
   `exec,files,screen,input` gets `pending_caps`: `granted_caps = exec|files`,
   `approval_needed = screen|input`. The extra capabilities stay `Off` until
   the owner runs `bloody node approve <device> --caps
   exec,files,screen,input` (or `--caps all`). Nothing is ever auto-granted
   because the node grew.
8. `bloody node revoke <device>` marks it revoked, clears capabilities, removes
   its key from `authorized_keys` and the next check (every request, every
   `SessionOpen`, every resume) answers `SessionReady.state = revoked` or
   `Error{code: not_approved}` and closes the session; running execs are
   killed. Its next SSH login is refused by sshd itself.

Device IDs are 64-hex SHA-256 of the SSH public key blob; every command also
accepts an unambiguous prefix of at least 8 hex characters. `bloody node deny`
revokes a pending request.

## 6. Sessions and resume

A logical session survives one dropped SSH connection (a new SSH connection
authenticated with the same device key resumes it).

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
- A second connection with `SessionOpen{resume_token}` from the same device
  ID gets `SessionReady{resumed:true, last_req = expected_req - 1}`, then the
  server replays every outbox record with `sseq > have_sseq` in order, then
  continues with new records. Replay is protected by the new SSH connection's
  keys, not the old ones.
- The workspace discards replayed unsolicited `WatchFrame`s (none are in the
  outbox) and applies everything else in `sseq` order. Any request with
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
`computers.json` and the node link in `node_links.json`: name, node host public
key and ID, address, port, user, workspace policy for that node and whether
sign-in is post-quantum (`pq_signin`). Its device key is `<ws>/ssh/id_bloody`
and the node's pinned host key is in `<ws>/ssh/known_hosts`. `bloody computer
list` prints them with the workspace policy and “sign-in not yet ready” when
Ed25519 was used. `bloody computer ping` opens a session over SSH and reports
the node's ready state and RTT. The workspace asks the node for no more than
its own policy level; the node enforces the minimum (or Full when both sides
allow it as described above). When a secret request is destined for a command on a node, the field metadata
carries the node's name (`"node": true, "machine": "studio"`) and the secure
form shows “This value goes to studio, a paired node on another machine,
over SSH.” in addition to the shared-computer warning.

## 9. Operator setup

```sh
# On the node (normal user, never sudo):
bloody node run                         # loopback, 127.0.0.1:48765, our own sshd
bloody node pair                        # prints a code, valid 10 minutes
# On the workspace:
bloody computer add-node --name studio --addr 127.0.0.1 --port 48765 \
    --user <node login> --code <code>   # prints the PAIRING PHRASE
# Compare the workspace phrase with `bloody node pending` on the node, then:
bloody node approve <device> --caps exec,files,screen,input
bloody computer ping studio
```

Tailnet direct binding (owner has Tailscale up; the node never changes it):
`bloody node run --mode tailnet --bind <this-node-tailnet-ip> --port 48765`
and the workspace uses that address. Without Tailscale, loopback is enough on
one machine; for another machine the owner can carry loopback through their
own SSH tunnel (`ssh -N -L 48765:127.0.0.1:48765 <node>`), in which case the
node still requires SSH pairing, the pinned host key and device approval.

Local full-access switch (off by default, changed only on the node):

```sh
bloody node policy show
bloody node policy full-access on     # Full only when the workspace also has Full
bloody node policy full-access off    # node levels apply again
```

Raising a level, adding a rule and approving a device ask for Touch ID or the
login password on the node's own screen (Linux: a typed yes at a terminal).
Commands a workspace runs here are marked and cannot use `bloody` to do it.
`bloody node policy` also has `set`, `allow-exec`, `allow-write`, `reset`;
`bloody node status`, `pending`, `approve`, `deny`, `revoke`, `stop` are local
CLI commands. `bloody node` never modifies firewall, Remote Login, the system
sshd, `~/.ssh`, `~/.local/bin` or Tailscale settings.

Test-only environment overrides (never used in normal operation):
`BLOODYAGENT_NODE_HOME` relocates the node store and `BLOODYAGENT_HOME`
relocates the workspace store; `BLOODYAGENT_NODE_TAILSCALE` names a fake
`tailscale` executable; `BLOODYAGENT_NODE_TEST_FRAMES` reads frames from a
directory of recorded JPEGs; `BLOODYAGENT_NODE_TEST_INPUT` appends recorded
input to a file instead of posting it; `BLOODYAGENT_NODE_TEST_NO_TAKEOVER`
disables the local human-takeover watcher; `BLOODYAGENT_NODE_TEST_WATCH`
names a file the node appends takeover/stop events to. `BLOODYAGENT_NODE_SSH_BIN`,
`BLOODYAGENT_NODE_SSHD_BIN` and `BLOODYAGENT_NODE_SSH_KEYGEN_BIN` point both
sides at an OpenSSH installed outside the default system paths (for example a
newer build beside an older distribution OpenSSH); the programs, keys and
config stay ours either way. `BLOODYAGENT_NODE_BENCH=1`
(with `BLOODYAGENT_CLI` pointing at a built `bloody`) runs the loopback
benchmark test: real SSH pairing and session, three synthetic frames cycling at
15 fps for five seconds, printing achieved fps, capture-to-receipt delay,
inter-frame gap, ping RTT and CPU time of the node process tree and ssh client.

## 10. Linux

The node daemon, its own sshd, pairing, policy, exec, files, sessions and
leases are platform-neutral Blood and run on Linux as on macOS: OS SHA-256
comes from OpenSSL `libcrypto` via `dlopen` (`libcrypto.so.3`, `.so.1.1` or
`.so`), and OpenSSH 9.9+ / 10.x supplies `mlkem768x25519-sha256`. Older
OpenSSH is refused with a clear upgrade instruction. **Screen capture and
input on Linux are not implemented yet**: a Linux node currently offers only
`exec|files`, and `Screenshot`/`WatchStart`/`InputEvent` fail with
`NODE_E_UNSUPPORTED` (or `node_have_screen` reports none). The planned design
is X11 with XShm capture and XTest input plus takeover and overlay, and
Wayland through the RemoteDesktop and ScreenCast portals with PipeWire
(Hyprland's portal first); neither is wired in this branch, so nothing here
claims or fakes them. The macOS `bagdesktop` capture/input helper remains the
only screen/input backend. On a real Ubuntu 24.04 VM (Blood 0.0.28 with
OpenSSH 10.0p1 built beside the distribution's older ssh), a Mac workspace
paired with a node over an SSH tunnel, matched the six-word phrase, ran
commands with env/stdin, and wrote, read and listed files; the distribution's
OpenSSH 9.6 was refused with the upgrade instruction above.

## 11. Out of scope for v1

Audio, clipboard, multiple screens per node, file transfer larger than one
request via streaming upload, Windows nodes, remote wake, H.264/H.265 video
encoding (frames are JPEG), and any Tailscale or system configuration change by
the node itself. Linux screen capture and input are not implemented (Linux
nodes offer `exec|files`).
