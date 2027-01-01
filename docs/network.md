# Network and system cryptography

Status: implemented on `transport`. Policy: [cryptography](design/cryptography.md).
Algorithms: `algorithms.blood` (`bloody.alg.v1`, 2026-12-31).
System primitives: `system_crypto.blood`. Transport: `network.blood`.
Release verification: `verify.blood` and `make sign-manifest`.

## One interface

Everything in the product uses `network.blood`:

- `NetworkRequest`: `method`, `url`, `headers`, `body`, `upload_file`,
  `timeout_ms`, `max_bytes`, `follow_redirects` (default 0),
  `require_post_quantum` (default false), and `allow_plain_http_local` (default
  false). Plain `http://` is refused unless a caller explicitly opts in and the
  URL is loopback; MCP's `--allow-private`, Monid's local test base, and tests
  do that explicitly. `NetworkRequest` fields have defaults; build with
  `network_request(method, url)`, `network_header(name, value)` and struct
  literal fields.
- `network_send(req) -> NetworkResponse`: collects a bounded body and returns
  status, headers, body, final URL, protocol, TLS version/cipher, key-exchange
  report, remote address, redirect list, elapsed and first-byte milliseconds.
- `network_open(req) -> NetworkStream`, `network_next(stream, timeout_ms)`:
  streamed response for SSE and long output. `network_next` returns `.Some(chunk)`
  as soon as bytes arrive and `.None` at clean end; errors and timeouts fail
  with `NetworkFailure`. `network_close(move stream)` releases the task/session
  (or temp files on Linux); `network_cancel(stream)` aborts an active call.
  `upload_file` streams a file upload.
- `network_probe(url) -> NetworkResponse`: short HEAD handshake probe used by
  `bloody security`.
- `network_header_value(headers, name)`: case-insensitive response header lookup.

No automatic redirects: default `follow_redirects = 0` returns the 3xx status,
headers and any body, so callers can validate each address (see
`docs/design/tools.md`). With `follow_redirects > 0`, `network.blood` follows at
most `min(n, NET_MAX_REDIRECTS = 5)` hops, records each hop in
`NetworkResponse.redirects` (status, from, to), resolves relative locations,
changes 301/302/303 POST-like methods to GET, and strips `Authorization`,
`Cookie` and `Host` on origin change. Callers with address checks should use
the default no-follow mode and inspect each `Location` themselves.

## What the transport guarantees

- **No cookies, no cache:** macOS `NSURLSessionConfiguration.ephemeralSessionConfiguration`,
  `HTTPShouldSetCookies = false`, `HTTPCookieAcceptPolicy = never`,
  `HTTPCookieStorage = nil`, `URLCache = nil`, request cache policy
  `ReloadIgnoringLocalCacheData`. `HTTPShouldHandleCookies = false` on requests.
- **No proxy surprises:** macOS sets an empty `connectionProxyDictionary`
  (direct connection; system proxies and PAC are not used). Linux passes
  `--noproxy '*'`, `-q` and `--proto =https,http`, and starts curl with only
  `OPENSSL_CONF` and `PATH` in its environment, so HTTP(S)_PROXY, ALL_PROXY and
  curl proxy settings are not used either. The documented behaviour is:
  **direct connections only; system proxy settings and proxy environment
  variables are ignored.**
- **Secrets:** there is no subprocess on macOS, so credentials never enter argv
  or a config file. On Linux URL, headers and body travel to curl through stdin
  config (`--config -`), never argv; temp directories are created mode `0700`
  and removed on close. Error messages never include header values or bodies;
  validation errors name only the invalid field class (`invalid header value`).
  Secrets are not logged by the network layer. No main Blood file invokes
  `/usr/bin/curl`; only the Linux backend of `network.blood` calls curl.
- **Limits:** request timeout is an overall deadline (`timeout_ms`); response
  size is enforced as bytes arrive (`max_bytes`) and the task is cancelled as
  soon as the cap is exceeded. Linux curl additionally gets `--max-time`,
  `--connect-timeout 10` and `--max-filesize`; the body is re-checked against
  `max_bytes` before returning.
