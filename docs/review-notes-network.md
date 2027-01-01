# Network merge: reviewer notes

One page. Scope: `network.blood`, `system_crypto.blood`, `security.blood`,
`verify.blood`, `monid.blood`, `mcp_transport.blood`, `computer_http.blood`,
`computer_cli.blood`, `vision/src/main.blood`, and the merge of `origin/next`.
The checks listed at the bottom passed; these are the five things I am least
sure about.

1. **macOS key exchange is only offered/preferred.** The macOS 26.5 SDK's
   `SecProtocolOptions.h` and `SecProtocolMetadata.h` have no group-restrict
   or group-getter C API, so `network.blood` reports the exact plain wording
   `offered and preferred; macOS does not let us confirm or require it`.
   `require_post_quantum = true` fails closed on macOS instead of pretending.
   I could not prove Apple's system TLS will never negotiate a classical group
   when a server refuses the hybrid; that is a platform property, not something
   this code can enforce.

2. **Linux streaming was not exercised on a Linux host here.** It is now live:
   curl writes `headers`, grows `body` with `--no-buffer`, and writes a final
   `STATUS <http_code> <exitcode>` marker; `network_open` returns at the end of
   the head and `network_next` polls the growing body file. The polls, status
   marker parsing, and detached-PID kill on close/cancel passed a cross-target
   IR compile, but I could not run curl/OpenSSL 3.5+ locally. A slow/partial
   header flush, a curl build whose `--stderr`/`%{exitcode}` output differs, or
   a race between final body bytes and the status marker are the main risks.

3. **macOS AES-256-CBC + HMAC is our composition, not a system AEAD.** We
   replaced CommonCrypto GCM (non-public headers) with public `CCCrypt` +
   `CCHmac` using HKDF-SHA256 key separation and a 32-byte MAC over AAD and
   ciphertext (encrypt-then-authenticate). Known-answer/tamper tests pass, but
   the construction, PKCS#7 padding oracle surface, and caller-supplied IVs
   deserve a crypto review. Production secrets use Keychain; the file vault now
   calls the same unified AEAD (`aes256_cbc_hmac_*` on macOS, libcrypto GCM on
   Linux) instead of carrying a second cipher implementation.

4. **MCP transport rewrite: redirects, SSE and DNS rebinding.** MCP keeps
   `follow_redirects = 0`, validates every `Location` with its own address
   rules, and strips auth headers cross-origin, while now using
   `network_open`/`network_next` and `network_send`. The address
   that was checked is passed on as `pin_address`: Linux connects to exactly
   that one. macOS resolves the name again, and the certificate check refuses a
   server that is not the named host (plain HTTP is loopback only). SSE early-stop
   closes the local stream/process; I did not run against real MCP servers, only
   the merged unit tests and loopback harnesses.

5. **Merge-wide mechanical changes.** Adding `NetworkNative`/`Clock`/`Fs`
   needs and provides across the merged `origin/next` surface was automated and
   then checked, and several tested-only helpers were made `priv` to clear
   `unwired_export` without adding a lint allowance. `blood-lint.json` contains
   only the three allowed clone rules. The full test matrix passed, but I did
   not manually audit every merged MCP/skills/secrets/computer path outside this
   transport boundary.

## Checks run

`blood check`, `blood lint`, and `blood test` for root, `voice`, `desktop`,
`ui`, `benchmarks`, `secureform`, and `tests/fake_monid`; root 256 tests passed,
and `bash tests/monid-race.sh` passed (one bot ran, one stopped, one server
attempt). Linux target IR emit passed (`x86_64-unknown-linux-gnu`); no main
Blood file calls `/usr/bin/curl` (only the Linux backend of `network.blood`
calls `curl`).
