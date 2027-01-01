# Secrets: notes for the security reviewer

Branch `secrets`. Scope: the secret vault, resolution, redaction, the three
secret tools, the person's side (socket, CLI, `secureform` panel) and the
MCP/SECRETS shared storage in `system_crypto.blood`. Not in scope: the Mac
driver, approvals, Touch ID, the future core's socket authentication, the
network/TLS layer.

## Trust boundaries

1. **Person → form.** The person is the root of trust. `secureform` is a
   separate AppKit process. It accepts only key-down events whose CGEvent
   source pid is 0 and whose userData is not the Mac driver tag `BAGDESK1`,
   drops anything with Cmd or Ctrl (so paste, undo, select-all shortcuts never
   reach the field), enables secure event input while its window is key, and
   sets the window to `NSWindowSharingNone`. Its window is never captured by
   our code.
2. **Form → broker.** `secureform` submits over `<team home>/secret.sock`
   (Linux socket in a 0700 folder, mode 0600). The broker checks the peer uid
   with `getuid()`/`SO_PEERCRED`. There is no other authentication: any
   process of the same user can call `status`, `next`, `submit`, `cancel`,
   `delete`, `keep`. Those never return a value; `submit` only stores what
   the caller already knows.
3. **Broker/core → vault.** macOS: Keychain items through Security.framework
   (`SecItemAdd`/`Update`/`CopyMatching`/`Delete`), service
   `bloodyagent-secrets` (shared with MCP), account `s1/<id>/<random>`,
   `kSecAttrSynchronizable = false`, `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`;
   lookups ask only for non-synchronised items. Linux: AES-256-GCM (libcrypto)
   file `secrets.vault` plus a 32-byte key file `secrets.key`, both 0600 in
   the 0700 workspace folder.
4. **Core → bot.** Bots are untrusted model-driven callers. They get
   references (`secret:<id>[.<field>]#<tag>`). Resolution checks requester,
   tag, field, status, expiry (wall, monotonic, vault payload), uses and the
   exact declared destination. References in command text/argv are refused
   and journaled. HTTP placements require TLS. Approvals and full access have
   no path to `submit` or `keep`; no tool exposes them.
5. **Core → shared computer.** `command_env`/`command_stdin` values travel in
   the Boat command request body (HTTPS through curl's stdin config) and live
   in the remote command's environment or stdin for its lifetime only; they
   are never in `command`. The form shows a plain warning for these.
6. **Redaction** is an output filter, not a boundary. It removes known
   values/encodings from tool text, journal writes, model context and
   replies; it cannot defeat deliberate obfuscation or encoding by a program
   that was handed the value.
7. **Network.** Own-process HTTP helpers refuse anything but `https` (or
   loopback http for pages). The shared transport layer is not wired yet;
   when it lands it is the only HTTP insertion point.

## Where a value exists, and for how long

| Place | State | Lifetime |
| --- | --- | --- |
| `secureform` NSSecureTextField field editor | plaintext in memory (helper) | typed → submit/cancel/close; then `setStringValue("")` and field-editor undo history cleared. Relies on AppKit freeing; no zeroization. |
| Unix socket helper → broker | plaintext JSON line (`values`) | one write/read; broker reads ≤3 s; line and parsed JSON live in broker memory for the `submit` call; not zeroized. |
| Broker `secrets_submit` | payload buffer (`{"v":1,"exp":…,"values":…}`) | in memory during the call; buffer cleared, variables drop at return. |
| macOS Keychain item | ciphertext at rest | until last use + expiry sweep, `delete`, or expiry; `kept` until deleted. |
| Linux `secrets.vault` / `secrets.key` | AES-256-GCM ciphertext + key, same folder | same as above; key readable by any same-user process. |
| Journal (`events.jsonl`) | metadata and references only; refused uses | permanent; never a value. |
| `secrets_resolve` | vault read → `SecretPayload` → `out.value` | one call; in core memory; not zeroized. |
| `run_command` env/stdin | `mut_env` map → `CompRunOptions` → curl request body (stdin) → Boat API (TLS) → remote process env/stdin | for that one command on the shared computer; remote memory and `/proc/<pid>/environ` while it runs; whatever the command does with it afterwards. |
| HTTP / page helpers | returned `SecretResolution.value` | until caller drops it; not wired to a transport yet. |
| `SecretRedactor.patterns` | value + encodings (base64, hex, percent, JSON) | per redaction call (or per chunked stream); rebuilt from the vault each time; dropped after. |
| Model messages / tool journal events | redacted text only | permanent (journal), in-memory (messages). |
| Child processes | never argv; env only for the one command | unrelated children get no value (tested). |
| Swap, core dumps, crash reports | may hold any of the above memory | until overwritten; no `mlock`, no zeroization guarantee. |

## Five things I am least sure about

1. **Keychain semantics on the legacy login keychain.** `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`
   and non-synchronisation are asserted on add and non-sync is verified by a
   synced-only query in tests, but on the file-based keychain this attribute
   may be stored differently than on the data-protection keychain. ACL
   behaviour after an ad-hoc rebuild (the binary's identity changes) is
   untested and may prompt or deny; tests use a fresh service name in one
   process to avoid prompts.
2. **Linux is unproven on a real Linux host.** The encrypted file vault and
   libcrypto EVP path were exercised on macOS against Homebrew libcrypto;
   `libcrypto.so.3` loading, peer credentials, `dlopen` symbols and zero
   prompts were not run under Linux here (no Docker daemon). The key next to
   the ciphertext only protects against other users/backups, not same-user
   code.
3. **Memory hygiene is best effort.** Blood strings are immutable and copied
   repeatedly; nothing is locked in RAM or guaranteed overwritten. Field
   clearing and undo removal depend on AppKit; crash dumps and swap are not
   covered.
4. **The panel's input filter and its real typing path.** Hardware detection
   assumes CGEvent source pid 0 for real keys and a non-zero pid (or the
   driver tag) for synthetic ones. I could not type into the panel with a
   human keyboard in an automated run (synthetic input is rejected by
   design), so submit via the panel was verified only through the socket
   protocol; drag-and-drop or Services-based insertion into NSSecureTextField
   was not tested.
5. **Expiry edge cases.** The broker serves one connection at a time (each
   read bounded to 3 s), so a silent client can delay other clients by up to
   3 s, though never expiry. A deleted journal orphans Keychain items no
   sweep can find, and the per-item `exp` in the vault payload is only checked
   when a value is read, not by itself. A process that stops running leaves
   expired values stored (unusable) until the next start.