- **Errors:** `NetworkFailure { kind, message, code }` with kinds `InvalidRequest`,
  `InvalidUrl`, `InvalidHeader`, `Timeout`, `TooLarge`, `Cancelled`,
  `Certificate`, `Tls`, `Dns`, `Connection`, `Redirect`, `Protocol`, `Io`,
  `Unsupported`, `Transport`. Certificate errors are distinguished from TLS
  version/handshake errors by NSURLError code on macOS. `boat_http.blood` and
  `vision/src/main.blood` map these to the exact wording their callers depend
  on (`Boat request transport failed or timed out`, `provider connection failed
  or timed out`, `provider returned HTTP N`, etc.).

## macOS

`network.blood` uses `NSURLSession` through the Objective-C runtime with a
dynamic `NSObject` delegate class (`BloodyNetDelegate`) implementing real
`NSURLSessionDataDelegate` / `NSURLSessionTaskDelegate` / `NSURLSessionDelegate`
methods:

- `URLSession:dataTask:didReceiveResponse:completionHandler:` allows streaming;
- `URLSession:dataTask:didReceiveData:` appends chunks under a condition lock and
  enforces `max_bytes`;
- `URLSession:task:didCompleteWithError:` records completion/errors;
- `URLSession:task:didFinishCollectingMetrics:` reads
  `NSURLSessionTaskTransactionMetrics` (`networkProtocolName`,
  `negotiatedTLSProtocolVersion`, `negotiatedTLSCipherSuite`, `remoteAddress`,
  `remotePort`);
- `URLSession:task:willPerformHTTPRedirection:newRequest:completionHandler:` always
  declines with `nil`, so no redirect is followed unless the caller asked and
  `network.blood` handles it above;
- `URLSession:didBecomeInvalidWithError:` is awaited before releasing objects so
  no delegate callback can outlive state.

Configuration:

- Ephemeral session; no cookies/cache; empty proxy dictionary (direct).
- `TLSMinimumSupportedProtocolVersion = TLS 1.3 (0x0304)`. The explicit TLS 1.2
  exception list is `tls12_exceptions()` in `network.blood`; it **starts empty**.
  Only an exact `host[:port]` entry added there lowers the minimum for that
  origin. No environment variable silently lowers it.
- System certificate checks are used (no custom trust or challenge override).
- HTTP/2 is available through NSURLSession and reported in `protocol`; the
  system may negotiate HTTP/3 (`h3`) with servers that advertise it. Metrics
  showed `h2` for Boat/OpenAI/Anthropic/opencode and `h3` for some Cloudflare
  fronted hosts. No HTTP/1.1 downgrade is requested by this layer.

**Key exchange on macOS:** `NSURLSessionTaskTransactionMetrics` and
Security.framework protocol metadata expose the TLS version and cipher suite
(`negotiatedTLSProtocolVersion`, `negotiatedTLSCipherSuite`) but **not the
negotiated key-exchange group**. Checked the macOS 26.5 SDK (26.5):
`SecProtocolOptions.h` has no group-restrict API (only min/max TLS version and
ciphersuite lists) and `SecProtocolMetadata.h` has no group getter, so there is
no documented public hook to use. `network.blood` therefore reports
`key_exchange = "offered and preferred; macOS does not let us confirm or
require it"`, never a guessed name. Tests verify the agreed exchange instead:
an `openssl s_server` restricted to `-groups X25519MLKEM768` reaches
certificate verification with NSURLSession (proving the hybrid was offered and
accepted), while a server restricted to `-groups X25519` also reaches
certificate verification — the system prefers the hybrid but the public API
cannot refuse a classical-only server. A caller can set
`require_post_quantum = true`; on macOS this fails closed before connecting
with `NetworkErrorKind.Unsupported` rather than silently lowering the policy.
Strict post-quantum enforcement on macOS is therefore an OpenSSH node / Linux
path, or a future system API.

## Linux

Linux uses **curl with OpenSSL**. With OpenSSL 3.5 or newer, `network.blood`
first offers post-quantum groups and nothing else. A server without one ends the
handshake before the request is sent, so the same request is then tried once
with the classical groups, and `key_exchange` says which of the two was used.
With an older OpenSSL (Ubuntu 24.04 has 3.0) only the classical exchange exists:
it is used, recorded as "not post-quantum", and `bloody security` asks for an
update. `require_post_quantum = true` refuses in both cases. The policy is a
private OpenSSL config in a `0700` temp folder:

