# Network and system cryptography

Status: implemented on `transport`. Policy: [cryptography](design/cryptography.md).
Algorithms: `algorithms.blood` (`bloody.alg.v1`, 2026-12-31).
System primitives: `system_crypto.blood`. Transport: `network.blood`.
Release verification: `verify.blood` and `make sign-manifest`.

## One interface

Everything in the product uses `network.blood`:

- `NetworkRequest`: `method`, `url`, `headers`, `body`, `upload_file`,
  `timeout_ms`, `max_bytes`, `follow_redirects` (default 0), and
  `require_post_quantum` (default false). `NetworkRequest` fields have defaults;
  build with `network_request(method, url)`, `network_header(name, value)` and
  struct literal fields.
- `network_send(req) -> NetworkResponse`: collects a bounded body and returns
  status, headers, body, final URL, protocol, TLS version/cipher, key-exchange
  report, remote address, redirect list, elapsed and first-byte milliseconds.
- `network_open(req) -> NetworkStream`, `network_next(stream, timeout_ms)`:
  streamed response for SSE and long output. `network_next` returns `.Some(chunk)`
  as soon as bytes arrive and `.None` at clean end; errors and timeouts fail
  with `NetworkFailure`. `network_close(move stream)` releases the task/session
  (or temp files on Linux); `network_cancel(stream)` aborts an active call.
- `network_download(req, path) -> NetworkResponse`: streams the response body
  directly to a file; `upload_file` streams a file upload.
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
  Secrets are not logged by the network layer.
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

**What macOS does not expose:** `NSURLSessionTaskTransactionMetrics` and
Security.framework protocol metadata expose the TLS version and cipher suite
(`negotiatedTLSProtocolVersion`, `negotiatedTLSCipherSuite`) but **not the
negotiated key-exchange group**. `network.blood` therefore reports
`key_exchange = "not exposed by macOS system TLS"`, never a guessed name.
Tests verify the agreed exchange instead: an `openssl s_server` restricted to
`-groups X25519MLKEM768` reaches certificate verification with NSURLSession
(proving the hybrid was offered and accepted), while a server restricted to
`-groups X25519` also reaches certificate verification — the system prefers
the hybrid but the public API cannot refuse a classical-only server. A caller
can set `require_post_quantum = true`; on macOS this fails closed before
connecting with `NetworkErrorKind.Unsupported` rather than silently lowering
the policy. Strict post-quantum enforcement on macOS is therefore an OpenSSH
node / Linux path, or a future system API.

## Linux

Linux uses **curl built against OpenSSL 3.5 or newer** (`curl --version` is
checked on every call before connecting; an older build, a non-OpenSSL TLS
backend, or a missing `OpenSSL/` version fails with
`NetworkErrorKind.Unsupported` and the reported build line). It never lowers
silently. `network.blood` writes a private OpenSSL config in a `0700` temp
folder:

```
[system_default_sect]
Groups = X25519MLKEM768:SecP384r1MLKEM1024:MLKEM1024
MinProtocol = TLSv1.3
MaxProtocol = TLSv1.3
```

and passes it via `OPENSSL_CONF` to curl, with curl options `-q`, `--silent`,
`--globoff`, `--proto =https,http`, `--tlsv1.3 --tls-max 1.3`, `--no-buffer`,
`--max-time`, `--connect-timeout`, `--max-filesize`, and config on stdin.
The group list contains only hybrid/post-quantum groups (hybrid first), so a
successful TLS 1.3 handshake cannot be a classical-only exchange. `protocol` is
from curl `%{http_version}`; `key_exchange` reports the required group list.
Older builds are reported by `bloody security` as not ready. Curl's temp
header/body files live only inside the `0700` directory and are removed on
close; no secret enters argv. Streaming on Linux uses the same `network_open` /
`network_next` interface; the implementation buffers the curl response in the
private temp folder and serves bounded chunks to the caller (SSE consumers get
the same data, though not live pushback while the server is still sending).

## System cryptography