```
[system_default_sect]
Groups = X25519MLKEM768:SecP384r1MLKEM1024:MLKEM1024
MinProtocol = TLSv1.3
MaxProtocol = TLSv1.3
```

and passes it via `OPENSSL_CONF` to curl, with curl options `-q`, `--silent`,
`--globoff`, `--proto =https,http`, `--tlsv1.3 --tls-max 1.3`, `--no-buffer`,
`--max-time`, `--connect-timeout`, `--max-filesize`, and config on stdin.
When the first try succeeds the exchange was post-quantum, because nothing else
was offered. The request body travels in a file in the same private folder. `protocol` is
parsed from the response status line; `key_exchange` reports the required group
list. Older builds are reported by `bloody security` as not ready.

**Live streaming:** curl runs without a shell and writes headers to
`$dir/headers`, body bytes to `$dir/body` as they arrive (`--output` plus
`--no-buffer`), and `STATUS <http-code> <exitcode>` to `$dir/status`
(`--stderr` plus `%{stderr}` in `--write-out`). `network_open` returns as soon
as the complete response head is in the headers file; it does not wait for the
body. `network_next` reads newly appended bytes from the body file at the
caller's offset and yields them immediately, blocking only up to its timeout
until more bytes arrive or the status marker appears. This is live streaming,
not a buffered response. Temp files live only inside the `0700` directory,
are removed on close, and on close/cancel an unfinished curl PID is signalled
with `std.sys.Process.kill`. No secret enters argv.

## System cryptography

One shared file, `system_crypto.blood` (also used by MCP sign-ins and the
Keychain/file vault), provides SHA-256, SHA-384, SHA-512, HMAC (SHA-256/384/512),
HKDF (SHA-256/384/512), AES-256-GCM seal/open, AES-256-CBC + HMAC seal/open,
OS random bytes, constant-time equality, macOS Keychain read/write/delete, and
the owner-only encrypted file vault. One implementation per algorithm.

- **macOS:** CommonCrypto `CC_SHA*`, `CCHmac`, `CCCrypt` and Security
  `SecRandomCopyBytes` (with `timingsafe_bcmp` for constant-time comparison).
  HKDF is composed from documented `CCHmac`. AES-256-CBC + HMAC uses public
  `CCCrypt` + `CCHmac` with HKDF-SHA256 key separation and a 32-byte HMAC-SHA256
  tag over AAD plus ciphertext (encrypt-then-authenticate). CommonCrypto GCM is
  not used: it is not declared in the public macOS SDK headers, so it is treated
  as non-public. Linux `aes256_gcm_*` calls fail on macOS and point callers to
  `aes256_cbc_hmac_*`.
- **Linux:** libcrypto (`SHA*`, `EVP_sha*`, `HMAC`, `EVP_aes_256_gcm` /
  `EVP_CIPHER_CTX`, `RAND_bytes`, `CRYPTO_memcmp`).
- **Vault:** macOS production path is Keychain (device-only, non-synchronised
  items); Linux uses an owner-only (0600) file encrypted with AES-256-GCM and a
  separate 0600 key file from OS random. Tests cover both plus known-answer
  vectors for SHA-256/384/512, HMAC, HKDF, AES-GCM (Linux) and AES-CBC+HMAC
  (macOS).

No Blood cryptography is used; `std.crypto` is not used for protection.

**ML-KEM and ML-DSA on macOS 26+:** checked the macOS 26/26.5 SDK headers.
`Security.framework` has no ML-KEM or ML-DSA API; `CryptoKit` exposes
`MLKEM768`, `MLDSA65`/`MLDSA87` and Secure Enclave variants, but those are
Swift-only symbols with no documented C interface. Network.framework's
`SwiftTLSOptions` key-exchange enum is also Swift-only. There is **no documented
C interface reachable from Blood without Swift** for ML-KEM or ML-DSA on this
macOS; no private interfaces were used. OpenSSH (10.5 here) covers nodes and
release signing with `mlkem768x25519-sha256` and `ssh-mldsa44-ed25519`.

## `bloody security [--json]`

Runs real HEAD handshakes through `network.blood` to the seven services the
workspace uses (`opencode.ai`, `boat.dev`, `api.monid.ai`, `mcp.monid.ai`,
`openrouter.ai`, `api.openai.com`, `api.anthropic.com`), lists the negotiated
protocol/TLS version/cipher, and on macOS reports the plain wording
`key exchange: offered and preferred; macOS does not let us confirm or require
it`. It also reads `ssh -Q kex`, `ssh -Q sig` and `ssh -Q key`, runs system
crypto self-checks (AES-256-GCM on Linux, AES-256-CBC + HMAC on macOS, plus
HKDF and random), and prints policy rows marked **ready**, **partly ready**, or
**not ready** in plain words. `--json` emits the same data as one JSON object.

## Release signing and verification

`make sign-manifest` signs a manifest with the owner's
`ssh-mldsa44-ed25519` key using `ssh-keygen -Y sign -n bloodyagent-release`.
It never creates a key. `SIGN_MANIFEST` defaults to `dist/MANIFEST`; if absent it
is built from the files in its directory (SHA-256 lines `<hex>  <file>`), then
`MANIFEST.sig` is written next to it. `SIGN_KEY` defaults to
`~/.ssh/bloodyagent_release_mldsa44`; override it for a temporary throwaway key.

`bloody verify FILE` verifies `FILE.sig` with `ssh-keygen -Y verify` against an
allowed-signers file and identity, then checks every SHA-256 in a checksum-style
manifest relative to the manifest's directory (refusing `..`/absolute paths).
Defaults: signer `release@bloodyagent`, namespace `bloodyagent-release`,
allowed signers `$HOME/.config/bloodyagent/allowed_signers`; override with
`--signature`, `--allowed-signers`, `--signer` or the `BLOOD_AGENT_SIGNATURE`,
`BLOOD_AGENT_ALLOWED_SIGNERS`, `BLOOD_AGENT_SIGNER` environment variables.

**Where to keep the release key:** generate it off the build Mac (or on an
offline machine) with
`ssh-keygen -t mldsa44-ed25519 -N '' -C release@bloodyagent -f release_key`,
keep the private key offline or in an encrypted owner-only (`0600`) location
outside the repository, and keep an encrypted backup. Publish only the public
key line in
`allowed_signers` as
`release@bloodyagent namespaces="bloodyagent-release" <keytype> <base64>`.
Do not place the private key in CI. **Rotation:** create a new
`ssh-mldsa44-ed25519` key with a new identity (for example
`release-2028@bloodyagent`), publish both old and new lines in
`allowed_signers`, sign the new manifest with the new key, verify with
`bloody verify`, then remove the old line after releases signed by the old key
are no longer supported; keep the old public key available for verifying
archived releases. A compromise is handled by replacing both keys and
`allowed_signers` in the same release, and re-signing the manifest.

## Integration notes

The merged tree has one transport path: `computer_http.blood` (replacing the
duplicate drop-in file), `computer_cli.blood`, `monid.blood`,
`mcp_transport.blood` (Streamable HTTP and legacy HTTP+SSE), `boat_http.blood`
and `vision/src/main.blood` all use `network.blood`. MCP keeps
`follow_redirects = 0` and validates every `Location` manually with its
address rules and cross-origin header stripping; tokens stay in headers.
Monid keeps idempotency keys and the never-repeat-a-paid-run ledger, and
streams command output through `network_open`/`network_next` on the computer
CLI. No main Blood file calls `/usr/bin/curl`; loopback plain HTTP requires an
explicit `allow_plain_http_local` opt-in at the caller and is only granted to
loopback URLs (MCP `--allow-private`, Monid local test base, computer tests,
and network tests).

## Testing

`make check` runs `blood check` and `blood lint`; `make test` runs `blood test`
for root, voice, desktop, ui, benchmarks, secureform and `tests/fake_monid`,
then `bash tests/monid-race.sh`. `network_tests.blood` covers loopback HTTP,
no-follow and followed redirects, timeouts, size limits, cut-off responses,
live streaming SSE chunks, file upload, canary secrets not appearing in
validation/errors, strict post-quantum refusal, and (macOS, using Homebrew
`openssl s_server` with throwaway certs in a temporary folder) bad certificate,
wrong host, expired certificate, TLS 1.2-only refusal, and PQ-only vs
classical-only group probes. Monid tests use the fake server over explicit
loopback opt-in and cover 402/408/502, lost responses, price changes, huge
results and hostile output. `system_crypto_tests.blood` checks published vectors
and Keychain/vault round trips; `verify.blood` verifies a throwaway
`ssh-mldsa44-ed25519` manifest end to end.