`system_crypto.blood` provides SHA-256, SHA-384, SHA-512, HMAC (SHA-256/384/512),
HKDF (SHA-256/384/512), AES-256-GCM seal/open, OS random bytes, and
constant-time equality. macOS uses CommonCrypto (`CC_SHA*`, `CCHmac`,
`CCCryptorGCMOneshotEncrypt/Decrypt`, exported by libSystem) and Security's
`SecRandomCopyBytes` (with `timingsafe_bcmp` from libSystem for constant-time
comparison). The macOS 26 SDK headers do not declare CommonCrypto GCM or HKDF;
HKDF is composed from the documented `CCHmac` API, and GCM uses the exported
`CCCryptorGCMOneshot*` symbols in libSystem. Linux uses libcrypto (`SHA*`,
`EVP_sha*`, `HMAC`, `EVP_aes_256_gcm`/`EVP_CIPHER_CTX`, `RAND_bytes`,
`CRYPTO_memcmp`). No Blood cryptography is used; `std.crypto` is not used for
protection. Tests cross-check published SHA/HMAC/HKDF/AES-GCM vectors.

**ML-KEM and ML-DSA on macOS 26+:** checked the macOS 26/27 SDK headers.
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
protocol/TLS version/cipher, and reports `key exchange: not exposed` on macOS.
It also reads `ssh -Q kex`, `ssh -Q sig` and `ssh -Q key`, runs system crypto
self-checks (including AES-256-GCM and HKDF round trips), and prints policy rows
marked **ready**, **partly ready**, or **not ready** in plain words. `--json`
emits the same data as one JSON object.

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

## Drop-in for `computer_http.blood` and other branches

`computer_http_dropin.blood` is the complete `computer_http.blood` transport
from `shared-computer` with only the curl transport replaced by
`network.blood`. Its public types and helpers (`CompRequestSpec`,
`CompHttpResponse`, `CompFailure`, `comp_http_once`, `comp_api`, validation,
retry/backoff, Retry-After parsing) are unchanged. In the COMPUTER branch,
replace `computer_http.blood` with this file (keeping its `needs` row plus
`NetworkNative`, `std.sys.Fs` and `std.sys.Process`), and add `NetworkNative`
to the package's `provide` at the root. `comp_http_once` maps `NetworkFailure`
kinds back to `timeout`, `too_large`, `invalid`, and `transport` codes and reads
`Retry-After` from `NetworkResponse.headers` without temp header files.

Branch guidance (do not edit those branches here):

- **MCP:** replace HTTP/SSE and Streamable HTTP curl shells with `network_open`
  / `network_next` (SSE) and `network_send`; keep `follow_redirects = 0` and
  validate every `Location` against tool address rules before a manual follow.
  OAuth tokens stay in headers and are never logged.
- **SKILLS:** fetch Git/skill metadata and archives with `network_send` using
  explicit `max_bytes` and timeouts; reject non-HTTPS except loopback, never
  shell out to curl, and verify downloaded files before installing.
- **NODE:** `bloody node` uses OpenSSH only. Offer
  `KexAlgorithms mlkem768x25519-sha256` (no classical fallback) and
  `ssh-mldsa44-ed25519` device keys; where the peer lacks them show
  "sign-in not yet ready".
- **SECRETS:** pass secret header values only through `NetworkRequest.headers`
  (in memory; stdin config on Linux), never argv/env/error text; use
  `system_crypto.blood` for AES-256-GCM/HKDF at rest and `bloody verify` for
  download manifests.
- **COMPUTER:** copy `computer_http_dropin.blood` over `computer_http.blood` as
  above; keep the same public structs/functions and retry semantics. No
  `/usr/bin/curl` is used in any main-branch Blood file.

## Testing

`make check` runs `blood check` and `blood lint`; `make test` runs `blood test`
for root, voice, desktop, ui and benchmarks. `network_tests.blood` covers
loopback HTTP, no-follow and followed redirects, timeouts, size limits, cut-off
responses, streaming SSE chunks, file upload/download, canary secrets not
appearing in validation/errors, strict post-quantum refusal, and (macOS, using
Homebrew `openssl s_server` with throwaway certs in a temporary folder) bad
certificate, wrong host, expired certificate, TLS 1.2-only refusal, and
PQ-only vs classical-only group probes. `system_crypto_tests.blood` checks
published vectors; `verify.blood` verifies a throwaway `ssh-mldsa44-ed25519`
manifest end to end.
